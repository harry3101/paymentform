import {
  type CertificationSettings,
  type ParticipantCertificate,
} from "./certification-store";
import { isMailConfigured, sendViaSmtp } from "./mail";
import { type PasswordLaunchSettings } from "./password-launch-store";
import { type PaymentOrder } from "./payment-store";
import { escapeHtml } from "./security/html";

function env(name: string): string {
  return (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
}

function usernameOf(order: PaymentOrder): string {
  return (order.student.username || "").replace(/^@/, "");
}

function stripParticipantId(text: string): string {
  return String(text || "")
    .replace(/\{\{\s*participantId\s*\}\}/gi, "")
    .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
    .replace(/^\s*Participant ID:\s*$/gim, "")
    .replace(/Participant ID:\s*\n/gi, "");
}

function fullNameOf(order: PaymentOrder): string {
  return String(order.student.fullName || "").replace(/\s+/g, " ").trim() || "Participant";
}

function applyCommonVars(text: string, order: PaymentOrder): string {
  const username = usernameOf(order);
  const fullName = fullNameOf(order);
  return stripParticipantId(text)
    .replace(/\{\{\s*name\s*\}\}/gi, fullName)
    .replace(/\{\{\s*username\s*\}\}/gi, username ? `@${username}` : "—")
    .replace(/\{\{\s*email\s*\}\}/gi, order.student.email || "—")
    .replace(/\{\{\s*college\s*\}\}/gi, order.student.college || "—");
}

function safeHref(url: string): string {
  const trimmed = String(url || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

function resolveFileAttachment(options: {
  fileBase64?: string;
  fileUrl?: string;
  fileName?: string;
  fileMimeType?: string;
}): { filename: string; content: Buffer; contentType?: string } | undefined {
  if (options.fileBase64) {
    return {
      filename: options.fileName || "certificate",
      content: Buffer.from(options.fileBase64, "base64"),
      contentType: options.fileMimeType || undefined,
    };
  }
  if (options.fileUrl && options.fileUrl.startsWith("data:")) {
    const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(options.fileUrl);
    if (!match) return undefined;
    return {
      filename: options.fileName || "certificate",
      content: Buffer.from(match[2]!, "base64"),
      contentType: match[1],
    };
  }
  return undefined;
}

/**
 * Pure builder for Certification emails.
 * Never exposes participantId to participants.
 */
export function buildCertificateEmailContent(
  order: PaymentOrder,
  settings: CertificationSettings,
  certificate?: ParticipantCertificate | null
): { subject: string; text: string; html: string } {
  const fullName = fullNameOf(order);
  const certId = certificate?.certificateId || "—";
  const subject = applyCommonVars(settings.subject, order).replace(
    /\{\{\s*certificateId\s*\}\}/gi,
    certId
  );
  let body = applyCommonVars(settings.bodyMessage, order).replace(
    /\{\{\s*certificateId\s*\}\}/gi,
    certId
  );
  if (!body.toLowerCase().includes(fullName.toLowerCase())) {
    body = `Hi ${fullName},\n\n${body}`;
  }

  const text = [
    body,
    "",
    `Presented to: ${fullName}`,
    certId !== "—" ? `Certificate ID: ${certId}` : null,
    "",
    settings.footerText,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const imgSrc =
    settings.templateImageUrl &&
    (/^https?:\/\//i.test(settings.templateImageUrl) ||
      settings.templateImageUrl.startsWith("data:"))
      ? settings.templateImageUrl
      : "";

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#12262c;line-height:1.5">
    ${
      imgSrc
        ? `<div style="margin:0 0 18px"><img src="${escapeHtml(imgSrc)}" alt="Certificate" style="max-width:100%;border-radius:12px;display:block"/></div>`
        : ""
    }
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(body)}</div>
    <div style="margin:18px 0;padding:12px 16px;border-radius:12px;background:#f4f7f6;border:1px solid #d5e0e3">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#5b7076">Certificate details</div>
      <div style="font-size:16px;font-weight:700;margin-top:4px;color:#063D2E">Presented to: ${escapeHtml(fullName)}</div>
      ${
        certId !== "—"
          ? `<div style="font-size:14px;font-weight:700;margin-top:4px;color:#063D2E">Certificate ID: ${escapeHtml(certId)}</div>`
          : ""
      }
    </div>
    <p style="margin-top:22px;color:#5b7076;font-size:13px">${escapeHtml(settings.footerText)}</p>
  </div>`;

  return { subject, text, html };
}

/**
 * Pure builder for Password Launch emails.
 * Never exposes participantId to participants.
 */
export function buildPasswordLaunchEmailContent(
  order: PaymentOrder,
  settings: PasswordLaunchSettings,
  plainPassword: string
): { subject: string; text: string; html: string } {
  const username = usernameOf(order);
  const loginHref = safeHref(settings.loginUrl);

  const replacePasswordVars = (raw: string) =>
    applyCommonVars(raw, order)
      .replace(/\{\{\s*password\s*\}\}/gi, plainPassword)
      .replace(/\{\{\s*loginUrl\s*\}\}/gi, loginHref || "—");

  const subject = replacePasswordVars(settings.subject);
  const body = replacePasswordVars(settings.bodyMessage);

  const text = [
    body,
    "",
    "Login credentials",
    `Username: ${username ? `@${username}` : "—"}`,
    `Email: ${order.student.email}`,
    `Password: ${plainPassword}`,
    loginHref ? `Login URL: ${loginHref}` : null,
    "",
    settings.footerText,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#12262c;line-height:1.5">
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(body)}</div>
    <div style="margin:20px 0;padding:16px 18px;border-radius:12px;background:#12262c;color:#fff">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.75;margin-bottom:8px">Your login credentials</div>
      <div>Username: <strong>${escapeHtml(username ? `@${username}` : "—")}</strong></div>
      <div>Email: <strong>${escapeHtml(order.student.email || "—")}</strong></div>
      <div style="margin-top:6px">Password: <code style="background:rgba(255,255,255,0.14);padding:3px 8px;border-radius:6px;font-weight:700">${escapeHtml(plainPassword)}</code></div>
    </div>
    ${
      loginHref
        ? `<p style="margin:18px 0"><a href="${escapeHtml(loginHref)}" style="display:inline-block;background:#1fb87e;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Login to SOC Arena Hackathon</a></p>
           <p style="font-size:12px;color:#5b7076;word-break:break-all">Platform URL: <a href="${escapeHtml(loginHref)}">${escapeHtml(loginHref)}</a></p>`
        : ""
    }
    <p style="margin-top:22px;color:#5b7076;font-size:13px">${escapeHtml(settings.footerText)}</p>
  </div>`;

  return { subject, text, html };
}

/**
 * Safety-gated certificate email sender.
 * Refuses to send unless settings.sendingEnabled === true.
 */
export async function sendCertificateEmail(
  order: PaymentOrder,
  settings: CertificationSettings,
  certificate?: ParticipantCertificate | null
): Promise<{ sent: boolean; error?: string }> {
  if (settings.sendingEnabled !== true) {
    return {
      sent: false,
      error: "Certification sending is paused. Enable sending first.",
    };
  }
  if (!isMailConfigured()) {
    return {
      sent: false,
      error:
        "SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM.",
    };
  }
  if (!order.student?.email) {
    return { sent: false, error: "Participant has no email address" };
  }

  const from = env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;
  const { subject, text, html } = buildCertificateEmailContent(
    order,
    settings,
    certificate
  );

  // Prefer per-participant file over shared template file
  const perStudentAttachment = certificate
    ? resolveFileAttachment({
        fileBase64: certificate.fileBase64,
        fileUrl: certificate.fileUrl,
        fileName: certificate.fileName,
        fileMimeType: certificate.fileMimeType,
      })
    : undefined;
  const sharedAttachment = resolveFileAttachment({
    fileBase64: settings.templateFileBase64,
    fileUrl: settings.templateFileUrl,
    fileName: settings.templateFileName,
    fileMimeType: settings.templateFileMimeType,
  });
  const attachment = perStudentAttachment || sharedAttachment;

  try {
    await sendViaSmtp({
      from,
      to: order.student.email,
      replyTo,
      subject,
      text,
      html,
      attachments: attachment ? [attachment] : undefined,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Failed to send certificate",
    };
  }
}

/**
 * Safety-gated password launch email sender.
 * Refuses to send unless settings.sendingEnabled === true.
 */
export async function sendPasswordLaunchEmail(
  order: PaymentOrder,
  settings: PasswordLaunchSettings,
  plainPassword: string
): Promise<{ sent: boolean; error?: string }> {
  if (settings.sendingEnabled !== true) {
    return {
      sent: false,
      error: "Password launch sending is paused. Enable sending first.",
    };
  }
  if (!isMailConfigured()) {
    return {
      sent: false,
      error:
        "SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM.",
    };
  }
  if (!order.student?.email) {
    return { sent: false, error: "Participant has no email address" };
  }
  if (!plainPassword) {
    return { sent: false, error: "No password configured for participant" };
  }

  const from = env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;
  const { subject, text, html } = buildPasswordLaunchEmailContent(
    order,
    settings,
    plainPassword
  );

  try {
    await sendViaSmtp({
      from,
      to: order.student.email,
      replyTo,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error:
        err instanceof Error ? err.message : "Failed to send launch password",
    };
  }
}
