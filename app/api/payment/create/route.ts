import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import {
  createMohurPayment,
  isMohurConfigured,
} from "@/lib/mohur";
import { upsertPayment } from "@/lib/paymentStore";
import { createPaymentRef } from "@/lib/storage";
import { isValidIndianPhone, normalizeIndianPhone } from "@/lib/upi";

export async function POST(request: Request) {
  try {
    if (!isMohurConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Mohur gateway is not configured. Set MOHUR_API_KEY in .env (see .env.example).",
          code: "gateway_not_configured",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const college = String(body.college ?? "").trim();
    const courseYear = String(body.courseYear ?? "").trim();
    const notes = String(body.notes ?? "").trim();

    if (!fullName || !email || !phone || !college || !courseYear) {
      return NextResponse.json(
        { ok: false, error: "Missing required student fields" },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Invalid email" },
        { status: 400 }
      );
    }

    if (!isValidIndianPhone(phone)) {
      return NextResponse.json(
        { ok: false, error: "Invalid Indian phone number" },
        { status: 400 }
      );
    }

    const reference = createPaymentRef();
    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      request.headers.get("origin") ||
      "http://localhost:3000"
    ).replace(/\/$/, "");

    const payment = await createMohurPayment({
      reference,
      title: "Student Participation Fee",
      note: PAYMENT_CONFIG.TRANSACTION_NOTE.slice(0, 50),
      customer: {
        name: fullName,
        email,
        phone: normalizeIndianPhone(phone),
      },
      redirectUrl: `${appUrl}/?payment=return&ref=${encodeURIComponent(reference)}`,
      amountRupees: PAYMENT_CONFIG.AMOUNT,
    });

    upsertPayment({
      paymentId: payment.id,
      reference,
      status: payment.status,
      utr: payment.utr,
      livemode: payment.livemode,
      updatedAt: new Date().toISOString(),
      student: {
        fullName,
        email,
        phone: normalizeIndianPhone(phone),
        college,
        courseYear,
        notes,
      },
    });

    return NextResponse.json({
      ok: true,
      paymentId: payment.id,
      reference,
      status: payment.status,
      livemode: payment.livemode,
      checkoutUrl: payment.checkout_url,
      upiIntent: payment.upi_intent,
      amountPayable: payment.amount_payable / 100,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Payment create failed";
    console.error("[payment/create]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
