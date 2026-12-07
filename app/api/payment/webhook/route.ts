import { finalizePaidRegistration } from "@/lib/payment-finalize";
import {
  getPaymentByRazorpayOrderId,
  markPaymentFailed,
} from "@/lib/payment-store";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { sendConfirmationForPaidOrder } from "@/lib/send-confirmation";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/redact";
import { getDb } from "@/lib/mongodb";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Razorpay webhook — payment.captured / payment.failed
 * URL: https://YOUR_DOMAIN/api/payment/webhook
 * (also acceptable as /api/razorpay-webhook via rewrite in vercel.json)
 */
export async function POST(request: Request) {
  const requestId = newRequestId();
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";

  if (!verifyWebhookSignature(rawBody, signature)) {
    securityLog("alert", "WEBHOOK_BAD_SIGNATURE", { requestId });
    return apiError(401, "UNAUTHORIZED", "Invalid signature", { requestId });
  }

  try {
    const event = JSON.parse(rawBody) as {
      id?: string;
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
            amount?: number;
            currency?: string;
          };
        };
      };
    };

    const eventId = String(event.id || "").trim();
    if (eventId) {
      const db = await getDb();
      try {
        await db.collection<{ _id: string; event?: string; at: string }>(
          "webhook_events"
        ).insertOne({
          _id: eventId,
          event: event.event,
          at: new Date().toISOString(),
        });
      } catch (err) {
        const code = (err as { code?: number })?.code;
        if (code === 11000) {
          securityLog("info", "WEBHOOK_DEDUPED", { requestId, eventId });
          return apiOk({ deduped: true }, 200, requestId);
        }
      }
    }

    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id && payment?.id) {
        const reg = await getPaymentByRazorpayOrderId(payment.order_id);
        if (reg) {
          const result = await finalizePaidRegistration({
            orderId: reg.orderId,
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id,
            source: "webhook",
            expectedAmountInr: reg.amount,
            expectedCurrency: reg.currency,
          });
          if (result.ok) {
            try {
              await sendConfirmationForPaidOrder(result.order, {
                requestId,
                source: "webhook",
              });
            } catch (mailErr) {
              securityLog("warn", "WEBHOOK_MAIL_THROW", {
                requestId,
                err:
                  mailErr instanceof Error ? mailErr.message : "mail failed",
              });
            }
          }
          securityLog("info", "WEBHOOK_CAPTURED", {
            requestId,
            ok: result.ok,
            orderId: reg.orderId,
          });
        }
      }
    }

    if (event.event === "payment.failed") {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        await markPaymentFailed({ razorpayOrderId: payment.order_id });
      }
    }

    return apiOk({ received: true }, 200, requestId);
  } catch {
    return apiError(400, "INVALID_REQUEST", "Bad payload", { requestId });
  }
}
