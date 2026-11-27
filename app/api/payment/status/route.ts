import { NextResponse } from "next/server";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
  markPaymentPaid,
} from "@/lib/payment-store";
import { fetchOrderPayments, fetchRazorpayOrderStatus } from "@/lib/razorpay";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get("orderId")?.trim() || "";
    const razorpayOrderId = searchParams.get("razorpayOrderId")?.trim() || "";

    if (!orderId && !razorpayOrderId) {
      return NextResponse.json(
        { ok: false, error: "Missing orderId" },
        { status: 400 }
      );
    }

    let local =
      (orderId ? await getPaymentByOrderId(orderId) : null) ||
      (razorpayOrderId
        ? await getPaymentByRazorpayOrderId(razorpayOrderId)
        : null);

    if (!local) {
      return NextResponse.json(
        { ok: false, error: "Order not found" },
        { status: 404 }
      );
    }

    if (local.status !== "paid" && local.razorpayOrderId) {
      try {
        const rzpStatus = await fetchRazorpayOrderStatus(local.razorpayOrderId);
        if (rzpStatus === "paid") {
          const payments = await fetchOrderPayments(local.razorpayOrderId);
          const captured = payments.find((p) => p.status === "captured");
          local =
            (await markPaymentPaid({
              orderId: local.orderId,
              razorpayOrderId: local.razorpayOrderId,
              paymentId: captured?.id || `auto_${Date.now()}`,
            })) || local;
        }
      } catch {
        /* keep local status */
      }
    }

    return NextResponse.json({
      ok: true,
      orderId: local.orderId,
      razorpayOrderId: local.razorpayOrderId,
      status: local.status,
      paid: local.status === "paid",
      paymentId: local.paymentId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Status failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
