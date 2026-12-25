import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  getCertificationSettings,
  listParticipantCertificates,
  updateCertificationSettings,
  upsertParticipantCertificate,
  type CertificationSettings,
} from "@/lib/certification-store";
import { listPaymentOrders } from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const [settings, paidOrders, certs] = await Promise.all([
      getCertificationSettings(),
      listPaymentOrders({ status: "paid" }),
      listParticipantCertificates(),
    ]);

    const certByOrder = new Map(certs.map((c) => [c.orderId, c]));

    const participants = paidOrders.map((p) => {
      const cert = certByOrder.get(p.orderId);
      return {
        orderId: p.orderId,
        fullName: p.student.fullName,
        username: p.student.username || "",
        email: p.student.email,
        college: p.student.college,
        courseYear: p.student.courseYear,
        paidAt: p.paidAt,
        certificateId: cert?.certificateId || null,
        hasCustomFile: Boolean(cert?.fileUrl || cert?.fileBase64),
        fileName: cert?.fileName || "",
        sent: cert?.sent === true,
        sentAt: cert?.sentAt || null,
        lastError: cert?.lastError || null,
        updatedAt: cert?.updatedAt || null,
      };
    });

    const withCustomFile = participants.filter((p) => p.hasCustomFile).length;
    const sentCount = participants.filter((p) => p.sent).length;

    return NextResponse.json({
      ok: true,
      settings: {
        sendingEnabled: settings.sendingEnabled,
        subject: settings.subject,
        bodyMessage: settings.bodyMessage,
        footerText: settings.footerText,
        templateImageUrl: settings.templateImageUrl,
        templateFileUrl: settings.templateFileUrl ? "uploaded" : "",
        templateFileName: settings.templateFileName,
        hasTemplateFile: Boolean(
          settings.templateFileUrl || settings.templateFileBase64
        ),
        updatedAt: settings.updatedAt,
      },
      participants,
      summary: {
        totalPaid: participants.length,
        withCustomFile,
        sent: sentCount,
        pending: participants.length - sentCount,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not load certification data";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as
      | (Partial<CertificationSettings> & {
          clearTemplateImage?: boolean;
          clearTemplateFile?: boolean;
          assignMissingIds?: boolean;
        })
      | null;

    if (!body) {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (body.assignMissingIds) {
      const [paidOrders, certs] = await Promise.all([
        listPaymentOrders({ status: "paid" }),
        listParticipantCertificates(),
      ]);
      const certByOrder = new Map(certs.map((c) => [c.orderId, c]));
      let assigned = 0;
      for (const order of paidOrders) {
        if (!certByOrder.get(order.orderId)?.certificateId) {
          await upsertParticipantCertificate(order.orderId, {});
          assigned++;
        }
      }
      securityLog("info", "ADMIN_CERT_IDS_ASSIGNED", { assigned });
      return NextResponse.json({ ok: true, assigned });
    }

    if (body.subject !== undefined && !String(body.subject).trim()) {
      return NextResponse.json(
        { ok: false, error: "Subject is required" },
        { status: 400 }
      );
    }
    if (
      body.bodyMessage !== undefined &&
      String(body.bodyMessage).trim().length < 5
    ) {
      return NextResponse.json(
        { ok: false, error: "Message body is too short" },
        { status: 400 }
      );
    }

    const patch: Partial<CertificationSettings> = {};
    if (typeof body.sendingEnabled === "boolean") {
      patch.sendingEnabled = body.sendingEnabled;
    }
    if (body.subject !== undefined) patch.subject = body.subject;
    if (body.bodyMessage !== undefined) patch.bodyMessage = body.bodyMessage;
    if (body.footerText !== undefined) patch.footerText = body.footerText;
    if (body.clearTemplateImage) {
      patch.templateImageUrl = "";
    } else if (body.templateImageUrl !== undefined) {
      patch.templateImageUrl = body.templateImageUrl;
    }
    if (body.clearTemplateFile) {
      patch.templateFileUrl = "";
      patch.templateFileName = "";
      patch.templateFileBase64 = "";
      patch.templateFileMimeType = "";
    }

    const updated = await updateCertificationSettings(patch);

    if (typeof body.sendingEnabled === "boolean") {
      securityLog("warn", "ADMIN_CERT_SENDING_TOGGLED", {
        sendingEnabled: updated.sendingEnabled,
      });
    }

    return NextResponse.json({
      ok: true,
      settings: {
        sendingEnabled: updated.sendingEnabled,
        subject: updated.subject,
        bodyMessage: updated.bodyMessage,
        footerText: updated.footerText,
        templateImageUrl: updated.templateImageUrl,
        templateFileUrl: updated.templateFileUrl ? "uploaded" : "",
        templateFileName: updated.templateFileName,
        hasTemplateFile: Boolean(
          updated.templateFileUrl || updated.templateFileBase64
        ),
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
