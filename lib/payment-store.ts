import type { Collection, Filter } from "mongodb";
import { getDb, isMongoConfigured } from "./mongodb";
import { generateParticipantId } from "./participant-id";

export type GatewayPaymentStatus =
  | "created"
  | "pending"
  | "paid"
  | "failed"
  | "expired";

export interface PaymentOrder {
  /** Unique public participant id (8–9 chars) */
  participantId: string;
  orderId: string;
  /** HMAC token issued at create — required for status/submit access */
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
    phone: string;
    college: string;
    courseYear: string;
    notes: string;
  };
  couponCode?: string | null;
  discountPercent?: number;
  originalAmount?: number;
  submitted?: boolean;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

type ParticipantDoc = PaymentOrder & { _id?: unknown };

const COLLECTION = "participants";

let indexesReady = false;

async function participants(): Promise<Collection<ParticipantDoc>> {
  if (!isMongoConfigured()) {
    throw new Error(
      "MONGODB_URI is not set. Add your MongoDB Atlas connection string to .env"
    );
  }
  const db = await getDb();
  const col = db.collection<ParticipantDoc>(COLLECTION);
  if (!indexesReady) {
    await Promise.all([
      col.createIndex({ participantId: 1 }, { unique: true }),
      col.createIndex({ orderId: 1 }, { unique: true }),
      col.createIndex({ razorpayOrderId: 1 }, { sparse: true }),
      col.createIndex({ status: 1, createdAt: -1 }),
      col.createIndex({ "student.email": 1, status: 1 }),
      col.createIndex({ "student.phone": 1, status: 1 }),
      col.createIndex({ "student.username": 1 }),
    ]);
    indexesReady = true;
  }
  return col;
}

function stripId(doc: ParticipantDoc | null): PaymentOrder | null {
  if (!doc) return null;
  const { _id: _ignored, ...rest } = doc;
  return rest;
}

async function allocateParticipantId(
  col: Collection<ParticipantDoc>
): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const id = generateParticipantId();
    const exists = await col.findOne(
      { participantId: id },
      { projection: { _id: 1 } }
    );
    if (!exists) return id;
  }
  // Extremely unlikely; bump to 9 chars
  return generateParticipantId(9);
}

export async function savePaymentOrder(order: PaymentOrder): Promise<void> {
  const col = await participants();
  const { _id: _drop, ...payload } = order as ParticipantDoc;
  await col.updateOne(
    { orderId: order.orderId },
    { $set: payload },
    { upsert: true }
  );
}

export async function createPaymentOrder(
  input: Omit<PaymentOrder, "participantId"> & { participantId?: string }
): Promise<PaymentOrder> {
  const col = await participants();
  const participantId =
    input.participantId?.trim() || (await allocateParticipantId(col));

  const record: PaymentOrder = {
    ...input,
    participantId,
  };

  try {
    await col.insertOne({ ...record });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      // Rare race on participantId — retry once with a fresh id
      record.participantId = await allocateParticipantId(col);
      await col.insertOne({ ...record });
    } else {
      throw err;
    }
  }

  return record;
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

async function updateByFilter(
  filter: Filter<ParticipantDoc>,
  patch: Partial<PaymentOrder>
): Promise<PaymentOrder | null> {
  const col = await participants();
  const result = await col.findOneAndUpdate(
    filter,
    { $set: { ...patch, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return stripId(result);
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

  return updateByFilter(
    { orderId: existing.orderId },
    {
      status: "paid",
      paymentId: options.paymentId,
      signature: options.signature ?? existing.signature,
      paidAt: new Date().toISOString(),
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
  return updateByFilter(filter, { status: "failed" });
}

export async function markPaymentPending(
  orderId: string
): Promise<PaymentOrder | null> {
  const existing = await getPaymentByOrderId(orderId);
  if (!existing) return null;
  if (existing.status === "paid") return existing;
  return updateByFilter({ orderId }, { status: "pending" });
}

export async function markOrderSubmitted(
  orderId: string
): Promise<PaymentOrder | null> {
  return updateByFilter({ orderId }, { submitted: true });
}

export function createLocalOrderId(): string {
  return `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const ACTIVE_STATUSES: GatewayPaymentStatus[] = [
  "created",
  "pending",
  "paid",
];

/**
 * Paid / submitted registration for this email or phone.
 */
export async function findExistingPaidRegistration(options: {
  email?: string;
  phone?: string;
}): Promise<PaymentOrder | null> {
  const col = await participants();
  const or: Filter<ParticipantDoc>[] = [];
  const email = options.email?.trim().toLowerCase();
  const phone = options.phone?.trim();
  if (email) or.push({ "student.email": email, status: "paid" });
  if (phone) or.push({ "student.phone": phone, status: "paid" });
  if (!or.length) return null;

  return stripId(
    await col.findOne(
      { $or: or },
      { sort: { paidAt: -1, createdAt: -1 } }
    )
  );
}

/**
 * Username already used by an active (created/pending/paid) registration.
 */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const normalized = username.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) return false;
  const col = await participants();
  const existing = await col.findOne({
    "student.username": normalized,
    status: { $in: ACTIVE_STATUSES },
  });
  return Boolean(existing);
}

export async function findByUsername(
  username: string
): Promise<PaymentOrder | null> {
  const normalized = username.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) return null;
  const col = await participants();
  return stripId(
    await col.findOne(
      {
        "student.username": normalized,
        status: { $in: ACTIVE_STATUSES },
      },
      { sort: { createdAt: -1 } }
    )
  );
}
