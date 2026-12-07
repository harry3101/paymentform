import { randomBytes } from "crypto";
import type { Collection, Filter, ObjectId, OptionalId } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";
import { generateParticipantId } from "./participant-id";
import { createOrderAccessToken } from "./order-access";

export type GatewayPaymentStatus =
  | "pending_payment"
  | "created" // legacy alias treated as pending
  | "pending"
  | "paid"
  | "failed"
  | "expired";

export interface PaymentOrder {
  /** Assigned only after successful payment verification */
  participantId: string | null;
  orderId: string;
  /** Pending-scope token (HMAC). Paid routes require status=paid. */
  accessToken: string;
  razorpayOrderId: string | null;
  amount: number;
  currency: string;
  status: GatewayPaymentStatus;
  paymentId: string | null;
  signature: string | null;
  student: {
    fullName: string;
    username?: string;
    email: string;
    /** Display / E.164 storage */
    phone: string;
    /** Last 10 digits for duplicate matching (no country code) */
    phoneLast10?: string;
    college: string;
    courseYear: string;
    notes: string;
  };
  couponCode?: string | null;
  discountPercent?: number;
  originalAmount?: number;
  submitted?: boolean;
  /** Set after confirmation email successfully reaches SMTP */
  confirmationEmailSent?: boolean;
  confirmationEmailSentAt?: string | null;
  confirmationEmailClaimedAt?: string | null;
  confirmationEmailError?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

type ParticipantDoc = PaymentOrder & { _id?: ObjectId };

const COLLECTION = "participants";
const PENDING_TTL_MS = 30 * 60 * 1000;

/** Feature flag documented in validation.ts */
export { ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL } from "./security/validation";

let indexesReady = false;
let indexesPromise: Promise<void> | null = null;

async function safeCreateIndex(
  col: Collection<ParticipantDoc>,
  keys: Record<string, 1 | -1>,
  options: {
    unique?: boolean;
    sparse?: boolean;
    name?: string;
    partialFilterExpression?: Record<string, unknown>;
  } = {}
): Promise<void> {
  try {
    await col.createIndex(keys, options);
  } catch (err) {
    const code = (err as { code?: number })?.code;
    const msg = err instanceof Error ? err.message : String(err);
    // 85 IndexOptionsConflict, 86 IndexKeySpecsConflict — legacy index differs
    if (
      code === 85 ||
      code === 86 ||
      /same name|already exists|equivalent index|IndexOptionsConflict/i.test(msg)
    ) {
      const name =
        options.name ||
        Object.entries(keys)
          .map(([k, v]) => `${k}_${v}`)
          .join("_");
      try {
        await col.dropIndex(name);
      } catch {
        /* may already be gone or different name */
        try {
          // Legacy auto-name without options suffix
          await col.dropIndex(
            Object.entries(keys)
              .map(([k, v]) => `${k}_${v}`)
              .join("_")
          );
        } catch {
          /* ignore */
        }
      }
      try {
        await col.createIndex(keys, options);
      } catch {
        // Keep serving traffic; unique constraints may lag until indexes settle
      }
      return;
    }
    throw err;
  }
}

/** Legacy unique indexes without partial/sparse treat null as a value and block every new pending row. */
async function dropLegacyBlockingIndexes(
  col: Collection<ParticipantDoc>
): Promise<void> {
  const legacyNames = [
    "participantId_1",
    "paymentId_1",
    "razorpayOrderId_1",
    // old compound uniques that are not partial-paid
    "student.email_1",
    "student.phone_1",
  ];
  for (const name of legacyNames) {
    try {
      await col.dropIndex(name);
    } catch {
      /* absent is fine */
    }
  }
}

async function ensureParticipantIndexes(
  col: Collection<ParticipantDoc>
): Promise<void> {
  await dropLegacyBlockingIndexes(col);

  // partialFilterExpression avoids unique conflicts on null pending fields
  await safeCreateIndex(
    col,
    { participantId: 1 },
    {
      unique: true,
      name: "uniq_participant_id",
      partialFilterExpression: { participantId: { $type: "string" } },
    }
  );
  await safeCreateIndex(col, { orderId: 1 }, { unique: true, name: "uniq_order_id" });
  await safeCreateIndex(
    col,
    { razorpayOrderId: 1 },
    {
      unique: true,
      name: "uniq_razorpay_order_id",
      partialFilterExpression: { razorpayOrderId: { $type: "string" } },
    }
  );
  await safeCreateIndex(
    col,
    { paymentId: 1 },
    {
      unique: true,
      name: "uniq_payment_id",
      partialFilterExpression: { paymentId: { $type: "string" } },
    }
  );
  await safeCreateIndex(col, { status: 1, createdAt: -1 }, {
    name: "status_createdAt",
  });
  await safeCreateIndex(col, { expiresAt: 1, status: 1 }, {
    name: "expiresAt_status",
  });
  await safeCreateIndex(
    col,
    { "student.email": 1 },
    {
      unique: true,
      partialFilterExpression: { status: "paid" },
      name: "uniq_paid_email",
    }
  );
  // Unique on last-10 digits for paid only (country code ignored)
  await safeCreateIndex(
    col,
    { "student.phoneLast10": 1 },
    {
      unique: true,
      partialFilterExpression: {
        status: "paid",
        "student.phoneLast10": { $type: "string" },
      },
      name: "uniq_paid_phone_last10",
    }
  );
  try {
    await col.dropIndex("uniq_paid_phone");
  } catch {
    /* old index may not exist */
  }

  // Best-effort backfill for legacy paid rows
  try {
    const legacy = await col
      .find({
        status: "paid",
        $or: [
          { "student.phoneLast10": { $exists: false } },
          { "student.phoneLast10": null },
          { "student.phoneLast10": "" },
        ],
      })
      .project({ _id: 1, "student.phone": 1 })
      .limit(2000)
      .toArray();
    for (const doc of legacy) {
      const digits = String(doc.student?.phone || "").replace(/\D/g, "");
      if (digits.length < 10) continue;
      await col.updateOne(
        { _id: doc._id },
        { $set: { "student.phoneLast10": digits.slice(-10) } }
      );
    }
  } catch {
    /* non-fatal */
  }

  // Heal paid rows that somehow never received a participantId
  try {
    const missingId = await col
      .find({
        status: "paid",
        $or: [
          { participantId: null },
          { participantId: { $exists: false } },
          { participantId: "" },
        ],
      })
      .project({ _id: 1 })
      .limit(500)
      .toArray();
    for (const doc of missingId) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const id = generateParticipantId();
        try {
          const r = await col.updateOne(
            {
              _id: doc._id,
              status: "paid",
              $or: [
                { participantId: null },
                { participantId: { $exists: false } },
                { participantId: "" },
              ],
            },
            {
              $set: {
                participantId: id,
                updatedAt: new Date().toISOString(),
              },
            }
          );
          if (r.matchedCount === 0 || r.modifiedCount === 1) break;
        } catch (err) {
          const code = (err as { code?: number })?.code;
          if (code === 11000) continue;
          break;
        }
      }
    }
  } catch {
    /* non-fatal */
  }
  await safeCreateIndex(col, { "student.username": 1 }, {
    name: "student_username",
  });
}

async function participants(): Promise<Collection<ParticipantDoc>> {
  if (!isMongoConfigured()) {
    throw new Error(
      "MONGODB_URI is not set. Add your MongoDB Atlas connection string to .env"
    );
  }
  const db = await getDb();
  const col = db.collection<ParticipantDoc>(COLLECTION);
  if (!indexesReady) {
    if (!indexesPromise) {
      indexesPromise = ensureParticipantIndexes(col)
        .catch(() => {
          /* never block requests forever on index setup */
        })
        .finally(() => {
          indexesReady = true;
        });
    }
    await indexesPromise;
  }
  return col;
}

function stripId(doc: ParticipantDoc | null | { value?: ParticipantDoc | null }): PaymentOrder | null {
  if (!doc) return null;
  // Older driver shapes returned { value: doc }
  const raw =
    typeof doc === "object" && "value" in doc && !("orderId" in doc)
      ? (doc.value as ParticipantDoc | null)
      : (doc as ParticipantDoc);
  if (!raw) return null;
  const { _id: _ignored, ...rest } = raw;
  return rest as PaymentOrder;
}

export function isPendingStatus(status: GatewayPaymentStatus): boolean {
  return status === "pending_payment" || status === "created" || status === "pending";
}

export function isExpired(order: PaymentOrder): boolean {
  if (order.status === "expired") return true;
  if (order.status === "paid") return false;
  if (order.expiresAt && new Date(order.expiresAt).getTime() < Date.now()) {
    return true;
  }
  return false;
}

export async function ensureUniqueParticipantId(): Promise<string> {
  const col = await participants();
  for (let i = 0; i < 12; i++) {
    const id = generateParticipantId();
    const exists = await col.findOne(
      { participantId: id },
      { projection: { _id: 1 } }
    );
    if (!exists) return id;
  }
  return generateParticipantId(9);
}

export async function createPendingRegistration(
  input: Omit<
    PaymentOrder,
    | "participantId"
    | "status"
    | "paymentId"
    | "signature"
    | "paidAt"
    | "submitted"
    | "expiresAt"
    | "createdAt"
    | "updatedAt"
  > & { accessToken?: string }
): Promise<PaymentOrder> {
  const col = await participants();
  const now = new Date();
  const accessToken =
    input.accessToken || createOrderAccessToken(input.orderId);
  const record: PaymentOrder = {
    ...input,
    accessToken,
    participantId: null,
    status: "pending_payment",
    paymentId: null,
    signature: null,
    submitted: false,
    expiresAt: new Date(now.getTime() + PENDING_TTL_MS).toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    paidAt: null,
  };
  // Omit null unique fields so legacy unique indexes cannot collide on null
  const { participantId: _p, paymentId: _pay, signature: _s, ...insertDoc } =
    record;
  await col.insertOne(insertDoc as OptionalId<ParticipantDoc>);
  return record;
}

/** Refresh Razorpay order on an existing pending row (same email reuse). */
export async function refreshPendingRegistration(
  orderId: string,
  patch: {
    razorpayOrderId: string;
    amount: number;
    currency: string;
    accessToken: string;
    student: PaymentOrder["student"];
    couponCode?: string | null;
    discountPercent?: number;
    originalAmount?: number;
  }
): Promise<PaymentOrder | null> {
  const col = await participants();
  const now = new Date();
  const result = await col.findOneAndUpdate(
    {
      orderId,
      status: { $in: ["pending_payment", "created", "pending"] },
    },
    {
      $set: {
        ...patch,
        status: "pending_payment",
        submitted: false,
        expiresAt: new Date(now.getTime() + PENDING_TTL_MS).toISOString(),
        updatedAt: now.toISOString(),
        paidAt: null,
      },
      $unset: {
        participantId: "",
        paymentId: "",
        signature: "",
      },
    },
    { returnDocument: "after" }
  );
  return stripId(result);
}

export async function getPaymentByOrderId(
  orderId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  return stripId(await col.findOne({ orderId }));
}

export async function getPaymentByRazorpayOrderId(
  razorpayOrderId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  return stripId(await col.findOne({ razorpayOrderId }));
}

export async function getPaymentByPaymentId(
  paymentId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  return stripId(await col.findOne({ paymentId }));
}

export async function getPaymentByParticipantId(
  participantId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  return stripId(await col.findOne({ participantId }));
}

export async function listPaymentOrders(options?: {
  status?: GatewayPaymentStatus;
}): Promise<PaymentOrder[]> {
  const col = await participants();
  const filter: Filter<ParticipantDoc> = {};
  if (options?.status) filter.status = options.status;

  const docs = await col
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(2000)
    .toArray();

  return docs.map((d) => stripId(d)!);
}

export async function updateRegistrationPaid(options: {
  orderId: string;
  paymentId: string;
  signature: string | null;
  participantId: string;
  amountInr: number;
}): Promise<PaymentOrder | null> {
  const col = await participants();
  const now = new Date().toISOString();
  const result = await col.findOneAndUpdate(
    {
      orderId: options.orderId,
      status: {
        $in: ["pending_payment", "created", "pending", "failed", "expired"],
      },
    },
    {
      $set: {
        status: "paid",
        paymentId: options.paymentId,
        signature: options.signature,
        participantId: options.participantId,
        amount: options.amountInr,
        paidAt: now,
        updatedAt: now,
        expiresAt: null,
      },
    },
    { returnDocument: "after" }
  );
  return stripId(result);
}

const MISSING_PARTICIPANT_ID_FILTER = {
  $or: [
    { participantId: null },
    { participantId: { $exists: false } },
    { participantId: "" },
  ],
};

/**
 * Paid rows must always have a participantId. Backfills atomically if missing.
 */
export async function ensurePaidParticipantId(
  orderId: string
): Promise<PaymentOrder | null> {
  const existing = await getPaymentByOrderId(orderId);
  if (!existing) return null;
  if (existing.status !== "paid") return existing;
  if (existing.participantId) return existing;

  const col = await participants();
  for (let i = 0; i < 10; i++) {
    const participantId = await ensureUniqueParticipantId();
    try {
      const result = await col.findOneAndUpdate(
        {
          orderId,
          status: "paid",
          ...MISSING_PARTICIPANT_ID_FILTER,
        },
        {
          $set: {
            participantId,
            updatedAt: new Date().toISOString(),
          },
        },
        { returnDocument: "after" }
      );
      const updated = stripId(result);
      if (updated?.participantId) return updated;
      return getPaymentByOrderId(orderId);
    } catch (err) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) continue;
      throw err;
    }
  }
  return getPaymentByOrderId(orderId);
}

const EMAIL_CLAIM_STALE_MS = 90_000;

/**
 * Claim the right to send confirmation mail (idempotent across verify/submit/webhook).
 * Returns null if another worker already sent or holds a fresh claim.
 */
export async function claimConfirmationEmailSend(
  orderId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - EMAIL_CLAIM_STALE_MS).toISOString();
  const result = await col.findOneAndUpdate(
    {
      orderId,
      status: "paid",
      confirmationEmailSent: { $ne: true },
      $or: [
        { confirmationEmailClaimedAt: { $exists: false } },
        { confirmationEmailClaimedAt: null },
        { confirmationEmailClaimedAt: { $lt: staleBefore } },
      ],
    },
    {
      $set: {
        confirmationEmailClaimedAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    },
    { returnDocument: "after" }
  );
  return stripId(result);
}

export async function markConfirmationEmailResult(
  orderId: string,
  result: { sent: boolean; error?: string }
): Promise<void> {
  const col = await participants();
  const now = new Date().toISOString();
  if (result.sent) {
    await col.updateOne(
      { orderId },
      {
        $set: {
          confirmationEmailSent: true,
          confirmationEmailSentAt: now,
          updatedAt: now,
        },
        $unset: {
          confirmationEmailError: "",
          confirmationEmailClaimedAt: "",
        },
      }
    );
    return;
  }
  await col.updateOne(
    { orderId },
    {
      $set: {
        confirmationEmailSent: false,
        confirmationEmailError: result.error || "send failed",
        updatedAt: now,
      },
      $unset: { confirmationEmailClaimedAt: "" },
    }
  );
}

/** Clear send flags so admin (or retry) can send confirmation again. */
export async function clearConfirmationEmailFlags(
  orderId: string
): Promise<void> {
  const col = await participants();
  await col.updateOne(
    { orderId },
    {
      $set: { updatedAt: new Date().toISOString() },
      $unset: {
        confirmationEmailSent: "",
        confirmationEmailSentAt: "",
        confirmationEmailClaimedAt: "",
        confirmationEmailError: "",
      },
    }
  );
}

export async function markPaymentFailed(options: {
  orderId?: string;
  razorpayOrderId?: string;
}): Promise<PaymentOrder | null> {
  const filter: Filter<ParticipantDoc> = options.orderId
    ? { orderId: options.orderId }
    : options.razorpayOrderId
      ? { razorpayOrderId: options.razorpayOrderId }
      : {};
  if (!Object.keys(filter).length) return null;
  const col = await participants();
  const result = await col.findOneAndUpdate(
    filter,
    { $set: { status: "failed", updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return stripId(result);
}

export async function markOrderSubmitted(
  orderId: string
): Promise<PaymentOrder | null> {
  const col = await participants();
  const result = await col.findOneAndUpdate(
    { orderId, status: "paid" },
    { $set: { submitted: true, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return stripId(result);
}

export function createLocalOrderId(): string {
  return `ord_${randomBytes(12).toString("hex")}`;
}

function last10FromPhone(phone: string | undefined | null): string | null {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

export async function findExistingPaidRegistration(options: {
  email?: string;
  phone?: string;
}): Promise<PaymentOrder | null> {
  const col = await participants();
  const email = options.email?.trim().toLowerCase();
  const last10 = last10FromPhone(options.phone);

  if (email) {
    const byEmail = await col.findOne(
      { status: "paid", "student.email": email },
      { sort: { paidAt: -1, createdAt: -1 } }
    );
    if (byEmail) return stripId(byEmail);
  }

  if (last10) {
    const byLast10 = await col.findOne(
      { status: "paid", "student.phoneLast10": last10 },
      { sort: { paidAt: -1, createdAt: -1 } }
    );
    if (byLast10) return stripId(byLast10);

    // Legacy rows without phoneLast10: match any paid phone ending in same 10 digits
    const legacy = await col
      .find({ status: "paid" })
      .sort({ paidAt: -1, createdAt: -1 })
      .limit(2000)
      .toArray();
    const hit = legacy.find(
      (d) => last10FromPhone(d.student?.phone) === last10
    );
    if (hit) return stripId(hit);
  }
  return null;
}

export async function findPendingByEmailOrPhone(options: {
  email: string;
  phone: string;
}): Promise<PaymentOrder | null> {
  const col = await participants();
  const now = new Date().toISOString();
  const last10 = last10FromPhone(options.phone);

  const orPhone: Filter<ParticipantDoc>[] = [];
  if (options.phone) orPhone.push({ "student.phone": options.phone });
  if (last10) orPhone.push({ "student.phoneLast10": last10 });

  const doc = await col.findOne(
    {
      status: { $in: ["pending_payment", "created", "pending"] },
      $and: [
        {
          $or: [
            { expiresAt: null },
            { expiresAt: { $exists: false } },
            { expiresAt: { $gt: now } },
          ],
        },
        {
          $or: [
            { "student.email": options.email },
            ...(orPhone.length ? orPhone : []),
          ],
        },
      ],
    },
    { sort: { createdAt: -1 } }
  );
  const order = stripId(doc);
  if (order && isExpired(order)) return null;
  if (order) return order;

  // Legacy pending without phoneLast10
  if (!last10) return null;
  const pending = await col
    .find({
      status: { $in: ["pending_payment", "created", "pending"] },
      $or: [
        { expiresAt: null },
        { expiresAt: { $exists: false } },
        { expiresAt: { $gt: now } },
      ],
    })
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();
  const hit = pending.find(
    (d) =>
      last10FromPhone(d.student?.phone) === last10 ||
      d.student?.email === options.email
  );
  if (hit && !isExpired(stripId(hit)!)) return stripId(hit);
  return null;
}

export async function isUsernameTaken(
  username: string,
  excludeOrderId?: string
): Promise<boolean> {
  const normalized = username.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) return false;
  const col = await participants();
  const filter: Filter<ParticipantDoc> = {
    "student.username": normalized,
    status: { $in: ["pending_payment", "created", "pending", "paid"] },
  };
  if (excludeOrderId) {
    filter.orderId = { $ne: excludeOrderId };
  }
  const existing = await col.findOne(filter);
  return Boolean(existing);
}

/** Permanently delete a participant / payment row by orderId. */
export async function deleteParticipantByOrderId(
  orderId: string
): Promise<boolean> {
  const id = orderId.trim();
  if (!id) return false;
  const col = await participants();
  const result = await col.deleteOne({ orderId: id });
  return result.deletedCount === 1;
}

/** Mark expired pending rows (backup if TTL index not active yet). */
export async function cleanupExpiredPending(limit = 200): Promise<number> {
  const col = await participants();
  const now = new Date().toISOString();
  const result = await col.updateMany(
    {
      status: { $in: ["pending_payment", "created", "pending"] },
      expiresAt: { $lte: now },
    },
    { $set: { status: "expired", updatedAt: now } }
  );
  void limit;
  return result.modifiedCount;
}

// Back-compat aliases used by older routes
export async function savePaymentOrder(order: PaymentOrder): Promise<void> {
  const col = await participants();
  const { _id: _drop, ...payload } = order as ParticipantDoc;
  await col.updateOne({ orderId: order.orderId }, { $set: payload }, { upsert: true });
}

export async function createPaymentOrder(
  input: Omit<PaymentOrder, "participantId"> & { participantId?: string | null }
): Promise<PaymentOrder> {
  return createPendingRegistration({
    orderId: input.orderId,
    accessToken: input.accessToken,
    razorpayOrderId: input.razorpayOrderId,
    amount: input.amount,
    currency: input.currency,
    student: input.student,
    couponCode: input.couponCode,
    discountPercent: input.discountPercent,
    originalAmount: input.originalAmount,
  });
}

export async function markPaymentPaid(options: {
  orderId?: string;
  razorpayOrderId?: string;
  paymentId: string;
  signature?: string | null;
}): Promise<PaymentOrder | null> {
  const existing = options.orderId
    ? await getPaymentByOrderId(options.orderId)
    : options.razorpayOrderId
      ? await getPaymentByRazorpayOrderId(options.razorpayOrderId)
      : null;
  if (!existing) return null;
  const participantId =
    existing.participantId || (await ensureUniqueParticipantId());
  return updateRegistrationPaid({
    orderId: existing.orderId,
    paymentId: options.paymentId,
    signature: options.signature ?? null,
    participantId,
    amountInr: existing.amount,
  });
}
