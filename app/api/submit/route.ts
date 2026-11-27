import { NextResponse } from "next/server";
import {
  getPaymentByOrderId,
  listPaymentOrders,
} from "@/lib/payment-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body?.fullName || !body?.email || !body?.phone) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const paymentRef = String(body.paymentRef ?? "").trim();
    let paid = body.paymentStatus === "paid";

    if (paymentRef) {
      const byOrder = await getPaymentByOrderId(paymentRef);
      if (byOrder?.status === "paid") {
        paid = true;
      } else {
        const all = await listPaymentOrders({ status: "paid" });
        paid = all.some(
          (p) => p.paymentId === paymentRef || p.orderId === paymentRef
        );
      }
    }

    if (!paid) {
      return NextResponse.json(
        { ok: false, error: "Payment not confirmed" },
        { status: 402 }
      );
    }

    console.log("[submission]", {
      id: body.id,
      fullName: body.fullName,
      email: body.email,
      amount: body.amount,
      paymentRef,
      at: body.createdAt,
    });

    return NextResponse.json({
      ok: true,
      message: "Submission received",
      id: body.id,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 }
    );
  }
}
