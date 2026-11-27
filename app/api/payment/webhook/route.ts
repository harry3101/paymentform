import { NextResponse } from "next/server";
import {
  verifyMohurWebhook,
  type MohurWebhookEvent,
} from "@/lib/mohur";
import {
  getPayment,
  markWebhookEvent,
  upsertPayment,
} from "@/lib/paymentStore";

/**
 * Mohur webhook receiver.
 * Configure in Mohur → Developers → Webhooks:
 *   URL: https://YOUR_DOMAIN/api/payment/webhook
 *   Events: payment.paid, payment.on_hold, payment.declined, payment.expired
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("mohur-signature");

  if (!verifyMohurWebhook(rawBody, signature)) {
    console.warn("[payment/webhook] invalid signature");
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  let event: MohurWebhookEvent;
  try {
    event = JSON.parse(rawBody) as MohurWebhookEvent;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  if (!markWebhookEvent(event.id)) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const payment = event.data;
  const cached = getPayment(payment.id) || getPayment(payment.reference || "");

  upsertPayment({
    paymentId: payment.id,
    reference: payment.reference || payment.id,
    status: payment.status,
    utr: payment.utr,
    livemode: payment.livemode,
    updatedAt: new Date().toISOString(),
    student: cached?.student,
  });

  console.log("[payment/webhook]", event.type, payment.id, payment.status, payment.utr);

  return NextResponse.json({ ok: true });
}
