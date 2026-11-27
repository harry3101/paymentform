import { NextResponse } from "next/server";
import { listBanners } from "@/lib/banner-store";

/** Public — active banners for the student form */
export async function GET() {
  const banners = await listBanners({ activeOnly: true });
  return NextResponse.json({ ok: true, banners });
}
