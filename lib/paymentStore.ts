/**
 * Lightweight in-memory payment status cache.
 * Updated by Mohur webhooks and status polls.
 * Survives within one Node process (fine for a single Render instance).
 */

export type CachedPayment = {
  paymentId: string;
  reference: string;
  status: string;
  utr: string | null;
  livemode: boolean;
  updatedAt: string;
  student?: {
    fullName: string;
    email: string;
    phone: string;
    college: string;
    courseYear: string;
    notes: string;
  };
};

const g = globalThis as typeof globalThis & {
  __paymentCache?: Map<string, CachedPayment>;
  __webhookEvents?: Set<string>;
};

function cache(): Map<string, CachedPayment> {
  if (!g.__paymentCache) g.__paymentCache = new Map();
  return g.__paymentCache;
}

function events(): Set<string> {
  if (!g.__webhookEvents) g.__webhookEvents = new Set();
  return g.__webhookEvents;
}

export function upsertPayment(record: CachedPayment): void {
  cache().set(record.paymentId, record);
  cache().set(record.reference, record);
}

export function getPayment(
  idOrReference: string
): CachedPayment | undefined {
  return cache().get(idOrReference);
}

/** Returns false if this webhook event was already processed */
export function markWebhookEvent(eventId: string): boolean {
  const set = events();
  if (set.has(eventId)) return false;
  set.add(eventId);
  // Cap memory
  if (set.size > 2000) {
    const first = set.values().next().value;
    if (first) set.delete(first);
  }
  return true;
}
