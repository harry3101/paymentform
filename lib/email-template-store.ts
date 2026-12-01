import type { Collection } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";

export interface ParticipantEmailTemplate {
  subject: string;
  /** Main thank-you body (plain text; {{name}}, {{username}} supported — no participant ID) */
  thankYouMessage: string;
  /** Include payment receipt block */
  showPaymentReceipt: boolean;
  receiptTitle: string;
  whatsappUrl: string;
  whatsappLabel: string;
  /** Extra custom link (optional) */
  extraLinkUrl: string;
  extraLinkLabel: string;
  footerText: string;
  /** Optional hero image URL or data: URL */
  imageUrl: string;
  /** Optional attachment path/data URL (Vercel stores as data URL in Mongo) */
  fileUrl: string;
  fileName: string;
  /** Base64 attachment content for serverless mail (no local disk) */
  fileBase64?: string;
  fileMimeType?: string;
  updatedAt: string;
}

type EmailTemplateDoc = ParticipantEmailTemplate & { _id: string };

const DOC_ID = "participant_confirmation";

export const DEFAULT_PARTICIPANT_EMAIL_TEMPLATE: ParticipantEmailTemplate = {
  subject: "Thank you for registering — Curious Rabit",
  thankYouMessage:
    "Hi {{name}},\n\nThank you for registering with Curious Rabit. Your payment was received successfully.\n\nYour username: {{username}}",
  showPaymentReceipt: true,
  receiptTitle: "Payment receipt",
  whatsappUrl: "https://chat.whatsapp.com/BLujm0YLBSZFI6uqpl6hTz",
  whatsappLabel: "Join our WhatsApp community",
  extraLinkUrl: "",
  extraLinkLabel: "",
  footerText: "— Curious Rabit Team",
  imageUrl: "",
  fileUrl: "",
  fileName: "",
  updatedAt: new Date().toISOString(),
};

function normalize(
  raw: Partial<ParticipantEmailTemplate> | null | undefined
): ParticipantEmailTemplate {
  const d = DEFAULT_PARTICIPANT_EMAIL_TEMPLATE;
  return {
    subject: String(raw?.subject ?? d.subject).trim() || d.subject,
    thankYouMessage: (() => {
      let msg =
        String(raw?.thankYouMessage ?? d.thankYouMessage).trim() ||
        d.thankYouMessage;
      // Never expose participant ID in participant-facing templates
      msg = msg
        .replace(/\{\{\s*participantId\s*\}\}/gi, "")
        .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
        .replace(/^[ \t]*Participant ID:[^\n]*\n?/gim, "");
      if (!/\{\{\s*username\s*\}\}/i.test(msg)) {
        msg = `${msg}\n\nYour username: {{username}}`;
      }
      return msg.trim();
    })(),
    showPaymentReceipt: raw?.showPaymentReceipt !== false,
    receiptTitle:
      String(raw?.receiptTitle ?? d.receiptTitle).trim() || d.receiptTitle,
    whatsappUrl: String(raw?.whatsappUrl ?? d.whatsappUrl).trim(),
    whatsappLabel:
      String(raw?.whatsappLabel ?? d.whatsappLabel).trim() || d.whatsappLabel,
    extraLinkUrl: String(raw?.extraLinkUrl ?? "").trim(),
    extraLinkLabel: String(raw?.extraLinkLabel ?? "").trim(),
    footerText: String(raw?.footerText ?? d.footerText).trim() || d.footerText,
    imageUrl: String(raw?.imageUrl ?? "").trim(),
    fileUrl: String(raw?.fileUrl ?? "").trim(),
    fileName: String(raw?.fileName ?? "").trim(),
    fileBase64: String(raw?.fileBase64 ?? "").trim() || undefined,
    fileMimeType: String(raw?.fileMimeType ?? "").trim() || undefined,
    updatedAt: String(raw?.updatedAt ?? d.updatedAt),
  };
}

async function collection(): Promise<Collection<EmailTemplateDoc>> {
  const db = await getDb();
  return db.collection<EmailTemplateDoc>("email_templates");
}

export async function getParticipantEmailTemplate(): Promise<ParticipantEmailTemplate> {
  if (!isMongoConfigured()) {
    return { ...DEFAULT_PARTICIPANT_EMAIL_TEMPLATE };
  }
  const col = await collection();
  const doc = await col.findOne({ _id: DOC_ID });
  if (!doc) {
    const created: EmailTemplateDoc = {
      _id: DOC_ID,
      ...DEFAULT_PARTICIPANT_EMAIL_TEMPLATE,
      updatedAt: new Date().toISOString(),
    };
    await col.insertOne(created);
    return normalize(created);
  }
  const { _id: _drop, ...rest } = doc;
  return normalize(rest);
}

export async function updateParticipantEmailTemplate(
  patch: Partial<ParticipantEmailTemplate>
): Promise<ParticipantEmailTemplate> {
  const current = await getParticipantEmailTemplate();
  const next = normalize({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });

  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save email template");
  }

  const col = await collection();
  await col.updateOne({ _id: DOC_ID }, { $set: next }, { upsert: true });
  return next;
}
