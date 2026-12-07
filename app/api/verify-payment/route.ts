import { finalizePaidRegistration } from "@/lib/payment-finalize";
import {
  assertPendingAccess,
  notFoundResponse,
} from "@/lib/order-access";
import { getPaymentByOrderId } from "@/lib/payment-store";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { securityLog } from "@/lib/security/redact";
import { verifyPaymentSchema, zodFieldErrors } from "@/lib/security/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/verify-payment
 * Idempotent: replay returns same participantId without re-granting.
 */
export async function POST(request: Request) {
  const requestId = newRequestId();

  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return apiError(415, "INVALID_REQUEST", "Unsupported content type", {
      requestId,
    });
  }

  const ip = clientIp(request);
  const rl = rateLimit({
    key: `verify:ip:${ip}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many requests. Try again later.", {
      requestId,
    });
  }

  try {
    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object") {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
      });
    }

    const parsed = verifyPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        fields: zodFieldErrors(parsed.error),
      });
    }

    const body = parsed.data;
    const pendingRef = (body.pendingRef || body.orderId || "").trim();
    const pendingToken = (
      body.pendingToken ||
      body.accessToken ||
      request.headers.get("x-order-access-token") ||
      ""
    ).trim();

    if (!pendingRef || !pendingToken) {
      return notFoundResponse() as unknown as Response;
    }

    const existing = await getPaymentByOrderId(pendingRef);
    if (!existing || !assertPendingAccess(existing, pendingToken)) {
      return notFoundResponse() as unknown as Response;
    }

    // Trust OUR stored razorpay order id, not the client
    if (
      !existing.razorpayOrderId ||
      existing.razorpayOrderId !== body.razorpay_order_id
    ) {
      securityLog("alert", "CLIENT_ORDER_ID_MISMATCH", {
        requestId,
        pendingRef,
        clientRzpOrder: body.razorpay_order_id,
        storedRzpOrder: existing.razorpayOrderId,
      });
      return apiError(400, "INVALID_REQUEST", "Invalid payment", {
        requestId,
      });
    }

    const result = await finalizePaidRegistration({
      orderId: existing.orderId,
      razorpayOrderId: existing.razorpayOrderId,
      razorpayPaymentId: body.razorpay_payment_id,
      razorpaySignature: body.razorpay_signature,
      source: "checkout",
      expectedAmountInr: existing.amount,
      expectedCurrency: existing.currency,
    });

    if (!result.ok) {
      if (result.code === "CONFLICT") {
        return apiError(409, "CONFLICT", result.message, {
          requestId,
          log: { code: result.code },
        });
      }
      if (result.code === "BAD_SIGNATURE" || result.code === "AMOUNT_MISMATCH") {
        return apiError(400, "INVALID_REQUEST", "Invalid payment", {
          requestId,
          log: { code: result.code },
        });
      }
      if (result.code === "EXPIRED") {
        return apiError(400, "INVALID_REQUEST", "Registration expired", {
          requestId,
        });
      }
      if (result.code === "NOT_FOUND") {
        return notFoundResponse() as unknown as Response;
      }
      return apiError(400, "INVALID_REQUEST", "Invalid payment", {
        requestId,
        log: { code: result.code },
      });
    }

    if (result.replay) {
      securityLog("warn", "VERIFY_REPLAY_RESPONSE", {
        requestId,
        orderId: result.order.orderId,
      });
    }

    // Mail is sent from /api/submit (and webhook) with full SMTP budget —
    // do not block checkout verify on GoDaddy/Vercel SMTP latency.
    return apiOk(
      {
        success: true,
        status: "paid",
        orderId: result.order.orderId,
        participantId: result.order.participantId,
        accessToken: result.order.accessToken,
        replay: result.replay,
        message: "Payment Successful",
      },
      200,
      requestId
    );
  } catch (err) {
    securityLog("error", "VERIFY_FAIL", {
      requestId,
      err: err instanceof Error ? err.message : "unknown",
    });
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}
