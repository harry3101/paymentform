import {
  isMailConfigured,
  sendParticipantConfirmationEmail,
} from "@/lib/mail";
import { assertPaidAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  markOrderSubmitted,
} from "@/lib/payment-store";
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

    if (order.submitted) {
      return apiOk(
        {
          message: "Already submitted",
          participantId: order.participantId,
          orderId: order.orderId,
          emailSent: false,
          alreadySubmitted: true,
        },
        200,
        requestId
      );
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

    const updated = await markOrderSubmitted(order.orderId);
    // Re-load so participantId is always present for the confirmation mail
    const reloaded = await getPaymentByOrderId(order.orderId);
    const finalOrder =
      reloaded || updated || { ...order, submitted: true };

    let emailSent = false;
    if (isMailConfigured()) {
      if (!finalOrder.participantId) {
        securityLog("error", "SUBMIT_MISSING_PARTICIPANT_ID", {
          requestId,
          orderId: order.orderId,
        });
      } else {
        const mail = await sendParticipantConfirmationEmail(finalOrder);
        emailSent = mail.sent;
        if (!mail.sent) {
          securityLog("warn", "SUBMIT_EMAIL_FAIL", {
            requestId,
            err: mail.error,
          });
        }
      }
    }

    securityLog("info", "SUBMIT_OK", {
      requestId,
      orderId: order.orderId,
      emailSent,
    });

    return apiOk(
      {
        message: "Submission received",
        participantId: finalOrder.participantId,
        orderId: order.orderId,
        emailSent,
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
