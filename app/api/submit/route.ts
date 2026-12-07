import { assertPaidAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  markOrderSubmitted,
} from "@/lib/payment-store";
import { sendConfirmationForPaidOrder } from "@/lib/send-confirmation";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/redact";
import {
  normalizePhoneE164,
  phoneLast10,
  submitSchema,
  zodFieldErrors,
} from "@/lib/security/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Accept submission only for a PAID order the caller owns.
 * Pending tokens are rejected.
 * Confirmation email is sent (or retried) even on already-submitted rows.
 */
export async function POST(request: Request) {
  const requestId = newRequestId();

  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return apiError(415, "INVALID_REQUEST", "Unsupported content type", {
      requestId,
    });
  }

  try {
    const raw = await request.json().catch(() => null);
    const parsed = submitSchema.safeParse(raw);
    if (!parsed.success) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        fields: zodFieldErrors(parsed.error),
      });
    }

    const body = parsed.data;
    const orderId = body.orderId;
    const accessToken = body.accessToken;

    let order;
    try {
      order = await getPaymentByOrderId(orderId);
    } catch {
      return apiError(503, "SERVER_ERROR", "Something went wrong", {
        requestId,
      });
    }

    if (!order || !assertPaidAccess(order, accessToken)) {
      return notFoundResponse() as unknown as Response;
    }

    if (order.status !== "paid") {
      return apiError(402, "PAYMENT_REQUIRED", "Payment not confirmed", {
        requestId,
      });
    }

    const email = body.email;
    const phone = normalizePhoneE164(body.phone);
    const submitLast10 = phoneLast10(phone || body.phone);
    const orderLast10 =
      order.student.phoneLast10 || phoneLast10(order.student.phone);
    if (order.student.email && order.student.email !== email) {
      return apiError(403, "UNAUTHORIZED", "Not allowed", { requestId });
    }
    if (
      submitLast10 &&
      orderLast10 &&
      submitLast10 !== orderLast10
    ) {
      return apiError(403, "UNAUTHORIZED", "Not allowed", { requestId });
    }

    const alreadySubmitted = Boolean(order.submitted);
    if (!alreadySubmitted) {
      await markOrderSubmitted(order.orderId);
    }

    const mail = await sendConfirmationForPaidOrder(order, {
      requestId,
      source: alreadySubmitted ? "submit-retry" : "submit",
    });

    securityLog("info", "SUBMIT_OK", {
      requestId,
      orderId: order.orderId,
      emailSent: mail.sent,
      alreadySubmitted,
    });

    return apiOk(
      {
        message: alreadySubmitted ? "Already submitted" : "Submission received",
        participantId: mail.order.participantId,
        orderId: order.orderId,
        emailSent: mail.sent,
        alreadySubmitted,
      },
      200,
      requestId
    );
  } catch (err) {
    securityLog("error", "SUBMIT_FAIL", {
      requestId,
      err: err instanceof Error ? err.message : "unknown",
    });
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}
