import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { adminConfirmPaidFromRazorpay } from "@/lib/admin-payment-actions";
import { publicPaymentView } from "@/lib/ownership";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/payments/confirm-paid
 * Body: { orderId, paymentId? }
 * Syncs a stuck pending registration to paid using Razorpay capture (or paymentId).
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
    const paymentId =
      typeof body?.paymentId === "string" ? body.paymentId.trim() : undefined;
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

    const result = await adminConfirmPaidFromRazorpay(orderId, { paymentId });
    if (!result.ok) {
      const status =
        result.code === "NOT_FOUND"
          ? 404
          : result.code === "NOT_CAPTURED"
            ? 409
            : 400;
      return NextResponse.json(
        {
          ok: false,
          error: result.code,
          message: result.message,
        },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      message: result.alreadyPaid
        ? "Already paid"
        : "Marked paid and participant ID assigned",
      repaired: Boolean(result.repaired),
      alreadyPaid: Boolean(result.alreadyPaid),
      payment: publicPaymentView(result.order),
      participantId: result.order.participantId,
      status: result.order.status,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Confirm paid failed";
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR", message },
      { status: 500 }
    );
  }
}
