import type { Collection } from "mongodb";
import type { Banner, BannerType, PublicBanner } from "./banner-types";
import { getDb, isMongoConfigured } from "./mongodb";

export type { Banner, BannerType, PublicBanner } from "./banner-types";

type BannerDoc = Banner & { _id?: string };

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
  const { couponCode: _c, discountPercent: _d, ...rest } = banner;
  return {
    ...rest,
    hasCoupon: Boolean(banner.couponCode && banner.discountPercent > 0),
  };
}

async function collection(): Promise<Collection<BannerDoc>> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required (Vercel has no persistent local disk)");
  }
  const db = await getDb();
  return db.collection<BannerDoc>("banners");
}

function withoutMongoId(doc: BannerDoc): Banner {
  const { _id: _drop, ...rest } = doc;
  return normalizeBanner(rest as Banner);
}

export async function listBanners(options?: {
  activeOnly?: boolean;
}): Promise<Banner[]> {
  const col = await collection();
  const filter = options?.activeOnly ? { active: true } : {};
  const docs = await col.find(filter).toArray();
  return docs
    .map(withoutMongoId)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
    );
}

export async function createBanner(
  input: Omit<Banner, "id" | "createdAt" | "updatedAt">
): Promise<Banner> {
  const col = await collection();
  const now = new Date().toISOString();
  const banner = normalizeBanner({
    ...input,
    id: `ban_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
  });
  await col.insertOne({ ...banner });
  return banner;
}

export async function updateBanner(
  id: string,
  patch: Partial<Omit<Banner, "id" | "createdAt">>
): Promise<Banner | null> {
  const col = await collection();
  const existing = await col.findOne({ id });
  if (!existing) return null;
  const next = normalizeBanner({
    ...withoutMongoId(existing),
    ...patch,
    id,
    updatedAt: new Date().toISOString(),
  });
  await col.updateOne({ id }, { $set: next });
  return next;
}

export async function deleteBanner(id: string): Promise<boolean> {
  const col = await collection();
  const result = await col.deleteOne({ id });
  return result.deletedCount > 0;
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
