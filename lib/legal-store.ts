import type { Collection } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";

export type LegalDocKey = "privacy" | "cookies";

export interface LegalDoc {
  title: string;
  /** Plain text / markdown-ish paragraphs separated by blank lines */
  body: string;
  updatedAt: string;
}

export interface LegalStore {
  privacy: LegalDoc;
  cookies: LegalDoc;
}

type LegalDocRecord = LegalDoc & { _id: LegalDocKey };

const DEFAULTS: LegalStore = {
  privacy: {
    title: "Privacy Policy",
    body: `Curious Rabit presents SOC Arena ("we", "us") respects your privacy.

Information we collect
We collect student registration details you submit (name, email, phone, college, course/year, notes) and payment confirmation metadata from Razorpay (order id, payment id, amount, status). We do not store full card or UPI secrets on our servers.

How we use information
We use your data to process registration, confirm payment, communicate about the event, and improve the platform. Payment processing is handled by Razorpay under their privacy terms.

Sharing
We do not sell your personal data. We may share data with payment processors, hosting providers, and when required by law.

Retention
Registration and payment records are retained as needed for event operations and accounting, then deleted or anonymized when no longer required.

Your choices
You may contact us via Curious Rabit to request access, correction, or deletion of your registration data, subject to legal and operational limits.

Contact
For privacy questions, visit https://www.curiousrabit.online/ or reach the organizers listed on the event site.

This policy may be updated from the admin panel. The "updated" date on this page reflects the latest change.`,
    updatedAt: new Date().toISOString(),
  },
  cookies: {
    title: "Cookies Policy",
    body: `This site uses cookies and similar storage to run securely and improve your experience.

Essential cookies / storage
We use essential browser storage for payment session continuity (so your order access token can complete verification) and to remember cookie consent. These are required for core registration and payment flows.

Analytics / preferences
If enabled later, optional analytics cookies help us understand traffic. You can accept or decline non-essential cookies via the cookie banner.

Third parties
Razorpay Checkout may set cookies when you open payment. Their use is governed by Razorpay's policies.

Managing cookies
You can clear site data in your browser settings. Declining non-essential cookies will not block registration, but may limit optional features.

Updates
This cookies policy can be edited from the admin panel. Check the updated date on this page for the latest revision.`,
    updatedAt: new Date().toISOString(),
  },
};

async function collection(): Promise<Collection<LegalDocRecord>> {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is required (Vercel has no persistent local disk)");
  }
  const db = await getDb();
  return db.collection<LegalDocRecord>("legal_docs");
}

async function ensureDefaults(): Promise<void> {
  const col = await collection();
  for (const key of ["privacy", "cookies"] as LegalDocKey[]) {
    const existing = await col.findOne({ _id: key });
    if (!existing) {
      await col.insertOne({ _id: key, ...DEFAULTS[key] });
    }
  }
}

export async function getLegalDocs(): Promise<LegalStore> {
  await ensureDefaults();
  const col = await collection();
  const privacy = await col.findOne({ _id: "privacy" });
  const cookies = await col.findOne({ _id: "cookies" });
  return {
    privacy: {
      title: privacy?.title || DEFAULTS.privacy.title,
      body: privacy?.body || DEFAULTS.privacy.body,
      updatedAt: privacy?.updatedAt || DEFAULTS.privacy.updatedAt,
    },
    cookies: {
      title: cookies?.title || DEFAULTS.cookies.title,
      body: cookies?.body || DEFAULTS.cookies.body,
      updatedAt: cookies?.updatedAt || DEFAULTS.cookies.updatedAt,
    },
  };
}

export async function getLegalDoc(key: LegalDocKey): Promise<LegalDoc> {
  const all = await getLegalDocs();
  return all[key];
}

export async function updateLegalDoc(
  key: LegalDocKey,
  patch: { title?: string; body?: string }
): Promise<LegalDoc> {
  const all = await getLegalDocs();
  const next: LegalDoc = {
    ...all[key],
    title:
      patch.title !== undefined
        ? String(patch.title).trim() || all[key].title
        : all[key].title,
    body: patch.body !== undefined ? String(patch.body) : all[key].body,
    updatedAt: new Date().toISOString(),
  };
  const col = await collection();
  await col.updateOne({ _id: key }, { $set: next }, { upsert: true });
  return next;
}
