import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { publicPaymentView } from "@/lib/ownership";
import { listPaymentOrders } from "@/lib/payment-store";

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

    const payments = await listPaymentOrders(
      status ? { status } : undefined
    );

    const paidCount = payments.filter((p) => p.status === "paid").length;
    const totalPaidAmount = payments
      .filter((p) => p.status === "paid")
      .reduce((sum, p) => sum + p.amount, 0);

    // Never expose accessToken — admin UI must not become a token oracle
    return NextResponse.json({
      ok: true,
      payments: payments.map(publicPaymentView),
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
