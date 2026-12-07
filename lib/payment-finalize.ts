import {
  ensurePaidParticipantId,
  ensureUniqueParticipantId,
  getPaymentByPaymentId,
  getPaymentByRazorpayOrderId,
  type PaymentOrder,
  updateRegistrationPaid,
} from "./payment-store";
import {
  amountToPaise,
  fetchRazorpayPayment,
  getRazorpayConfig,
  verifyCheckoutSignature,
} from "./razorpay";
import { securityLog } from "./security/redact";

export type FinalizeInput = {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string | null;
  source: "checkout" | "webhook";
  expectedAmountInr: number;
  expectedCurrency: string;
};

export type FinalizeResult =
  | { ok: true; order: PaymentOrder; replay: boolean }
  | {
      ok: false;
      code:
        | "BAD_SIGNATURE"
        | "ORDER_MISMATCH"
        | "AMOUNT_MISMATCH"
        | "NOT_CAPTURED"
        | "CONFLICT"
        | "NOT_FOUND"
        | "EXPIRED"
        | "PROVIDER_ERROR";
      message: string;
    };

async function withParticipantId(order: PaymentOrder): Promise<PaymentOrder> {
  if (order.status !== "paid") return order;
  if (order.participantId) return order;
  return (await ensurePaidParticipantId(order.orderId)) || order;
}

/**
 * Shared idempotent payment finalization for checkout verify + webhook.
 *
 * Checkout path: HMAC is verified on EVERY request BEFORE any paid-state
 * short-circuit. Replay returns the existing registration only after a valid
 * signature; it never creates a new participant/token/entitlement.
 */
export async function finalizePaidRegistration(
  input: FinalizeInput
): Promise<FinalizeResult> {
  const { isConfigured } = getRazorpayConfig();
  if (!isConfigured) {
    return {
      ok: false,
      code: "PROVIDER_ERROR",
      message: "Payment provider unavailable",
    };
  }

  // --- Cryptographic proof first (checkout only; webhook auth is separate) ---
  if (input.source === "checkout") {
    if (!input.razorpaySignature) {
      return { ok: false, code: "BAD_SIGNATURE", message: "Invalid payment" };
    }
    const valid = verifyCheckoutSignature({
      orderId: input.razorpayOrderId,
      paymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature,
    });
    if (!valid) {
      securityLog("alert", "CHECKOUT_SIGNATURE_FAIL", {
        orderId: input.orderId,
        paymentId: input.razorpayPaymentId,
      });
      return { ok: false, code: "BAD_SIGNATURE", message: "Invalid payment" };
    }
  }

  // --- Idempotent consume check (after HMAC) ---
  const byPayment = await getPaymentByPaymentId(input.razorpayPaymentId);
  if (byPayment) {
    if (byPayment.orderId !== input.orderId) {
      securityLog("alert", "PAYMENT_ID_REUSED_OTHER_REGISTRATION", {
        paymentId: input.razorpayPaymentId,
        expectedOrderId: input.orderId,
        existingOrderId: byPayment.orderId,
      });
      return {
        ok: false,
        code: "CONFLICT",
        message: "Payment already linked to another registration",
      };
    }
    if (
      byPayment.razorpayOrderId &&
      byPayment.razorpayOrderId !== input.razorpayOrderId
    ) {
      return { ok: false, code: "ORDER_MISMATCH", message: "Order mismatch" };
    }
    securityLog("warn", "VERIFY_REPLAY", {
      orderId: input.orderId,
      paymentId: input.razorpayPaymentId,
    });
    // Same registration only — backfill ID if a legacy paid row lacks one
    return {
      ok: true,
      order: await withParticipantId(byPayment),
      replay: true,
    };
  }

  const existing = await getPaymentByRazorpayOrderId(input.razorpayOrderId);
  if (!existing) {
    return { ok: false, code: "NOT_FOUND", message: "Order not found" };
  }

  if (existing.orderId !== input.orderId) {
    return { ok: false, code: "ORDER_MISMATCH", message: "Order mismatch" };
  }

  if (existing.razorpayOrderId !== input.razorpayOrderId) {
    return { ok: false, code: "ORDER_MISMATCH", message: "Order mismatch" };
  }

  if (existing.status === "paid" && existing.paymentId) {
    if (existing.paymentId === input.razorpayPaymentId) {
      securityLog("warn", "VERIFY_REPLAY", {
        orderId: existing.orderId,
        paymentId: input.razorpayPaymentId,
      });
      return {
        ok: true,
        order: await withParticipantId(existing),
        replay: true,
      };
    }
    securityLog("alert", "ORDER_ALREADY_PAID_DIFFERENT_PAYMENT", {
      orderId: existing.orderId,
      existingPaymentId: existing.paymentId,
      newPaymentId: input.razorpayPaymentId,
    });
    return {
      ok: false,
      code: "CONFLICT",
      message: "Registration already paid",
    };
  }

  if (
    existing.status === "expired" ||
    (existing.expiresAt && new Date(existing.expiresAt).getTime() < Date.now())
  ) {
    return { ok: false, code: "EXPIRED", message: "Registration expired" };
  }

  // --- First-time finalize: confirm with Razorpay API ---
  let remote;
  try {
    remote = await fetchRazorpayPayment(input.razorpayPaymentId);
  } catch (err) {
    securityLog("error", "RAZORPAY_FETCH_FAIL", {
      paymentId: input.razorpayPaymentId,
      err: err instanceof Error ? err.message : "fetch failed",
    });
    return {
      ok: false,
      code: "PROVIDER_ERROR",
      message: "Could not verify payment",
    };
  }

  if (remote.order_id !== input.razorpayOrderId) {
    return { ok: false, code: "ORDER_MISMATCH", message: "Order mismatch" };
  }

  const expectedPaise = amountToPaise(input.expectedAmountInr);
  if (
    remote.amount !== expectedPaise ||
    String(remote.currency).toUpperCase() !==
      String(input.expectedCurrency).toUpperCase()
  ) {
    securityLog("alert", "AMOUNT_CURRENCY_MISMATCH", {
      orderId: input.orderId,
      expectedPaise,
      gotAmount: remote.amount,
      gotCurrency: remote.currency,
    });
    return {
      ok: false,
      code: "AMOUNT_MISMATCH",
      message: "Payment amount mismatch",
    };
  }

  if (remote.status !== "captured") {
    return { ok: false, code: "NOT_CAPTURED", message: "Payment not captured" };
  }

  const participantId =
    existing.participantId || (await ensureUniqueParticipantId());

  try {
    const updated = await updateRegistrationPaid({
      orderId: existing.orderId,
      paymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature || null,
      participantId,
      amountInr: input.expectedAmountInr,
    });
    if (!updated) {
      // Race: another request finalized first — HMAC already verified
      const again = await getPaymentByPaymentId(input.razorpayPaymentId);
      if (again && again.orderId === input.orderId) {
        return {
          ok: true,
          order: await withParticipantId(again),
          replay: true,
        };
      }
      return { ok: false, code: "NOT_FOUND", message: "Order not found" };
    }
    return {
      ok: true,
      order: await withParticipantId(updated),
      replay: false,
    };
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      const again = await getPaymentByPaymentId(input.razorpayPaymentId);
      if (again && again.orderId === input.orderId) {
        return {
          ok: true,
          order: await withParticipantId(again),
          replay: true,
        };
      }
      securityLog("alert", "UNIQUE_PAYMENT_RACE_CONFLICT", {
        paymentId: input.razorpayPaymentId,
        orderId: input.orderId,
      });
      return {
        ok: false,
        code: "CONFLICT",
        message: "Payment already linked to another registration",
      };
    }
    throw err;
  }
}
