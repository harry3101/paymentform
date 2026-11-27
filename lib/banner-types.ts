export type BannerType = "early_bird" | "after_early_bird" | "other";

export interface Banner {
  id: string;
  type: BannerType;
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  uiHeadline: string;
  uiBody: string;
  closesAt: string | null;
  showTimer: boolean;
  couponCode: string;
  discountPercent: number;
  backgroundColor: string;
  textColor: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Public banner payload — coupon secrets never included */
export type PublicBanner = Omit<Banner, "couponCode" | "discountPercent"> & {
  hasCoupon: boolean;
};
