import { NextResponse } from "next/server";
import { assertOrderAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  markOrderSubmitted,
} from "@/lib/payment-store";

/**
 * Accept submission only for a paid order the caller owns (accessToken).
 * Never trust client paymentStatus. Never allow reusing another student's paymentId.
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

    // Bind submission identity to the paid order's student record
    const email = String(body.email).trim().toLowerCase();
    if (order.student.email && order.student.email !== email) {
      return NextResponse.json(
        { ok: false, error: "Email does not match payment record" },
        { status: 403 }
      );
    }

    await markOrderSubmitted(order.orderId);

    console.log("[submission]", {
      id: body.id,
      orderId: order.orderId,
      fullName: order.student.fullName,
      email: order.student.email,
      amount: order.amount,
      paymentId: order.paymentId,
      at: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: "Submission received",
      id: body.id,
      orderId: order.orderId,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 }
    );
  }
}
