import { NextResponse } from "next/server";
import {
  isMohurConfigured,
  isMohurTestKey,
  simulateMohurPayment,
} from "@/lib/mohur";
import { getPayment, upsertPayment } from "@/lib/paymentStore";

/**
 * Test-mode only helper. Calls Mohur's official simulate endpoint
 * so you can unlock Submit without a real bank transfer.
 */
export async function POST(request: Request) {
  try {
    if (!isMohurConfigured() || !isMohurTestKey()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Simulate requires a mhr_test_ API key",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const ref = String(body.ref || body.paymentId || "").trim();
    if (!ref) {
      return NextResponse.json(
        { ok: false, error: "Missing ref" },
        { status: 400 }
      );
    }

    const payment = await simulateMohurPayment(ref, "paid");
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
      status: payment.status,
      paid: payment.status === "paid",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Simulate failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
