import { NextResponse } from "next/server";
import { getMohurPayment, isMohurConfigured } from "@/lib/mohur";
import { getPayment, upsertPayment } from "@/lib/paymentStore";

export async function GET(request: Request) {
  try {
    if (!isMohurConfigured()) {
      return NextResponse.json(
        { ok: false, error: "Gateway not configured" },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const ref = searchParams.get("ref") || searchParams.get("payment_id");
    if (!ref) {
      return NextResponse.json(
        { ok: false, error: "Missing ref or payment_id" },
        { status: 400 }
      );
    }

    // Prefer live Mohur lookup (source of truth)
    const payment = await getMohurPayment(ref);
    const cached = getPayment(ref);

    upsertPayment({
      paymentId: payment.id,
      reference: payment.reference || ref,
      status: payment.status,
      utr: payment.utr,
      livemode: payment.livemode,
      updatedAt: new Date().toISOString(),
      student: cached?.student,
    });

    return NextResponse.json({
      ok: true,
      paymentId: payment.id,
      reference: payment.reference,
      status: payment.status,
      utr: payment.utr,
      livemode: payment.livemode,
      paid: payment.status === "paid",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Status lookup failed";
    console.error("[payment/status]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
