import { NextResponse } from "next/server";
import { listBanners, toPublicBannerList } from "@/lib/banner-store";

/** Public — active display banners only. Coupon codes and campaign titles stay private. */
export async function GET() {
  const banners = await listBanners({ activeOnly: true });
  return NextResponse.json(
    {
      ok: true,
      banners: toPublicBannerList(banners),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
