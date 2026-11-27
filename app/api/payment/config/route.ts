import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import { isMohurConfigured, isMohurTestKey } from "@/lib/mohur";

/** Public, non-secret gateway flags for the form UI */
export async function GET() {
  return NextResponse.json({
    ok: true,
    gateway: isMohurConfigured() ? "mohur" : "none",
    testMode: isMohurConfigured() && isMohurTestKey(),
    amount: PAYMENT_CONFIG.AMOUNT,
    upiId: PAYMENT_CONFIG.UPI_ID,
  });
}
