import { randomBytes } from "crypto";
import type { Collection } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";

export interface CertificationSettings {
  /** Safety lock: MUST remain false until admin explicitly enables sending */
  sendingEnabled: boolean;
  subject: string;
  /** Plain text body; supports {{name}}, {{username}}, {{college}}, {{certificateId}} */
  bodyMessage: string;
  footerText: string;
  /** Shared template image (URL or data URL) */
  templateImageUrl: string;
  /** Shared template attachment (URL or data URL) */
  templateFileUrl: string;
  templateFileName: string;
  templateFileBase64?: string;
  templateFileMimeType?: string;
  updatedAt: string;
}

export interface ParticipantCertificate {
  orderId: string;
  certificateId: string | null;
  fileUrl: string;
  fileName: string;
  fileBase64?: string;
  fileMimeType?: string;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

type SettingsDoc = CertificationSettings & { _id: string };
type CertificateDoc = ParticipantCertificate & { _id: string };

const SETTINGS_DOC_ID = "certification_default";

export const DEFAULT_CERTIFICATION_SETTINGS: CertificationSettings = {
  sendingEnabled: false,
  subject: "Your Certificate — SOC Arena | Curious Rabit",
  bodyMessage:
    "Hi {{name}},\n\nCongratulations on participating in SOC Arena! Your certificate is ready.\n\nUsername: {{username}}\nCollege: {{college}}\nCertificate ID: {{certificateId}}",
  footerText: "— Curious Rabit Team",
  templateImageUrl: "",
  templateFileUrl: "",
  templateFileName: "",
  updatedAt: new Date().toISOString(),
};

function normalizeSettings(
  raw: Partial<CertificationSettings> | null | undefined
): CertificationSettings {
  const d = DEFAULT_CERTIFICATION_SETTINGS;
  let cleanBody = String(raw?.bodyMessage ?? d.bodyMessage)
    .replace(/\{\{\s*participantId\s*\}\}/gi, "")
    .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
    .replace(/^[ \t]*Participant ID:[^\n]*\n?/gim, "")
    .trim();
  if (!cleanBody) cleanBody = d.bodyMessage;
  if (!/\{\{\s*name\s*\}\}/i.test(cleanBody)) {
    cleanBody = `Hi {{name}},\n\n${cleanBody}`;
  }

  return {
    // Default strictly to false unless explicitly set to boolean true
    sendingEnabled: raw?.sendingEnabled === true,
    subject: String(raw?.subject ?? d.subject).trim() || d.subject,
    bodyMessage: cleanBody,
    footerText: String(raw?.footerText ?? d.footerText).trim() || d.footerText,
    templateImageUrl: String(raw?.templateImageUrl ?? "").trim(),
    templateFileUrl: String(raw?.templateFileUrl ?? "").trim(),
    templateFileName: String(raw?.templateFileName ?? "").trim(),
    templateFileBase64: String(raw?.templateFileBase64 ?? "").trim() || undefined,
    templateFileMimeType:
      String(raw?.templateFileMimeType ?? "").trim() || undefined,
    updatedAt: String(raw?.updatedAt ?? d.updatedAt),
  };
}

function normalizeCertificate(
  doc: Partial<ParticipantCertificate> & { orderId: string }
): ParticipantCertificate {
  return {
    orderId: doc.orderId,
    certificateId: doc.certificateId ? String(doc.certificateId).trim() : null,
    fileUrl: String(doc.fileUrl ?? "").trim(),
    fileName: String(doc.fileName ?? "").trim(),
    fileBase64: String(doc.fileBase64 ?? "").trim() || undefined,
    fileMimeType: String(doc.fileMimeType ?? "").trim() || undefined,
    sent: doc.sent === true,
    sentAt: doc.sentAt ? String(doc.sentAt) : null,
    lastError: doc.lastError ? String(doc.lastError) : null,
    updatedAt: String(doc.updatedAt ?? new Date().toISOString()),
  };
}

export function generateCertificateId(): string {
  return `CERT-${randomBytes(4).toString("hex").toUpperCase()}`;
}

async function settingsCol(): Promise<Collection<SettingsDoc>> {
  const db = await getDb();
  return db.collection<SettingsDoc>("certification_settings");
}

async function certificatesCol(): Promise<Collection<CertificateDoc>> {
  const db = await getDb();
  return db.collection<CertificateDoc>("participant_certificates");
}

export async function getCertificationSettings(): Promise<CertificationSettings> {
  if (!isMongoConfigured()) {
    return { ...DEFAULT_CERTIFICATION_SETTINGS };
  }
  const col = await settingsCol();
  const doc = await col.findOne({ _id: SETTINGS_DOC_ID });
  if (!doc) {
    const created: SettingsDoc = {
      _id: SETTINGS_DOC_ID,
      ...DEFAULT_CERTIFICATION_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
    await col.insertOne(created);
    return normalizeSettings(created);
  }
  const { _id: _drop, ...rest } = doc;
  return normalizeSettings(rest);
}

export async function updateCertificationSettings(
  patch: Partial<CertificationSettings>
): Promise<CertificationSettings> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save certification settings");
  }
  const current = await getCertificationSettings();
  const next = normalizeSettings({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  const col = await settingsCol();
  await col.updateOne(
    { _id: SETTINGS_DOC_ID },
    { $set: next },
    { upsert: true }
  );
  return next;
}

export async function listParticipantCertificates(): Promise<
  ParticipantCertificate[]
> {
  if (!isMongoConfigured()) return [];
  const col = await certificatesCol();
  const docs = await col.find({}).toArray();
  return docs.map((d) => {
    const { _id: _drop, ...rest } = d;
    return normalizeCertificate({ ...rest, orderId: rest.orderId || d._id });
  });
}

export async function getParticipantCertificate(
  orderId: string
): Promise<ParticipantCertificate | null> {
  if (!isMongoConfigured()) return null;
  const id = orderId.trim();
  if (!id) return null;
  const col = await certificatesCol();
  const doc = await col.findOne({ _id: id });
  if (!doc) return null;
  const { _id: _drop, ...rest } = doc;
  return normalizeCertificate({ ...rest, orderId: rest.orderId || id });
}

export async function upsertParticipantCertificate(
  orderId: string,
  patch: Partial<Omit<ParticipantCertificate, "orderId">>
): Promise<ParticipantCertificate> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save participant certificate");
  }
  const id = orderId.trim();
  if (!id) throw new Error("orderId is required");
  const current = await getParticipantCertificate(id);
  const next = normalizeCertificate({
    orderId: id,
    certificateId:
      patch.certificateId !== undefined
        ? patch.certificateId
        : (current?.certificateId ?? generateCertificateId()),
    fileUrl: patch.fileUrl !== undefined ? patch.fileUrl : (current?.fileUrl ?? ""),
    fileName:
      patch.fileName !== undefined ? patch.fileName : (current?.fileName ?? ""),
    fileBase64:
      patch.fileBase64 !== undefined
        ? patch.fileBase64
        : current?.fileBase64,
    fileMimeType:
      patch.fileMimeType !== undefined
        ? patch.fileMimeType
        : current?.fileMimeType,
    sent: patch.sent !== undefined ? patch.sent : (current?.sent ?? false),
    sentAt:
      patch.sentAt !== undefined ? patch.sentAt : (current?.sentAt ?? null),
    lastError:
      patch.lastError !== undefined
        ? patch.lastError
        : (current?.lastError ?? null),
    updatedAt: new Date().toISOString(),
  });
  const col = await certificatesCol();
  await col.updateOne({ _id: id }, { $set: next }, { upsert: true });
  return next;
}

export async function deleteParticipantCertificateFile(
  orderId: string
): Promise<ParticipantCertificate | null> {
  const existing = await getParticipantCertificate(orderId);
  if (!existing) return null;
  return upsertParticipantCertificate(orderId, {
    fileUrl: "",
    fileName: "",
    fileBase64: "",
    fileMimeType: "",
  });
}
