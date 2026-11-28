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
  return Boolean(
    env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS") && env("SMTP_FROM")
  );
}

function resendConfigured(): boolean {
  return Boolean(env("RESEND_API_KEY") && env("SMTP_FROM"));
}

export function isMailConfigured(): boolean {
  return resendConfigured() || smtpConfigured();
}

function createTransport() {
  const host = env("SMTP_HOST");
  const port = Number(env("SMTP_PORT") || 465);
  const secureFlag = env("SMTP_SECURE");
  const secure =
    secureFlag === "true" ||
    secureFlag === "1" ||
    (!secureFlag && port === 465);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: env("SMTP_USER"),
      pass: env("SMTP_PASS"),
    },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });
}

function appBaseUrl(): string {
  return (env("NEXT_PUBLIC_APP_URL") || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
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
      `Date: ${
        order.paidAt
          ? new Date(order.paidAt).toLocaleString()
          : new Date().toLocaleString()
      }`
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
  | { filename: string; content: Buffer; contentType?: string }
  | undefined {
  if (template.fileBase64) {
    return {
      filename: template.fileName || "attachment",
      content: Buffer.from(template.fileBase64, "base64"),
      contentType: template.fileMimeType || undefined,
    };
  }
  if (!template.fileUrl) return undefined;
  if (template.fileUrl.startsWith("data:")) {
    const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(template.fileUrl);
    if (!match) return undefined;
    return {
      filename: template.fileName || "attachment",
      content: Buffer.from(match[2]!, "base64"),
      contentType: match[1],
    };
  }
  if (/^https?:\/\//i.test(template.fileUrl)) return undefined;
  // Local disk fallback (dev only — not available on Vercel)
  const rel = template.fileUrl.replace(/^\//, "");
  const full = path.join(process.cwd(), "public", rel);
  if (!fs.existsSync(full)) return undefined;
  const content = fs.readFileSync(full);
  const filename = template.fileName || path.basename(full);
  const contentType = filename.toLowerCase().endsWith(".pdf")
    ? "application/pdf"
    : undefined;
  return { filename, content, contentType };
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${ms}ms`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function sendViaResend(options: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<void> {
  const apiKey = env("RESEND_API_KEY");
  const payload: Record<string, unknown> = {
    from: options.from,
    to: [options.to],
    subject: options.subject,
    text: options.text,
    html: options.html,
  };
  if (options.replyTo) payload.reply_to = options.replyTo;
  if (options.attachments?.length) {
    payload.attachments = options.attachments.map((a) => ({
      filename: a.filename,
      content: a.content.toString("base64"),
      content_type: a.contentType,
    }));
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend ${res.status}: ${body.slice(0, 200)}`);
  }
}

async function sendViaSmtp(options: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<void> {
  const transport = createTransport();
  await withTimeout(
    transport.sendMail({
      from: options.from,
      to: options.to,
      replyTo: options.replyTo,
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    }),
    15_000,
    "SMTP send"
  );
}

async function deliver(options: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<void> {
  // Prefer Resend HTTPS on Render Free (SMTP ports are blocked there).
  if (resendConfigured()) {
    await sendViaResend(options);
    return;
  }
  if (smtpConfigured()) {
    await sendViaSmtp(options);
    return;
  }
  throw new Error(
    "No mail provider configured. Set RESEND_API_KEY (recommended on Render Free) or SMTP_* vars (needs paid Render for ports 465/587)."
  );
}

/**
 * Send participant thank-you + optional admin notify.
 * Never throws to callers that fire-and-forget; returns {sent,error}.
 */
export async function sendParticipantConfirmationEmail(
  order: PaymentOrder
): Promise<{ sent: boolean; error?: string; provider?: string }> {
  if (!isMailConfigured()) {
    return {
      sent: false,
      error:
        "Mail not configured. On Render Free use RESEND_API_KEY (SMTP ports are blocked).",
    };
  }

  const to = order.student.email;
  if (!to) {
    return { sent: false, error: "Participant has no email" };
  }

  // RESEND_FROM overrides SMTP_FROM when using Resend (must be a verified domain).
  const from = env("RESEND_FROM") || env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;
  const provider = resendConfigured() ? "resend" : "smtp";

  try {
    const template = await withTimeout(
      getParticipantEmailTemplate(),
      8_000,
      "email template load"
    );
    const { subject, text, html } = buildParticipantContent(order, template);
    const attachment = resolveAttachment(template);

    await deliver({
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
      try {
        await deliver({
          from,
          to: adminTo,
          replyTo,
          subject: `[New registration] ${order.participantId} — ${order.student.fullName}`,
          text: [
            `New participant submitted.`,
            ``,
          `Participant ID: ${order.participantId}`,
          `Name: ${order.student.fullName}`,
          `Username: @${order.student.username || "—"}`,
          `Email: ${order.student.email}`,
          `Phone: ${order.student.phone}`,
          `College: ${order.student.college}`,
          `Course/Year: ${order.student.courseYear}`,
            `Amount: ₹${order.amount}`,
            `Payment ID: ${order.paymentId || "—"}`,
            `Order ID: ${order.orderId}`,
          ].join("\n"),
          html: `<p>New participant <strong>${escapeHtml(order.participantId)}</strong> — ${escapeHtml(order.student.fullName)} (${escapeHtml(order.student.email)})</p>`,
        });
      } catch (adminErr) {
        console.warn(
          "[mail] admin notify failed:",
          adminErr instanceof Error ? adminErr.message : adminErr
        );
      }
    }

    return { sent: true, provider };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    console.error("[mail]", message);
    return { sent: false, error: message, provider };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
