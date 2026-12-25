import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  getCertificationSettings,
  getParticipantCertificate,
} from "@/lib/certification-store";
import {
  formatIssueDate,
  renderCertificateHtml,
} from "@/lib/certificate-template.mjs";
import { buildCertificateEmailContent } from "@/lib/launch-mail";
import { getPaymentByOrderId } from "@/lib/payment-store";

export const runtime = "nodejs";

/**
 * GET /api/admin/certification/preview?orderId=...
 * Returns the exact certificate HTML and email preview with the student's
 * name automatically fetched from MongoDB. Never sends any email.
 */
export async function GET(request: Request) {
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

    const [order, cert, settings] = await Promise.all([
      getPaymentByOrderId(orderId),
      getParticipantCertificate(orderId),
      getCertificationSettings(),
    ]);

    if (!order || order.status !== "paid") {
      return NextResponse.json(
        { ok: false, error: "Paid participant not found" },
        { status: 404 }
      );
    }

    const fullName =
      String(order.student?.fullName || "").replace(/\s+/g, " ").trim() ||
      "Participant";
    const certificateId = cert?.certificateId || "SOC26-PREVIEW";
    const issueDate = formatIssueDate(
      cert?.sentAt ? new Date(cert.sentAt) : new Date()
    );

    const certificateHtml = renderCertificateHtml({
      fullName,
      certificateId,
      issueDate,
    });

    const mailPreview = buildCertificateEmailContent(order, settings, {
      orderId: order.orderId,
      certificateId,
      fileUrl: "",
      fileName: "",
      sent: cert?.sent === true,
      sentAt: cert?.sentAt || null,
      lastError: cert?.lastError || null,
      updatedAt: cert?.updatedAt || new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      orderId: order.orderId,
      fullName,
      email: order.student.email,
      certificateId,
      certificateHtml,
      mailSubject: mailPreview.subject,
      mailText: mailPreview.text,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not generate preview";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
