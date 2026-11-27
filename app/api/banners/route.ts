import { NextResponse } from "next/server";
import { listBanners, toPublicBanner } from "@/lib/banner-store";

/** Public — active banners for landing + registration (no coupon secrets). */
export async function GET() {
  const banners = await listBanners({ activeOnly: true });
  return NextResponse.json({
    ok: true,
    banners: banners.map(toPublicBanner),
  });
}
