import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  createBanner,
  deleteBanner,
  listBanners,
  updateBanner,
  type BannerType,
} from "@/lib/banner-store";

const PATCH_KEYS = [
  "type",
  "title",
  "subtitle",
  "badgeText",
  "buttonText",
  "uiHeadline",
  "uiBody",
  "closesAt",
  "showTimer",
  "couponCode",
  "discountPercent",
  "backgroundColor",
  "textColor",
  "active",
  "sortOrder",
] as const;

function parseBannerInput(body: Record<string, unknown>) {
  const type = String(body.type || "other") as BannerType;
  const allowed: BannerType[] = ["early_bird", "after_early_bird", "other"];
  if (!allowed.includes(type)) {
    throw new Error("Invalid banner type");
  }

  const title = String(body.title ?? "").trim();
  if (!title) throw new Error("Title is required");

  const discountRaw = Number(body.discountPercent);
  const discountPercent =
    Number.isFinite(discountRaw) && discountRaw > 0
      ? Math.min(100, Math.max(0, Math.round(discountRaw)))
      : 0;

  let closesAt: string | null = null;
  const closesRaw = body.closesAt;
  if (closesRaw !== undefined && closesRaw !== null && String(closesRaw).trim()) {
    const d = new Date(String(closesRaw));
    if (Number.isNaN(d.getTime())) throw new Error("Invalid closing date");
    closesAt = d.toISOString();
  }

  return {
    type,
    title,
    subtitle: String(body.subtitle ?? "").trim(),
    badgeText: String(body.badgeText ?? "").trim() || typeLabel(type),
    buttonText: String(body.buttonText ?? "").trim(),
    uiHeadline: String(body.uiHeadline ?? "").trim(),
    uiBody: String(body.uiBody ?? "").trim(),
    closesAt,
    showTimer: body.showTimer !== false && Boolean(closesAt),
    couponCode: String(body.couponCode ?? "").trim().toUpperCase(),
    discountPercent,
    backgroundColor:
      String(body.backgroundColor ?? "#0f766e").trim() || "#0f766e",
    textColor: String(body.textColor ?? "#ffffff").trim() || "#ffffff",
    active: body.active !== false,
    sortOrder: Number(body.sortOrder) || 0,
  };
}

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
    const body = (await request.json()) as Record<string, unknown>;
    const input = parseBannerInput(body);
    const banner = await createBanner(input);
    return NextResponse.json({ ok: true, banner }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid body";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    for (const key of PATCH_KEYS) {
      if (body[key] === undefined) continue;
      if (key === "closesAt") {
        const raw = body.closesAt;
        if (raw === null || raw === "") {
          patch.closesAt = null;
          continue;
        }
        const d = new Date(String(raw));
        if (Number.isNaN(d.getTime())) {
          return NextResponse.json(
            { ok: false, error: "Invalid closing date" },
            { status: 400 }
          );
        }
        patch.closesAt = d.toISOString();
        continue;
      }
      if (key === "couponCode") {
        patch.couponCode = String(body.couponCode ?? "").trim().toUpperCase();
        continue;
      }
      if (key === "discountPercent") {
        const n = Number(body.discountPercent);
        patch.discountPercent = Number.isFinite(n)
          ? Math.min(100, Math.max(0, Math.round(n)))
          : 0;
        continue;
      }
      patch[key] = body[key];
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
