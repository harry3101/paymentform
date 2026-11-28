import { NextResponse } from "next/server";
import {
  isMailConfigured,
  sendParticipantConfirmationEmail,
} from "@/lib/mail";
import { assertOrderAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  markOrderSubmitted,
} from "@/lib/payment-store";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Accept submission only for a paid order the caller owns (accessToken).
 * Marks submitted first. Then sends mail via Resend HTTPS.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body?.fullName || !body?.email || !body?.phone) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const orderId = String(body.orderId || "").trim();
    const accessToken = String(body.accessToken || "").trim();

    if (!orderId || !accessToken) {
      return NextResponse.json(
        { ok: false, error: "Missing order access credentials" },
        { status: 400 }
      );
    }

    let order;
    try {
      order = await getPaymentByOrderId(orderId);
    } catch (err) {
      console.error("[submit] database error", err);
      return NextResponse.json(
        {
          ok: false,
          error:
            "Database unavailable. Check MONGODB_URI and Atlas network access (allow 0.0.0.0/0).",
        },
        { status: 503 }
      );
    }

    if (!order || !assertOrderAccess(order, accessToken)) {
      return notFoundResponse() as unknown as NextResponse;
    }

    if (order.status !== "paid") {
      return NextResponse.json(
        { ok: false, error: "Payment not confirmed" },
        { status: 402 }
      );
    }

    if (order.submitted) {
      return NextResponse.json(
        {
          ok: true,
          message: "Already submitted",
          participantId: order.participantId,
          orderId: order.orderId,
          emailSent: false,
          alreadySubmitted: true,
        },
        { status: 200 }
      );
    }

    const email = String(body.email).trim().toLowerCase();
    if (order.student.email && order.student.email !== email) {
      return NextResponse.json(
        { ok: false, error: "Email does not match payment record" },
        { status: 403 }
      );
    }

    let updated;
    try {
      updated = await markOrderSubmitted(order.orderId);
    } catch (err) {
      console.error("[submit] mark submitted failed", err);
      return NextResponse.json(
        { ok: false, error: "Could not save submission. Please try again." },
        { status: 500 }
      );
    }

    const finalOrder = updated || { ...order, submitted: true };
    const participantId = finalOrder.participantId;

    let emailSent = false;
    let emailError: string | undefined;
    if (isMailConfigured()) {
      const mail = await sendParticipantConfirmationEmail(finalOrder);
      emailSent = mail.sent;
      emailError = mail.error;
      if (!mail.sent) {
        console.warn("[submission] email not sent:", mail.error);
      } else {
        console.log("[submission] email sent via", mail.provider);
      }
    } else {
      emailError = "Mail not configured";
      console.warn("[submission] mail not configured");
    }

    console.log("[submission]", {
      participantId,
      orderId: order.orderId,
      fullName: order.student.fullName,
      email: order.student.email,
      amount: order.amount,
      paymentId: order.paymentId,
      emailSent,
      at: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: "Submission received",
      participantId,
      orderId: order.orderId,
      emailSent,
      emailError: emailSent ? undefined : emailError,
    });
  } catch (err) {
    console.error("[submit]", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Submission failed unexpectedly",
      },
      { status: 500 }
    );
  }
}
