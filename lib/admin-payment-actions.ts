import {
  ensurePaidParticipantId,
  ensureUniqueParticipantId,
  getPaymentByOrderId,
  isPendingStatus,
  type PaymentOrder,
  updateRegistrationPaid,
} from "./payment-store";
import {
  fetchOrderPayments,
  fetchRazorpayPayment,
  getRazorpayConfig,
} from "./razorpay";
import { securityLog } from "./security/redact";

export type AdminActionResult =
  | { ok: true; order: PaymentOrder; repaired?: boolean; alreadyPaid?: boolean }
  | { ok: false; code: string; message: string };

/**
 * If Razorpay already captured payment but Mongo is still pending, mark paid
 * and assign participantId.
 */
export async function adminConfirmPaidFromRazorpay(
  orderId: string,
  options?: { paymentId?: string }
): Promise<AdminActionResult> {
  const existing = await getPaymentByOrderId(orderId);
  if (!existing) {
    return { ok: false, code: "NOT_FOUND", message: "Participant not found" };
  }

  if (existing.status === "paid") {
    const withId = (await ensurePaidParticipantId(orderId)) || existing;
    return { ok: true, order: withId, alreadyPaid: true };
  }

  if (
    !isPendingStatus(existing.status) &&
    existing.status !== "failed" &&
    existing.status !== "expired"
  ) {
    return {
      ok: false,
      code: "INVALID_STATUS",
      message: `Cannot confirm paid from status "${existing.status}"`,
    };
  }

  let paymentId = (options?.paymentId || "").trim();

  if (!paymentId) {
    if (!existing.razorpayOrderId) {
      return {
        ok: false,
        code: "NO_RAZORPAY_ORDER",
        message: "No Razorpay order on this registration",
      };
    }
    const { isConfigured } = getRazorpayConfig();
    if (!isConfigured) {
      return {
        ok: false,
        code: "PROVIDER_ERROR",
        message: "Razorpay is not configured",
      };
    }
    const payments = await fetchOrderPayments(existing.razorpayOrderId);
    const captured = payments.find((p) => p.status === "captured");
    if (!captured) {
      return {
        ok: false,
        code: "NOT_CAPTURED",
        message:
          "No captured Razorpay payment found. Student may not have completed pay.",
      };
    }
    paymentId = captured.id;
  }

  // Admin repair bypasses checkout expiry — only requires a captured Razorpay payment
  const { isConfigured } = getRazorpayConfig();
  if (isConfigured) {
    try {
      const remote = await fetchRazorpayPayment(paymentId);
      if (remote.status !== "captured") {
        return {
          ok: false,
          code: "NOT_CAPTURED",
          message: `Razorpay payment status is "${remote.status}", not captured`,
        };
      }
      if (
        existing.razorpayOrderId &&
        remote.order_id &&
        remote.order_id !== existing.razorpayOrderId
      ) {
        return {
          ok: false,
          code: "ORDER_MISMATCH",
          message: "Payment does not belong to this registration order",
        };
      }
    } catch (err) {
      return {
        ok: false,
        code: "PROVIDER_ERROR",
        message:
          err instanceof Error
            ? err.message
            : "Could not verify payment with Razorpay",
      };
    }
  }

  const participantId =
    existing.participantId || (await ensureUniqueParticipantId());
  const updated = await updateRegistrationPaid({
    orderId: existing.orderId,
    paymentId,
    signature: null,
    participantId,
    amountInr: existing.amount,
  });
  if (!updated) {
    // Race: already paid
    const again = await getPaymentByOrderId(orderId);
    if (again?.status === "paid") {
      const withId = (await ensurePaidParticipantId(orderId)) || again;
      return { ok: true, order: withId, alreadyPaid: true };
    }
    return {
      ok: false,
      code: "UPDATE_FAILED",
      message: "Could not mark registration as paid",
    };
  }

  securityLog("alert", "ADMIN_CONFIRM_PAID", {
    orderId,
    paymentId,
    participantId: updated.participantId,
  });
  return { ok: true, order: updated, repaired: true };
}

/** Assign participantId on a paid row (no-op if already set). */
export async function adminGenerateParticipantId(
  orderId: string
): Promise<AdminActionResult> {
  const existing = await getPaymentByOrderId(orderId);
  if (!existing) {
    return { ok: false, code: "NOT_FOUND", message: "Participant not found" };
  }

  if (existing.status !== "paid") {
    // Try to confirm from Razorpay first, then ensure ID
    const confirmed = await adminConfirmPaidFromRazorpay(orderId);
    if (!confirmed.ok) {
      return {
        ok: false,
        code: confirmed.code,
        message: `Not paid yet — ${confirmed.message}`,
      };
    }
    return confirmed;
  }

  if (existing.participantId) {
    return { ok: true, order: existing, alreadyPaid: true };
  }

  const withId = await ensurePaidParticipantId(orderId);
  if (!withId?.participantId) {
    return {
      ok: false,
      code: "ID_FAIL",
      message: "Could not generate participant ID",
    };
  }
  securityLog("info", "ADMIN_GENERATE_ID", {
    orderId,
    participantId: withId.participantId,
  });
  return { ok: true, order: withId, repaired: true };
}

/**
 * Best-effort: scan pending rows and mark paid if Razorpay already captured.
 * Used when admin loads the payments list.
 */
export async function repairPendingCapturedPayments(
  limit = 25
): Promise<number> {
  const { listPaymentOrders } = await import("./payment-store");
  const pending = (
    await listPaymentOrders({ status: "pending_payment" })
  ).concat(
    await listPaymentOrders({ status: "pending" }),
    await listPaymentOrders({ status: "created" })
  );

  const withRzp = pending
    .filter((p) => p.razorpayOrderId)
    .slice(0, Math.max(1, limit));

  let fixed = 0;
  for (const row of withRzp) {
    try {
      const result = await adminConfirmPaidFromRazorpay(row.orderId);
      if (result.ok && result.repaired) fixed += 1;
    } catch {
      /* continue */
    }
  }
  return fixed;
}
