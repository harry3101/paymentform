import { NextResponse } from "next/server";
import { markPaymentPaid } from "@/lib/payment-store";
import { verifyWebhookSignature } from "@/lib/razorpay";

/**
 * Razorpay webhook — enable payment.captured in dashboard.
 * URL: https://YOUR_DOMAIN/api/payment/webhook
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
          };
        };
      };
    };

    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id && payment?.id) {
        await markPaymentPaid({
          razorpayOrderId: payment.order_id,
          paymentId: payment.id,
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Bad payload" }, { status: 400 });
  }
}
