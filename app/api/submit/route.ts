import { NextResponse } from "next/server";
import { sendParticipantConfirmationEmail } from "@/lib/mail";
import { assertOrderAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  markOrderSubmitted,
} from "@/lib/payment-store";

/**
 * Accept submission only for a paid order the caller owns (accessToken).
 * On success: mark submitted + email unique participantId via GoDaddy SMTP.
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

    const orderId = String(body.orderId || body.paymentRef || "").trim();
    const accessToken = String(body.accessToken || "").trim();

    if (!orderId || !accessToken) {
      return NextResponse.json(
        { ok: false, error: "Missing order access credentials" },
        { status: 400 }
      );
    }

    const order = await getPaymentByOrderId(orderId);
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
        { ok: false, error: "Already submitted" },
        { status: 409 }
      );
    }

    const email = String(body.email).trim().toLowerCase();
    if (order.student.email && order.student.email !== email) {
      return NextResponse.json(
        { ok: false, error: "Email does not match payment record" },
        { status: 403 }
      );
    }

    const updated = await markOrderSubmitted(order.orderId);
    const finalOrder = updated || order;
    const participantId = finalOrder.participantId;

    const mail = await sendParticipantConfirmationEmail(finalOrder);
    if (!mail.sent) {
      console.warn("[submission] email not sent:", mail.error);
    }

    console.log("[submission]", {
      participantId,
      orderId: order.orderId,
      fullName: order.student.fullName,
      email: order.student.email,
      amount: order.amount,
      paymentId: order.paymentId,
      emailSent: mail.sent,
      at: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: "Submission received",
      participantId,
      orderId: order.orderId,
      emailSent: mail.sent,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 }
    );
  }
}
