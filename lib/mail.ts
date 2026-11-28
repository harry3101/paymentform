import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import {
  getParticipantEmailTemplate,
  type ParticipantEmailTemplate,
} from "./email-template-store";
import type { PaymentOrder } from "./payment-store";

function env(name: string): string {
  return (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
}

function smtpConfigured(): boolean {
  return Boolean(env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS") && env("SMTP_FROM"));
}

function createTransport() {
  const host = env("SMTP_HOST");
  const port = Number(env("SMTP_PORT") || 465);
  const secureFlag = env("SMTP_SECURE");
  const secure =
    secureFlag === "true" || secureFlag === "1" || (!secureFlag && port === 465);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: env("SMTP_USER"),
      pass: env("SMTP_PASS"),
    },
  });
}

function appBaseUrl(): string {
  return (env("NEXT_PUBLIC_APP_URL") || "http://localhost:3000").replace(/\/$/, "");
}

function absoluteUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${appBaseUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

function applyVars(text: string, order: PaymentOrder): string {
  return text
    .replaceAll("{{name}}", order.student.fullName)
    .replaceAll("{{amount}}", String(order.amount))
    .replaceAll("{{paymentId}}", order.paymentId || "—");
}

function buildParticipantContent(
  order: PaymentOrder,
  template: ParticipantEmailTemplate
): { subject: string; text: string; html: string } {
  const thankYou = applyVars(template.thankYouMessage, order);
  const subject = applyVars(template.subject, order);

  const receiptLines: string[] = [];
  if (template.showPaymentReceipt) {
    receiptLines.push(
      template.receiptTitle || "Payment receipt",
      `Amount paid: ₹${order.amount}`,
      order.paymentId ? `Payment ID: ${order.paymentId}` : "Payment ID: —",
      `Date: ${order.paidAt ? new Date(order.paidAt).toLocaleString() : new Date().toLocaleString()}`
    );
  }

  const linkLines: string[] = [];
  if (template.whatsappUrl) {
    linkLines.push(
      `${template.whatsappLabel || "WhatsApp community"}: ${template.whatsappUrl}`
    );
  }
  if (template.extraLinkUrl) {
    linkLines.push(
      `${template.extraLinkLabel || "Link"}: ${template.extraLinkUrl}`
    );
  }

  const text = [
    thankYou,
    "",
    ...receiptLines,
    receiptLines.length ? "" : null,
    ...linkLines,
    linkLines.length ? "" : null,
    template.footerText,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const imageAbs = absoluteUrl(template.imageUrl);
  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#12262c;line-height:1.5">
    ${
      imageAbs
        ? `<div style="margin:0 0 18px"><img src="${escapeHtml(imageAbs)}" alt="" style="max-width:100%;border-radius:12px;display:block"/></div>`
        : ""
    }
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(thankYou)}</div>
    ${
      template.showPaymentReceipt
        ? `<div style="margin:20px 0;padding:14px 16px;border-radius:12px;background:#f4f7f6;border:1px solid #d5e0e3">
            <div style="font-weight:700;margin-bottom:8px">${escapeHtml(template.receiptTitle || "Payment receipt")}</div>
            <div>Amount paid: <strong>₹${order.amount}</strong></div>
            <div>Payment ID: ${escapeHtml(order.paymentId || "—")}</div>
            <div>Date: ${escapeHtml(
              order.paidAt
                ? new Date(order.paidAt).toLocaleString()
                : new Date().toLocaleString()
            )}</div>
          </div>`
        : ""
    }
    ${
      template.whatsappUrl
        ? `<p style="margin:18px 0"><a href="${escapeHtml(template.whatsappUrl)}" style="display:inline-block;background:#25D366;color:#fff;text-decoration:none;font-weight:700;padding:12px 16px;border-radius:10px">${escapeHtml(template.whatsappLabel || "Join WhatsApp")}</a></p>`
        : ""
    }
    ${
      template.extraLinkUrl
        ? `<p style="margin:12px 0"><a href="${escapeHtml(template.extraLinkUrl)}">${escapeHtml(template.extraLinkLabel || template.extraLinkUrl)}</a></p>`
        : ""
    }
    <p style="margin-top:22px;color:#5b7076;font-size:13px">${escapeHtml(template.footerText)}</p>
  </div>`;

  return { subject, text, html };
}

function resolveAttachment(template: ParticipantEmailTemplate):
  | { filename: string; path: string }
  | undefined {
  if (!template.fileUrl) return undefined;
  if (/^https?:\/\//i.test(template.fileUrl)) {
    return undefined; // remote URL: skip binary attach; link is enough in body if needed
  }
  const rel = template.fileUrl.replace(/^\//, "");
  const full = path.join(process.cwd(), "public", rel);
  if (!fs.existsSync(full)) return undefined;
  return {
    filename: template.fileName || path.basename(full),
    path: full,
  };
}

export async function sendParticipantConfirmationEmail(
  order: PaymentOrder
): Promise<{ sent: boolean; error?: string }> {
  if (!smtpConfigured()) {
    return {
      sent: false,
      error: "SMTP is not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM)",
    };
  }

  const to = order.student.email;
  if (!to) {
    return { sent: false, error: "Participant has no email" };
  }

  const from = env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;
  const template = await getParticipantEmailTemplate();
  const { subject, text, html } = buildParticipantContent(order, template);
  const attachment = resolveAttachment(template);

  try {
    const transport = createTransport();
    await transport.sendMail({
      from,
      to,
      replyTo,
      subject,
      text,
      html,
      attachments: attachment ? [attachment] : undefined,
    });

    const adminTo = env("ADMIN_NOTIFY_EMAIL");
    if (adminTo) {
      await transport.sendMail({
        from,
        to: adminTo,
        replyTo,
        subject: `[New registration] ${order.participantId} — ${order.student.fullName}`,
        text: [
          `New participant submitted.`,
          ``,
          `Participant ID: ${order.participantId}`,
          `Name: ${order.student.fullName}`,
          `Email: ${order.student.email}`,
          `Phone: ${order.student.phone}`,
          `College: ${order.student.college}`,
          `Course/Year: ${order.student.courseYear}`,
          `Amount: ₹${order.amount}`,
          `Payment ID: ${order.paymentId || "—"}`,
          `Order ID: ${order.orderId}`,
        ].join("\n"),
      });
    }

    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    console.error("[mail]", message);
    return { sent: false, error: message };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
