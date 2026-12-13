import { NextResponse } from "next/server";
import { quoteAmount } from "@/lib/pricing";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

/**
 * POST /api/coupon/validate
 * Body: { code: string }
 * Resolves discount from active admin banners (server-side only).
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  const rl = rateLimit({
    key: `coupon:ip:${ip}`,
    limit: 8,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const code = String(body.code ?? body.couponCode ?? "").trim();
    if (!code) {
      return NextResponse.json(
        { ok: false, error: "Enter a coupon code" },
        { status: 400 }
      );
    }

    try {
      const quote = await quoteAmount(code);
      return NextResponse.json({
        ok: true,
        applied: true,
        discountPercent: quote.discountPercent,
        originalAmount: quote.originalAmount,
        discountedAmount: quote.discountedAmount,
        message: `${quote.discountPercent}% off applied`,
      });
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired coupon" },
        { status: 404 }
      );
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request" },
      { status: 400 }
    );
  }
}
