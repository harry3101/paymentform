import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { adminGenerateParticipantId } from "@/lib/admin-payment-actions";
import { publicPaymentView } from "@/lib/ownership";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/payments/generate-id
 * Body: { orderId }
 * Ensures participantId exists (confirms paid via Razorpay first if still pending).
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

    const result = await adminGenerateParticipantId(orderId);
    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.code,
          message: result.message,
        },
        { status: result.code === "NOT_FOUND" ? 404 : 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: result.order.participantId
        ? "Participant ID ready"
        : "Could not assign ID",
      payment: publicPaymentView(result.order),
      participantId: result.order.participantId,
      status: result.order.status,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Generate ID failed";
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR", message },
      { status: 500 }
    );
  }
}
