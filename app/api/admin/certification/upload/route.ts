import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  deleteParticipantCertificateFile,
  updateCertificationSettings,
  upsertParticipantCertificate,
} from "@/lib/certification-store";
import { getPaymentByOrderId } from "@/lib/payment-store";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 4 * 1024 * 1024; // 4MB (safe for serverless + Mongo)
const ALLOWED_IMAGE = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const ALLOWED_FILE = new Set([...ALLOWED_IMAGE, "application/pdf"]);

export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const form = await request.formData();
    const kind = String(form.get("kind") || "template_file");
    const orderId = String(form.get("orderId") || "").trim();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Missing file" },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File too large (max 4MB)" },
        { status: 400 }
      );
    }

    const allowedSet = kind === "template_image" ? ALLOWED_IMAGE : ALLOWED_FILE;
    if (!allowedSet.has(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            kind === "template_image"
              ? "Only images (png/jpg/webp/gif) allowed"
              : "Only images (png/jpg/webp/gif) or PDF allowed",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64 = buffer.toString("base64");
    const dataUrl = `data:${file.type};base64,${base64}`;
    const safeFileName = (file.name || "certificate").slice(0, 180);

    if (kind === "participant_file") {
      if (!orderId) {
        return NextResponse.json(
          { ok: false, error: "orderId is required for participant file" },
          { status: 400 }
        );
      }
      const order = await getPaymentByOrderId(orderId);
      if (!order || order.status !== "paid") {
        return NextResponse.json(
          { ok: false, error: "Paid participant not found" },
          { status: 404 }
        );
      }
      const cert = await upsertParticipantCertificate(orderId, {
        fileUrl: dataUrl,
        fileName: safeFileName,
        fileBase64: base64,
        fileMimeType: file.type,
      });
      return NextResponse.json({
        ok: true,
        kind,
        orderId,
        certificateId: cert.certificateId,
        fileName: cert.fileName,
        hasCustomFile: true,
      });
    }

    if (kind === "template_image") {
      await updateCertificationSettings({ templateImageUrl: dataUrl });
      return NextResponse.json({
        ok: true,
        kind,
        previewUrl: dataUrl,
      });
    }

    await updateCertificationSettings({
      templateFileUrl: dataUrl,
      templateFileName: safeFileName,
      templateFileBase64: base64,
      templateFileMimeType: file.type,
    });
    return NextResponse.json({
      ok: true,
      kind,
      fileName: safeFileName,
      hasTemplateFile: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const orderId = (searchParams.get("orderId") || "").trim();
    if (!orderId) {
      return NextResponse.json(
        { ok: false, error: "orderId is required" },
        { status: 400 }
      );
    }
    await deleteParticipantCertificateFile(orderId);
    return NextResponse.json({ ok: true, orderId, cleared: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not clear file";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
