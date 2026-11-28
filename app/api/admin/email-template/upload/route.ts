import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { updateParticipantEmailTemplate } from "@/lib/email-template-store";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 4 * 1024 * 1024; // 4MB (safe for serverless + Mongo)
const ALLOWED = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

/**
 * Stores uploads in Mongo as data URLs / base64 — Vercel has no persistent disk.
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const kind = String(form.get("kind") || "image"); // image | file
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Missing file" },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File too large (max 4MB on Vercel)" },
        { status: 400 }
      );
    }
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json(
        { ok: false, error: "Only images (png/jpg/webp/gif) or PDF allowed" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64 = buffer.toString("base64");
    const dataUrl = `data:${file.type};base64,${base64}`;

    if (kind === "file") {
      await updateParticipantEmailTemplate({
        fileUrl: dataUrl,
        fileName: file.name || "attachment",
        fileBase64: base64,
        fileMimeType: file.type,
      });
    } else {
      await updateParticipantEmailTemplate({ imageUrl: dataUrl });
    }

    return NextResponse.json({
      ok: true,
      kind,
      url: dataUrl.slice(0, 64) + "…",
      previewUrl: dataUrl,
      fileName: file.name || "attachment",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
