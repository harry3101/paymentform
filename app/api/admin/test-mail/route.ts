import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { sendParticipantConfirmationEmail } from "@/lib/mail";
import type { PaymentOrder } from "@/lib/payment-store";

/**
 * POST /api/admin/test-mail
 * Body: { "to": "student@email.com" }
 * Sends sample participant mail + admin notify (if ADMIN_NOTIFY_EMAIL set).
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const to = String(body.to || "").trim().toLowerCase();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return NextResponse.json(
        { ok: false, error: "Provide a valid \"to\" email" },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const sample: PaymentOrder = {
      participantId: "TEST8K2M9",
      orderId: `ord_test_${Date.now()}`,
      accessToken: "test",
      razorpayOrderId: null,
      amount: 1,
      currency: "INR",
      status: "paid",
      paymentId: "pay_test_mail",
      signature: null,
      student: {
        fullName: "Test Participant",
        username: "test_user",
        email: to,
        phone: "9599566502",
        college: "Test College",
        courseYear: "B.Tech 3rd Year",
        notes: "SMTP test mail",
      },
      submitted: true,
      createdAt: now,
      updatedAt: now,
      paidAt: now,
    };

    const result = await sendParticipantConfirmationEmail(sample);
    if (!result.sent) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error || "Send failed",
          hint:
            "Render Free blocks SMTP 465/587. Set RESEND_API_KEY for HTTPS mail, or upgrade Render to paid for GoDaddy SMTP.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Test mails sent",
      provider: result.provider || null,
      participantTo: to,
      adminTo:
        process.env.ADMIN_NOTIFY_EMAIL?.trim().replace(/^["']|["']$/g, "") ||
        null,
      participantId: sample.participantId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Mail test failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
