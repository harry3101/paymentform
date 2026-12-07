import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { repairPendingCapturedPayments } from "@/lib/admin-payment-actions";
import { publicPaymentView } from "@/lib/ownership";
import {
  deleteParticipantByOrderId,
  ensurePaidParticipantId,
  getPaymentByOrderId,
  listPaymentOrders,
} from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as
      | "pending_payment"
      | "created"
      | "pending"
      | "paid"
      | "failed"
      | "expired"
      | null;
    const skipRepair = searchParams.get("repair") === "0";

    // Auto-fix stuck pending rows where Razorpay already captured payment
    let repaired = 0;
    if (!skipRepair) {
      try {
        repaired = await repairPendingCapturedPayments(30);
      } catch {
        repaired = 0;
      }
    }

    let payments = await listPaymentOrders(
      status ? { status } : undefined
    );

    // Heal any paid rows still missing participantId (shows correctly in admin)
    const missing = payments.filter(
      (p) => p.status === "paid" && !p.participantId
    );
    if (missing.length) {
      await Promise.all(
        missing.map((p) => ensurePaidParticipantId(p.orderId))
      );
      payments = await listPaymentOrders(status ? { status } : undefined);
    }

    const paidCount = payments.filter((p) => p.status === "paid").length;
    const totalPaidAmount = payments
      .filter((p) => p.status === "paid")
      .reduce((sum, p) => sum + p.amount, 0);

    // Never expose accessToken — admin UI must not become a token oracle
    return NextResponse.json({
      ok: true,
      payments: payments.map(publicPaymentView),
      repaired,
      summary: {
        total: payments.length,
        paid: paidCount,
        totalPaidAmount,
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "SERVER_ERROR",
        message: "Could not load payments",
      },
      { status: 500 }
    );
  }
}

/** DELETE /api/admin/payments?orderId=... — permanently remove participant data */
export async function DELETE(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const orderId = (searchParams.get("orderId") || "").trim();
    if (!orderId) {
      return NextResponse.json(
        { ok: false, error: "INVALID_REQUEST", message: "orderId is required" },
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

    const deleted = await deleteParticipantByOrderId(orderId);
    if (!deleted) {
      return NextResponse.json(
        { ok: false, error: "NOT_FOUND", message: "Participant not found" },
        { status: 404 }
      );
    }

    securityLog("alert", "ADMIN_PARTICIPANT_DELETED", {
      orderId,
      participantId: existing.participantId,
      status: existing.status,
    });

    return NextResponse.json({
      ok: true,
      deleted: true,
      orderId,
      participantId: existing.participantId,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "SERVER_ERROR",
        message: "Could not delete participant",
      },
      { status: 500 }
    );
  }
}
