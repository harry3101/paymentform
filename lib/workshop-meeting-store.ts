import type { Collection } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";

export interface WorkshopMeetingSettings {
  subject: string;
  /** Plain text body; supports {{name}}, {{username}}, {{meetingLink}}, {{meetingPassword}}, {{timings}}, {{platform}} */
  bodyMessage: string;
  meetingLink: string;
  meetingPassword: string;
  timings: string;
  platform: string;
  footerText: string;
  updatedAt: string;
}

export interface ParticipantWorkshopMailStatus {
  orderId: string;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

type SettingsDoc = WorkshopMeetingSettings & { _id: string };
type MailStatusDoc = ParticipantWorkshopMailStatus & { _id: string };

const SETTINGS_DOC_ID = "workshop_meeting_default";

export const WORKSHOP_USERNAME_NOTE =
  "Make sure you join with given username during registration";

export const DEFAULT_WORKSHOP_MEETING_SETTINGS: WorkshopMeetingSettings = {
  subject: "Workshop Meeting Invitation — SOC Arena 2026 | Curious Rabit",
  bodyMessage:
    "Hi {{name}},\n\nCurious Rabit is inviting you to a meeting.\n\nUsername: {{username}}\nPlatform: {{platform}}\nTimings: {{timings}}\nMeeting Password: {{meetingPassword}}\n\nJoin the meeting:\n{{meetingLink}}\n\nMake sure you join with given username during registration",
  meetingLink: "",
  meetingPassword: "",
  timings: "1:30 - 3:30 PM",
  platform: "Meet Hour",
  footerText: "— Curious Rabit Team",
  updatedAt: new Date().toISOString(),
};

function normalizeSettings(
  raw: Partial<WorkshopMeetingSettings> | null | undefined
): WorkshopMeetingSettings {
  const d = DEFAULT_WORKSHOP_MEETING_SETTINGS;
  let cleanBody = String(raw?.bodyMessage ?? d.bodyMessage)
    .replace(/\{\{\s*participantId\s*\}\}/gi, "")
    .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
    .replace(/^[ \t]*Participant ID:[^\n]*\n?/gim, "")
    .trim();
  if (!cleanBody) cleanBody = d.bodyMessage;
  if (!/join with given username during registration/i.test(cleanBody)) {
    cleanBody = `${cleanBody}\n\n${WORKSHOP_USERNAME_NOTE}`;
  }

  return {
    subject: String(raw?.subject ?? d.subject).trim() || d.subject,
    bodyMessage: cleanBody,
    meetingLink: String(raw?.meetingLink ?? "").trim(),
    meetingPassword: String(raw?.meetingPassword ?? "").trim(),
    timings: String(raw?.timings ?? d.timings).trim() || d.timings,
    platform: String(raw?.platform ?? d.platform).trim() || d.platform,
    footerText: String(raw?.footerText ?? d.footerText).trim() || d.footerText,
    updatedAt: String(raw?.updatedAt ?? d.updatedAt),
  };
}

function normalizeStatus(
  doc: Partial<ParticipantWorkshopMailStatus> & { orderId: string }
): ParticipantWorkshopMailStatus {
  return {
    orderId: doc.orderId,
    sent: doc.sent === true,
    sentAt: doc.sentAt ? String(doc.sentAt) : null,
    lastError: doc.lastError ? String(doc.lastError) : null,
    updatedAt: String(doc.updatedAt ?? new Date().toISOString()),
  };
}

async function settingsCol(): Promise<Collection<SettingsDoc>> {
  const db = await getDb();
  return db.collection<SettingsDoc>("workshop_meeting_settings");
}

async function statusCol(): Promise<Collection<MailStatusDoc>> {
  const db = await getDb();
  return db.collection<MailStatusDoc>("participant_workshop_emails");
}

export async function getWorkshopMeetingSettings(): Promise<WorkshopMeetingSettings> {
  if (!isMongoConfigured()) {
    return { ...DEFAULT_WORKSHOP_MEETING_SETTINGS };
  }
  const col = await settingsCol();
  const doc = await col.findOne({ _id: SETTINGS_DOC_ID });
  if (!doc) {
    const created: SettingsDoc = {
      _id: SETTINGS_DOC_ID,
      ...DEFAULT_WORKSHOP_MEETING_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
    await col.insertOne(created);
    return normalizeSettings(created);
  }
  const { _id: _drop, ...rest } = doc;
  return normalizeSettings(rest);
}

export async function updateWorkshopMeetingSettings(
  patch: Partial<WorkshopMeetingSettings>
): Promise<WorkshopMeetingSettings> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save workshop meeting settings");
  }
  const current = await getWorkshopMeetingSettings();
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

export async function listWorkshopMailStatuses(): Promise<
  ParticipantWorkshopMailStatus[]
> {
  if (!isMongoConfigured()) return [];
  const col = await statusCol();
  const docs = await col.find({}).toArray();
  return docs.map((d) => {
    const { _id: _drop, ...rest } = d;
    return normalizeStatus({ ...rest, orderId: rest.orderId || d._id });
  });
}

export async function upsertWorkshopMailStatus(
  orderId: string,
  patch: Partial<Omit<ParticipantWorkshopMailStatus, "orderId">>
): Promise<ParticipantWorkshopMailStatus> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required to save workshop mail status");
  }
  const id = orderId.trim();
  if (!id) throw new Error("orderId is required");
  const col = await statusCol();
  const existing = await col.findOne({ _id: id });
  const next = normalizeStatus({
    orderId: id,
    sent: patch.sent !== undefined ? patch.sent : (existing?.sent ?? false),
    sentAt:
      patch.sentAt !== undefined ? patch.sentAt : (existing?.sentAt ?? null),
    lastError:
      patch.lastError !== undefined
        ? patch.lastError
        : (existing?.lastError ?? null),
    updatedAt: new Date().toISOString(),
  });
  await col.updateOne({ _id: id }, { $set: next }, { upsert: true });
  return next;
}
