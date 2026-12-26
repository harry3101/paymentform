import { isMailConfigured, sendViaSmtp } from "./mail";
import { type PaymentOrder } from "./payment-store";
import { escapeHtml } from "./security/html";
import {
  WORKSHOP_USERNAME_NOTE,
  type WorkshopMeetingSettings,
} from "./workshop-meeting-store";

function env(name: string): string {
  return (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
}

function safeHref(url: string): string {
  const trimmed = String(url || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

function fullNameOf(order: PaymentOrder): string {
  return (
    String(order.student?.fullName || "").replace(/\s+/g, " ").trim() ||
    "Participant"
  );
}

function usernameOf(order: PaymentOrder): string {
  return String(order.student?.username || "").replace(/^@/, "").trim();
}

/**
 * Pure builder for Workshop Meeting invitation emails.
 * Never exposes participant ID — shows name, registration username,
 * meeting link, password, timings, platform, and join reminder.
 */
export function buildWorkshopMeetingEmailContent(
  order: PaymentOrder,
  settings: WorkshopMeetingSettings
): { subject: string; text: string; html: string } {
  const fullName = fullNameOf(order);
  const rawUsername = usernameOf(order);
  const usernameDisplay = rawUsername ? `@${rawUsername}` : "—";
  const meetingLink = safeHref(settings.meetingLink);
  const meetingPassword = String(settings.meetingPassword || "").trim() || "—";
  const timings = String(settings.timings || "").trim() || "—";
  const platform = String(settings.platform || "").trim() || "Meet Hour";

  const applyVars = (raw: string) =>
    String(raw || "")
      .replace(/\{\{\s*participantId\s*\}\}/gi, "")
      .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
      .replace(/^[ \t]*Participant ID:[^\n]*\n?/gim, "")
      .replace(/\{\{\s*name\s*\}\}/gi, fullName)
      .replace(/\{\{\s*username\s*\}\}/gi, usernameDisplay)
      .replace(/\{\{\s*email\s*\}\}/gi, order.student?.email || "—")
      .replace(/\{\{\s*meetingLink\s*\}\}/gi, meetingLink || "—")
      .replace(/\{\{\s*meetingPassword\s*\}\}/gi, meetingPassword)
      .replace(/\{\{\s*timings\s*\}\}/gi, timings)
      .replace(/\{\{\s*platform\s*\}\}/gi, platform);

  const subject = applyVars(settings.subject);
  let body = applyVars(settings.bodyMessage).trim();
  if (!body.toLowerCase().includes(fullName.toLowerCase())) {
    body = `Hi ${fullName},\n\n${body}`;
  }
  if (!/join with given username during registration/i.test(body)) {
    body = `${body}\n\n${WORKSHOP_USERNAME_NOTE}`;
  }

  const text = [
    body,
    "",
    "Meeting details",
    `Name: ${fullName}`,
    `Username: ${usernameDisplay}`,
    `Platform: ${platform}`,
    `Timings: ${timings}`,
    `Password: ${meetingPassword}`,
    meetingLink ? `Join the meeting: ${meetingLink}` : null,
    "",
    WORKSHOP_USERNAME_NOTE,
    "",
    settings.footerText,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:580px;margin:0 auto;color:#12262c;line-height:1.55">
    <div style="padding:18px 20px;border-radius:14px;background:#063D2E;color:#FFF8E9;margin-bottom:18px">
      <div style="font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#B8E82B;font-weight:700">Curious Rabit · Workshop Meeting</div>
      <div style="font-size:22px;font-weight:800;margin-top:4px">You are invited to the workshop</div>
    </div>

    <div style="white-space:pre-wrap;font-size:15px;margin-bottom:18px">${escapeHtml(body)}</div>

    <div style="margin:18px 0;padding:18px 20px;border-radius:12px;background:#f4f7f6;border:1px solid #d5e0e3">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#5b7076;font-weight:700;margin-bottom:10px">Workshop meeting details</div>
      <div style="margin-bottom:6px"><strong>Name:</strong> ${escapeHtml(fullName)}</div>
      <div style="margin-bottom:6px"><strong>Username:</strong> <code style="background:#e4ecee;padding:2px 7px;border-radius:6px;font-weight:800">${escapeHtml(usernameDisplay)}</code></div>
      <div style="margin-bottom:6px"><strong>Platform:</strong> ${escapeHtml(platform)}</div>
      <div style="margin-bottom:6px"><strong>Timings:</strong> ${escapeHtml(timings)}</div>
      <div style="margin-bottom:6px"><strong>Password:</strong> <code style="background:#12262c;color:#ffffff;padding:3px 8px;border-radius:6px;font-weight:700">${escapeHtml(meetingPassword)}</code></div>
    </div>

    <div style="margin:14px 0;padding:12px 16px;border-radius:10px;background:#fff8e6;border:1px solid #f0cf85;color:#7a4f01;font-weight:600;font-size:14px">
      ${escapeHtml(WORKSHOP_USERNAME_NOTE)}
    </div>

    ${
      meetingLink
        ? `<p style="margin:20px 0">
            <a href="${escapeHtml(meetingLink)}" style="display:inline-block;background:#1fb87e;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Join meeting on ${escapeHtml(platform)}</a>
          </p>
          <p style="font-size:12px;color:#5b7076;word-break:break-all">Direct link: <a href="${escapeHtml(meetingLink)}">${escapeHtml(meetingLink)}</a></p>`
        : ""
    }

    <p style="margin-top:22px;color:#5b7076;font-size:13px">${escapeHtml(settings.footerText)}</p>
  </div>`;

  return { subject, text, html };
}

/**
 * Manual SMTP sender for workshop meeting invitations.
 * Called ONLY from explicit admin button actions (never automatically).
 */
export async function sendWorkshopMeetingEmail(
  order: PaymentOrder,
  settings: WorkshopMeetingSettings,
  overrideTo?: string
): Promise<{ sent: boolean; error?: string }> {
  if (!isMailConfigured()) {
    return {
      sent: false,
      error:
        "SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM.",
    };
  }
  const to = (overrideTo || order.student?.email || "").trim();
  if (!to) {
    return { sent: false, error: "Recipient email is missing" };
  }
  if (!safeHref(settings.meetingLink)) {
    return {
      sent: false,
      error: "Please set a valid meeting link (https://...) first.",
    };
  }

  const from = env("SMTP_FROM");
  const replyTo = env("SMTP_REPLY_TO") || from;
  const { subject, text, html } = buildWorkshopMeetingEmailContent(
    order,
    settings
  );

  try {
    await sendViaSmtp({ from, to, replyTo, subject, text, html });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Failed to send meeting mail",
    };
  }
}
