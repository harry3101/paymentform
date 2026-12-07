import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { getPaymentByOrderId } from "@/lib/payment-store";
import { sendConfirmationForPaidOrder } from "@/lib/send-confirmation";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/payments/send-mail
 * Body: { orderId: string }
 * Force-sends participant confirmation mail (admin manual resend).
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const orderId =
      typeof body?.orderId === "string" ? body.orderId.trim() : "";
    if (!orderId) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_REQUEST",
          message: "orderId is required",
        },
        { status: 400 }
      );
    }

    const existing = await getPaymentByOrderId(orderId);
    if (!existing) {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND", message: "Participant not found" },
        { status: 404 }
      );
    }

    if (existing.status !== "paid") {
      return NextResponse.json(
        {
          ok: false,
          error: "PAYMENT_REQUIRED",
          message: "Confirmation mail is only for paid participants",
        },
        { status: 400 }
      );
    }

    if (!existing.student?.email) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_REQUEST",
          message: "Participant has no email address",
        },
        { status: 400 }
      );
    }

    const mail = await sendConfirmationForPaidOrder(existing, {
      source: "admin",
      force: true,
    });

    securityLog("info", "ADMIN_CONFIRM_MAIL", {
      orderId,
      sent: mail.sent,
      participantId: mail.order.participantId,
    });

    if (!mail.sent) {
      return NextResponse.json(
        {
          ok: false,
          error: "MAIL_FAIL",
          message: mail.error || "Could not send confirmation mail",
          participantId: mail.order.participantId,
          email: existing.student.email,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Confirmation mail sent",
      orderId,
      participantId: mail.order.participantId,
      email: existing.student.email,
      confirmationEmailSent: true,
      confirmationEmailSentAt: mail.order.confirmationEmailSentAt || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Mail send failed";
    securityLog("error", "ADMIN_CONFIRM_MAIL_FAIL", { err: message });
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR", message },
      { status: 500 }
    );
  }
}
