import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import {
  getParticipantEmailTemplate,
  type ParticipantEmailTemplate,
} from "./email-template-store";
import {
  getPaymentByOrderId,
  type PaymentOrder,
} from "./payment-store";
import { escapeHtml } from "./security/html";

function env(name: string): string {
  return (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
}

export function isMailConfigured(): boolean {
  return Boolean(
    env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS") && env("SMTP_FROM")
  );
}

function createTransport(options?: { port?: number; secure?: boolean }) {
  const host = env("SMTP_HOST");
  const port = options?.port ?? Number(env("SMTP_PORT") || 465);
  const secureFlag = env("SMTP_SECURE");
  const secure =
    options?.secure ??
    (secureFlag === "true" ||
      secureFlag === "1" ||
      (!secureFlag && port === 465));
  // Port 587 uses STARTTLS; often required from Vercel when 465 is blocked
  const requireTLS = !secure && (port === 587 || port === 25);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS,
    auth: {
      user: env("SMTP_USER"),
      pass: env("SMTP_PASS"),
    },
    tls: {
      minVersion: "TLSv1.2",
      servername: host,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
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
  if (/^https?:\/\//i.test(url) || url.startsWith("data:")) return url;
  return `${appBaseUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

function usernameOf(order: PaymentOrder): string {
  return (order.student.username || "").replace(/^@/, "");
}

/** Replace template placeholders. Participant ID is intentionally NOT shown to participants. */
export function applyVars(text: string, order: PaymentOrder): string {
  const username = usernameOf(order);
  return (
    String(text || "")
      .replace(/\{\{\s*name\s*\}\}/gi, order.student.fullName || "—")
      .replace(
        /\{\{\s*username\s*\}\}/gi,
        username ? `@${username}` : "—"
      )
      // Strip participant-id placeholders from participant-facing mail
      .replace(/\{\{\s*participantId\s*\}\}/gi, "")
      .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
      .replace(/^\s*Participant ID:\s*$/gim, "")
      .replace(/Participant ID:\s*\n/gi, "")
      .replace(/\{\{\s*email\s*\}\}/gi, order.student.email || "—")
      .replace(/\{\{\s*phone\s*\}\}/gi, order.student.phone || "—")
      .replace(/\{\{\s*amount\s*\}\}/gi, String(order.amount))
      .replace(/\{\{\s*paymentId\s*\}\}/gi, order.paymentId || "—")
  );
}

/**
 * Participant confirmation mail — username only (no participant ID).
 */
export function buildParticipantContent(
  order: PaymentOrder,
  template: ParticipantEmailTemplate
): { subject: string; text: string; html: string } {
  const username = usernameOf(order);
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
    "Registration details",
    `Username: ${username ? `@${username}` : "—"}`,
    `Name: ${order.student.fullName}`,
    `Email: ${order.student.email}`,
    `Phone: ${order.student.phone}`,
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
    <div style="margin:0 0 18px;padding:16px 18px;border-radius:12px;background:#12262c;color:#fff">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.75;margin-bottom:6px">Your username</div>
      <div style="font-size:22px;font-weight:800">${escapeHtml(username ? `@${username}` : "—")}</div>
    </div>
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(thankYou)}</div>
    <div style="margin:20px 0;padding:14px 16px;border-radius:12px;background:#f4f7f6;border:1px solid #d5e0e3">
      <div style="font-weight:700;margin-bottom:8px">Registration details</div>
      <div>Username: <strong>${escapeHtml(username ? `@${username}` : "—")}</strong></div>
      <div>Name: <strong>${escapeHtml(order.student.fullName)}</strong></div>
      <div>Email: ${escapeHtml(order.student.email || "—")}</div>
      <div>Phone: ${escapeHtml(order.student.phone || "—")}</div>
    </div>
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

export async function sendViaSmtp(options: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<void> {
  const mailPayload = {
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
  };

  const configuredPort = Number(env("SMTP_PORT") || 465);
  try {
    await withTimeout(
      createTransport().sendMail(mailPayload),
      35_000,
      "SMTP send"
    );
  } catch (err) {
    // Vercel → GoDaddy: 465 often fails; retry once on 587 STARTTLS
    if (configuredPort === 465) {
      await withTimeout(
        createTransport({ port: 587, secure: false }).sendMail(mailPayload),
        35_000,
        "SMTP send (587 fallback)"
      );
      return;
    }
    throw err;
  }
}

/**
 * Send participant thank-you + optional admin notify via GoDaddy SMTP.
 */
export async function sendParticipantConfirmationEmail(
  order: PaymentOrder
): Promise<{ sent: boolean; error?: string; provider?: string }> {
  if (!isMailConfigured()) {
    return {
      sent: false,
      error:
        "SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM.",
    };
  }

  // Always re-load from DB so participantId / student fields are fresh
  let finalOrder = order;
  try {
    const fresh = await getPaymentByOrderId(order.orderId);
    if (fresh) {
      finalOrder = fresh;
    }
  } catch {
    /* use provided order */
  }

  const to = finalOrder.student.email;
  if (!to) {
    return { sent: false, error: "Participant has no email" };
  }
  const from = env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;

  try {
    const template = await withTimeout(
      getParticipantEmailTemplate(),
      8_000,
      "email template load"
    );
    const { subject, text, html } = buildParticipantContent(
      finalOrder,
      template
    );
    // Attachments often time out on serverless SMTP — send body first; attach best-effort
    let attachment:
      | { filename: string; content: Buffer; contentType?: string }
      | undefined;
    try {
      attachment = resolveAttachment(template);
    } catch {
      attachment = undefined;
    }

    await sendViaSmtp({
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
        const uname = usernameOf(finalOrder);
        const pid = finalOrder.participantId || "—";
        await sendViaSmtp({
          from,
          to: adminTo,
          replyTo,
          subject: `[New registration] ${pid} — ${finalOrder.student.fullName}`,
          text: [
            `New participant registered.`,
            ``,
            `Participant ID: ${pid}`,
            `Name: ${finalOrder.student.fullName}`,
            `Username: @${uname || "—"}`,
            `Email: ${finalOrder.student.email}`,
            `Phone: ${finalOrder.student.phone}`,
            `College: ${finalOrder.student.college}`,
            `Course/Year: ${finalOrder.student.courseYear}`,
            `Amount: ₹${finalOrder.amount}`,
            `Payment ID: ${finalOrder.paymentId || "—"}`,
            `Order ID: ${finalOrder.orderId}`,
          ].join("\n"),
          html: `<p>Participant ID <strong>${escapeHtml(pid)}</strong> — ${escapeHtml(finalOrder.student.fullName)} (@${escapeHtml(uname || "—")}) · ${escapeHtml(finalOrder.student.email)}</p>`,
        });
      } catch (adminErr) {
        void adminErr;
      }
    }

    return { sent: true, provider: "smtp" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    // Retry once without attachment (common Vercel SMTP timeout cause)
    try {
      const template = await getParticipantEmailTemplate();
      const { subject, text, html } = buildParticipantContent(
        finalOrder,
        template
      );
      await sendViaSmtp({
        from,
        to,
        replyTo,
        subject,
        text,
        html,
      });
      return { sent: true, provider: "smtp" };
    } catch {
      return { sent: false, error: message, provider: "smtp" };
    }
  }
}
