import { describe, expect, it } from "vitest";
import {
  isCouponCampaignBanner,
  toPublicBannerList,
} from "@/lib/banner-store";
import type { Banner } from "@/lib/banner-types";

function banner(partial: Partial<Banner> & { id: string }): Banner {
  return {
    type: "early_bird",
    title: "Early Bird registration",
    subtitle: "Limited seats at early fee",
    badgeText: "Early Bird",
    buttonText: "",
    uiHeadline: "",
    uiBody: "",
    closesAt: null,
    showTimer: false,
    couponCode: "",
    discountPercent: 0,
    backgroundColor: "#6a1b9a",
    textColor: "#ffffff",
    active: true,
    sortOrder: 0,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...partial,
  };
}

describe("public banners", () => {
  it("hides coupon campaign titles from the public list", () => {
    const list = toPublicBannerList([
      banner({
        id: "display",
        couponCode: "EARLYSECRET",
        discountPercent: 10,
      }),
      banner({
        id: "campaign",
        title: "PartnerTeam",
        subtitle: "",
        couponCode: "PARTNERTEAM",
        discountPercent: 20,
      }),
    ]);

    expect(list.map((b) => b.id)).toEqual(["display"]);
    expect(JSON.stringify(list)).not.toMatch(/EARLYSECRET|PARTNERTEAM|PartnerTeam/i);
    expect(list[0]).not.toHaveProperty("couponCode");
  });

  it("redacts a coupon code typed into public banner copy", () => {
    const list = toPublicBannerList([
      banner({
        id: "display",
        uiBody: "Use EARLYSECRET today",
        couponCode: "EARLYSECRET",
        discountPercent: 10,
      }),
    ]);
    expect(list[0]?.uiBody).not.toMatch(/EARLYSECRET/i);
  });

  it("treats untitled coupon records as private campaigns", () => {
    expect(
      isCouponCampaignBanner(
        banner({
          id: "c",
          title: "Club Offer",
          subtitle: "",
          couponCode: "CLUB99",
          discountPercent: 15,
        })
      )
    ).toBe(true);
  });
});
