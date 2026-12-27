import type { Collection } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";

export interface PasswordLaunchSettings {
  /** Safety lock: MUST remain false until admin explicitly enables sending */
  sendingEnabled: boolean;
  subject: string;
  /** Plain text body; supports {{name}}, {{username}}, {{email}}, {{password}}, {{loginUrl}} */
  bodyMessage: string;
  loginUrl: string;
  footerText: string;
  passwordLength: number;
  includeSymbols: boolean;
  updatedAt: string;
}

export interface ParticipantCredential {
  orderId: string;
  passwordEncrypted: string | null;
  passwordLength: number;
  passwordUpdatedAt: string | null;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

type SettingsDoc = PasswordLaunchSettings & { _id: string };
type CredentialDoc = ParticipantCredential & { _id: string };

const SETTINGS_DOC_ID = "password_launch_default";

export const DEFAULT_HACKATHON_LOGIN_URL = "https://soc-arena-web.onrender.com";

export const DEFAULT_PASSWORD_LAUNCH_SETTINGS: PasswordLaunchSettings = {
  // Unlocked for manual admin send (still requires explicit button click + confirmSend=true)
  sendingEnabled: true,
  subject: "Your Portal Login Credentials — SOC Arena",
  bodyMessage:
    "Hi {{name}},\n\nYour access credentials for SOC Arena are ready.\n\nUsername: {{username}}\nEmail: {{email}}\nPassword: {{password}}\nLogin URL: {{loginUrl}}\n\nPlease keep these credentials private.",
  loginUrl: DEFAULT_HACKATHON_LOGIN_URL,
  footerText: "— Curious Rabit Team",
  passwordLength: 12,
  includeSymbols: true,
  updatedAt: new Date().toISOString(),
};

function normalizeSettings(
  raw: Partial<PasswordLaunchSettings> | null | undefined
): PasswordLaunchSettings {
  const d = DEFAULT_PASSWORD_LAUNCH_SETTINGS;
  const rawLen = Number(raw?.passwordLength ?? d.passwordLength);
  const passwordLength = Number.isFinite(rawLen)
    ? Math.min(32, Math.max(8, Math.round(rawLen)))
    : d.passwordLength;
  const cleanBody = String(raw?.bodyMessage ?? d.bodyMessage)
    .replace(/\{\{\s*participantId\s*\}\}/gi, "")
    .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
    .replace(/^[ \t]*Participant ID:[^\n]*\n?/gim, "")
    .trim();

  return {
    // Only paused when explicitly set to false by admin
    sendingEnabled: raw?.sendingEnabled !== false,
    subject: String(raw?.subject ?? d.subject).trim() || d.subject,
    bodyMessage: cleanBody || d.bodyMessage,
    loginUrl: String(raw?.loginUrl ?? "").trim() || d.loginUrl,
    footerText: String(raw?.footerText ?? d.footerText).trim() || d.footerText,
    passwordLength,
    includeSymbols: raw?.includeSymbols !== false,
    updatedAt: String(raw?.updatedAt ?? d.updatedAt),
  };
}

function normalizeCredential(
  doc: Partial<ParticipantCredential> & { orderId: string }
): ParticipantCredential {
  return {
    orderId: doc.orderId,
    passwordEncrypted: doc.passwordEncrypted
      ? String(doc.passwordEncrypted)
      : null,
    passwordLength: Number(doc.passwordLength) || 0,
    passwordUpdatedAt: doc.passwordUpdatedAt
      ? String(doc.passwordUpdatedAt)
      : null,
    sent: doc.sent === true,
    sentAt: doc.sentAt ? String(doc.sentAt) : null,
    lastError: doc.lastError ? String(doc.lastError) : null,
    updatedAt: String(doc.updatedAt ?? new Date().toISOString()),
  };
}

async function settingsCol(): Promise<Collection<SettingsDoc>> {
  const db = await getDb();
  return db.collection<SettingsDoc>("password_launch_settings");
}

async function credentialsCol(): Promise<Collection<CredentialDoc>> {
  const db = await getDb();
  return db.collection<CredentialDoc>("participant_credentials");
}

export async function getPasswordLaunchSettings(): Promise<PasswordLaunchSettings> {
  if (!isMongoConfigured()) {
    return { ...DEFAULT_PASSWORD_LAUNCH_SETTINGS };
  }
  const col = await settingsCol();
  const doc = await col.findOne({ _id: SETTINGS_DOC_ID });
  if (!doc) {
    const created: SettingsDoc = {
      _id: SETTINGS_DOC_ID,
      ...DEFAULT_PASSWORD_LAUNCH_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
    await col.insertOne(created);
    return normalizeSettings(created);
  }
  const { _id: _drop, ...rest } = doc;
  return normalizeSettings(rest);
}

export async function updatePasswordLaunchSettings(
  patch: Partial<PasswordLaunchSettings>
): Promise<PasswordLaunchSettings> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save password launch settings");
  }
  const current = await getPasswordLaunchSettings();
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

export async function listParticipantCredentials(): Promise<
  ParticipantCredential[]
> {
  if (!isMongoConfigured()) return [];
  const col = await credentialsCol();
  const docs = await col.find({}).toArray();
  return docs.map((d) => {
    const { _id: _drop, ...rest } = d;
    return normalizeCredential({ ...rest, orderId: rest.orderId || d._id });
  });
}

export async function getParticipantCredential(
  orderId: string
): Promise<ParticipantCredential | null> {
  if (!isMongoConfigured()) return null;
  const id = orderId.trim();
  if (!id) return null;
  const col = await credentialsCol();
  const doc = await col.findOne({ _id: id });
  if (!doc) return null;
  const { _id: _drop, ...rest } = doc;
  return normalizeCredential({ ...rest, orderId: rest.orderId || id });
}

export async function upsertParticipantCredential(
  orderId: string,
  patch: Partial<Omit<ParticipantCredential, "orderId">>
): Promise<ParticipantCredential> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save participant credential");
  }
  const id = orderId.trim();
  if (!id) throw new Error("orderId is required");
  const current = await getParticipantCredential(id);
  const next = normalizeCredential({
    orderId: id,
    passwordEncrypted:
      patch.passwordEncrypted !== undefined
        ? patch.passwordEncrypted
        : (current?.passwordEncrypted ?? null),
    passwordLength:
      patch.passwordLength !== undefined
        ? patch.passwordLength
        : (current?.passwordLength ?? 0),
    passwordUpdatedAt:
      patch.passwordUpdatedAt !== undefined
        ? patch.passwordUpdatedAt
        : (current?.passwordUpdatedAt ?? null),
    sent: patch.sent !== undefined ? patch.sent : (current?.sent ?? false),
    sentAt:
      patch.sentAt !== undefined ? patch.sentAt : (current?.sentAt ?? null),
    lastError:
      patch.lastError !== undefined
        ? patch.lastError
        : (current?.lastError ?? null),
    updatedAt: new Date().toISOString(),
  });
  const col = await credentialsCol();
  await col.updateOne({ _id: id }, { $set: next }, { upsert: true });
  return next;
}

export async function clearParticipantCredential(
  orderId: string
): Promise<boolean> {
  if (!isMongoConfigured()) return false;
  const id = orderId.trim();
  if (!id) return false;
  const col = await credentialsCol();
  const result = await col.deleteOne({ _id: id });
  return result.deletedCount > 0;
}
