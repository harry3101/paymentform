import {
  findActiveCouponBanner,
  listBanners,
} from "./banner-store";
import type { Banner } from "./banner-types";
import { PAYMENT_CONFIG, PAYMENT_FORCE_AMOUNT_INR } from "./config";

export type PriceQuote = {
  originalAmount: number;
  discountPercent: number;
  discountedAmount: number;
  couponCode: string | null;
  bannerId: string | null;
  bannerTitle: string | null;
  isEarlyBird: boolean;
};

/** Razorpay minimum for INR is ₹1 */
export const MIN_AMOUNT_INR = 1;

export function isOfferOpen(banner: Pick<Banner, "closesAt">): boolean {
  if (!banner.closesAt) return true;
  return new Date(banner.closesAt).getTime() > Date.now();
}

export async function getActiveEarlyBirdBanner(): Promise<Banner | null> {
  try {
    const active = await listBanners({ activeOnly: true });
    return (
      active.find((b) => b.type === "early_bird" && isOfferOpen(b)) ?? null
    );
  } catch {
    return null;
  }
}

const EARLY_BIRD_DISCOUNTED =
  PAYMENT_CONFIG.EARLY_BIRD_AMOUNT < PAYMENT_CONFIG.AMOUNT;

/**
 * Base charge before coupon:
 * - open early_bird banner → EARLY_BIRD_AMOUNT
 * - open after_early_bird (and no early) → AMOUNT
 * - otherwise default → EARLY_BIRD_AMOUNT
 */
export async function getBaseAmount(): Promise<{
  originalAmount: number;
  chargeAmount: number;
  isEarlyBird: boolean;
}> {
  if (
    typeof PAYMENT_FORCE_AMOUNT_INR === "number" &&
    PAYMENT_FORCE_AMOUNT_INR >= MIN_AMOUNT_INR
  ) {
    return {
      originalAmount: PAYMENT_CONFIG.AMOUNT,
      chargeAmount: PAYMENT_FORCE_AMOUNT_INR,
      isEarlyBird: false,
    };
  }

  try {
    const active = await listBanners({ activeOnly: true });
    const early = active.find(
      (b) => b.type === "early_bird" && isOfferOpen(b)
    );
    if (early) {
      return {
        originalAmount: PAYMENT_CONFIG.AMOUNT,
        chargeAmount: PAYMENT_CONFIG.EARLY_BIRD_AMOUNT,
        isEarlyBird: EARLY_BIRD_DISCOUNTED,
      };
    }

    const after = active.find(
      (b) => b.type === "after_early_bird" && isOfferOpen(b)
    );
    if (after) {
      return {
        originalAmount: PAYMENT_CONFIG.AMOUNT,
        chargeAmount: PAYMENT_CONFIG.AMOUNT,
        isEarlyBird: false,
      };
    }
  } catch {
    // fall through to early-bird default
  }

  return {
    originalAmount: PAYMENT_CONFIG.AMOUNT,
    chargeAmount: PAYMENT_CONFIG.EARLY_BIRD_AMOUNT,
    isEarlyBird: EARLY_BIRD_DISCOUNTED,
  };
}

export function applyDiscountPercent(
  baseAmount: number,
  discountPercent: number
): number {
  const pct = Math.min(100, Math.max(0, discountPercent));
  const raw = baseAmount * (1 - pct / 100);
  const rounded = Math.round(raw * 100) / 100;
  return Math.max(MIN_AMOUNT_INR, rounded);
}

export async function quoteAmount(
  couponCode?: string | null
): Promise<PriceQuote> {
  const base = await getBaseAmount();
  const code = (couponCode || "").trim();
  if (!code) {
    return {
      originalAmount: base.originalAmount,
      discountPercent: 0,
      discountedAmount: base.chargeAmount,
      couponCode: null,
      bannerId: null,
      bannerTitle: null,
      isEarlyBird: base.isEarlyBird,
    };
  }

  const banner = await findActiveCouponBanner(code);
  if (!banner) {
    throw new Error("INVALID_COUPON");
  }

  return {
    originalAmount: base.originalAmount,
    discountPercent: banner.discountPercent,
    discountedAmount: applyDiscountPercent(
      base.chargeAmount,
      banner.discountPercent
    ),
    couponCode: banner.couponCode,
    bannerId: banner.id,
    bannerTitle: banner.title,
    isEarlyBird: base.isEarlyBird,
  };
}
