import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  createBanner,
  deleteBanner,
  listBanners,
  updateBanner,
  type BannerType,
} from "@/lib/banner-store";

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const banners = await listBanners();
  return NextResponse.json({ ok: true, banners });
}

export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const type = String(body.type || "other") as BannerType;
    const allowed: BannerType[] = ["early_bird", "after_early_bird", "other"];
    if (!allowed.includes(type)) {
      return NextResponse.json({ ok: false, error: "Invalid banner type" }, { status: 400 });
    }

    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ ok: false, error: "Title is required" }, { status: 400 });
    }

    const banner = await createBanner({
      type,
      title,
      subtitle: String(body.subtitle ?? "").trim(),
      badgeText: String(body.badgeText ?? "").trim() || typeLabel(type),
      buttonText: String(body.buttonText ?? "").trim(),
      backgroundColor: String(body.backgroundColor ?? "#0f766e").trim() || "#0f766e",
      textColor: String(body.textColor ?? "#ffffff").trim() || "#ffffff",
      active: body.active !== false,
      sortOrder: Number(body.sortOrder) || 0,
    });

    return NextResponse.json({ ok: true, banner }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    for (const key of [
      "type",
      "title",
      "subtitle",
      "badgeText",
      "buttonText",
      "backgroundColor",
      "textColor",
      "active",
      "sortOrder",
    ] as const) {
      if (body[key] !== undefined) patch[key] = body[key];
    }

    const banner = await updateBanner(id, patch);
    if (!banner) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, banner });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim() || "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
  }

  const ok = await deleteBanner(id);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

function typeLabel(type: BannerType): string {
  if (type === "early_bird") return "Early Bird";
  if (type === "after_early_bird") return "After Early Bird";
  return "Offer";
}
