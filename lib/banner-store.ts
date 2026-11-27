import { promises as fs } from "fs";
import path from "path";
import type { Banner, BannerType, PublicBanner } from "./banner-types";

export type { Banner, BannerType, PublicBanner } from "./banner-types";

const STORE_FILE = path.join(process.cwd(), ".data", "banners.json");

function normalizeBanner(raw: Partial<Banner> & { id: string }): Banner {
  const discount = Number(raw.discountPercent);
  return {
    id: raw.id,
    type: (raw.type as BannerType) || "other",
    title: String(raw.title ?? ""),
    subtitle: String(raw.subtitle ?? ""),
    badgeText: String(raw.badgeText ?? ""),
    buttonText: String(raw.buttonText ?? ""),
    uiHeadline: String(raw.uiHeadline ?? ""),
    uiBody: String(raw.uiBody ?? ""),
    closesAt: raw.closesAt ? String(raw.closesAt) : null,
    showTimer: raw.showTimer !== false && Boolean(raw.closesAt),
    couponCode: String(raw.couponCode ?? "").trim().toUpperCase(),
    discountPercent:
      Number.isFinite(discount) && discount > 0
        ? Math.min(100, Math.max(0, Math.round(discount)))
        : 0,
    backgroundColor: String(raw.backgroundColor ?? "#0f766e"),
    textColor: String(raw.textColor ?? "#ffffff"),
    active: raw.active !== false,
    sortOrder: Number(raw.sortOrder) || 0,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
  };
}

export function toPublicBanner(banner: Banner): PublicBanner {
  const { couponCode, discountPercent: _d, ...rest } = banner;
  return {
    ...rest,
    hasCoupon: Boolean(couponCode && banner.discountPercent > 0),
  };
}

async function readAll(): Promise<Banner[]> {
  try {
    const raw = await fs.readFile(STORE_FILE, "utf8");
    const data = JSON.parse(raw) as Partial<Banner>[];
    if (!Array.isArray(data)) return [];
    return data
      .filter((b) => b && typeof b.id === "string")
      .map((b) => normalizeBanner(b as Partial<Banner> & { id: string }));
  } catch {
    return [];
  }
}

async function writeAll(banners: Banner[]): Promise<void> {
  await fs.mkdir(path.dirname(STORE_FILE), { recursive: true });
  await fs.writeFile(STORE_FILE, JSON.stringify(banners, null, 2), "utf8");
}

export async function listBanners(options?: {
  activeOnly?: boolean;
}): Promise<Banner[]> {
  const all = await readAll();
  const filtered = options?.activeOnly ? all.filter((b) => b.active) : all;
  return filtered.sort(
    (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
  );
}

export async function createBanner(
  input: Omit<Banner, "id" | "createdAt" | "updatedAt">
): Promise<Banner> {
  const all = await readAll();
  const now = new Date().toISOString();
  const banner = normalizeBanner({
    ...input,
    id: `ban_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
  });
  all.push(banner);
  await writeAll(all);
  return banner;
}

export async function updateBanner(
  id: string,
  patch: Partial<Omit<Banner, "id" | "createdAt">>
): Promise<Banner | null> {
  const all = await readAll();
  const idx = all.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  all[idx] = normalizeBanner({
    ...all[idx],
    ...patch,
    id,
    updatedAt: new Date().toISOString(),
  });
  await writeAll(all);
  return all[idx];
}

export async function deleteBanner(id: string): Promise<boolean> {
  const all = await readAll();
  const next = all.filter((b) => b.id !== id);
  if (next.length === all.length) return false;
  await writeAll(next);
  return true;
}

export async function findActiveCouponBanner(
  code: string
): Promise<Banner | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const active = await listBanners({ activeOnly: true });
  return (
    active.find(
      (b) =>
        b.couponCode &&
        b.couponCode === normalized &&
        b.discountPercent > 0 &&
        (!b.closesAt || new Date(b.closesAt).getTime() > Date.now())
    ) ?? null
  );
}
