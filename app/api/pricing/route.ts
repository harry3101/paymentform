import { NextResponse } from "next/server";
import { quoteAmount } from "@/lib/pricing";

/** Public — current participation fee (early bird aware). */
export async function GET() {
  try {
    const quote = await quoteAmount(null);
    return NextResponse.json({
      ok: true,
      originalAmount: quote.originalAmount,
      amount: quote.discountedAmount,
      isEarlyBird: quote.isEarlyBird,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Pricing unavailable" },
      { status: 500 }
    );
  }
}
