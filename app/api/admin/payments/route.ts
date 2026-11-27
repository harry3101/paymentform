import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { listPaymentOrders } from "@/lib/payment-store";

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as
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

  return NextResponse.json({
    ok: true,
    payments,
    summary: {
      total: payments.length,
      paid: paidCount,
      totalPaidAmount,
    },
  });
}
