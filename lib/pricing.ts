import { PAYMENT_CONFIG } from "./config";
import { findActiveCouponBanner, type Banner } from "./banner-store";

export type PriceQuote = {
  originalAmount: number;
  discountPercent: number;
  discountedAmount: number;
  couponCode: string | null;
  bannerId: string | null;
  bannerTitle: string | null;
};

/** Razorpay minimum for INR is ₹1 */
export const MIN_AMOUNT_INR = 1;

export function applyDiscountPercent(
  baseAmount: number,
  discountPercent: number
): number {
  const pct = Math.min(100, Math.max(0, discountPercent));
  const raw = baseAmount * (1 - pct / 100);
  const rounded = Math.round(raw * 100) / 100;
  return Math.max(MIN_AMOUNT_INR, rounded);
}

export async function quoteAmount(couponCode?: string | null): Promise<PriceQuote> {
  const originalAmount = PAYMENT_CONFIG.AMOUNT;
  const code = (couponCode || "").trim();
  if (!code) {
    return {
      originalAmount,
      discountPercent: 0,
      discountedAmount: originalAmount,
      couponCode: null,
      bannerId: null,
      bannerTitle: null,
    };
  }

  const banner = await findActiveCouponBanner(code);
  if (!banner) {
    throw new Error("INVALID_COUPON");
  }

  return {
    originalAmount,
    discountPercent: banner.discountPercent,
    discountedAmount: applyDiscountPercent(
      originalAmount,
      banner.discountPercent
    ),
    couponCode: banner.couponCode,
    bannerId: banner.id,
    bannerTitle: banner.title,
  };
}

export function isOfferOpen(banner: Pick<Banner, "closesAt">): boolean {
  if (!banner.closesAt) return true;
  return new Date(banner.closesAt).getTime() > Date.now();
}
