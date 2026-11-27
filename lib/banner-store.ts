import { promises as fs } from "fs";
import path from "path";

export type BannerType = "early_bird" | "after_early_bird" | "other";

export interface Banner {
  id: string;
  type: BannerType;
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  backgroundColor: string;
  textColor: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const STORE_FILE = path.join(process.cwd(), ".data", "banners.json");

async function readAll(): Promise<Banner[]> {
  try {
    const raw = await fs.readFile(STORE_FILE, "utf8");
    const data = JSON.parse(raw) as Banner[];
    return Array.isArray(data) ? data : [];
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
  return filtered.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
}

export async function createBanner(
  input: Omit<Banner, "id" | "createdAt" | "updatedAt">
): Promise<Banner> {
  const all = await readAll();
  const now = new Date().toISOString();
  const banner: Banner = {
    ...input,
    id: `ban_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
  };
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
  all[idx] = {
    ...all[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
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
