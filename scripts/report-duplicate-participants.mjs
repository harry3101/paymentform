/**
 * SAFE migration helper — REPORT ONLY.
 * Does NOT delete or modify any documents.
 *
 * Usage:
 *   node scripts/report-duplicate-participants.mjs
 *
 * Requires MONGODB_URI (and optional MONGODB_DB) in env / .env
 */
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { MongoClient } from "mongodb";

function loadEnv() {
  const p = resolve(process.cwd(), ".env");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    const key = m[1];
    let val = m[2] || "";
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnv();

const uri = (process.env.MONGODB_URI || "").trim();
const dbName = (process.env.MONGODB_DB || "soc_arena").trim();

if (!uri) {
  console.error("MONGODB_URI is required");
  process.exit(1);
}

function normalizeEmail(e) {
  return String(e || "")
    .trim()
    .toLowerCase();
}

async function main() {
  const client = new MongoClient(uri);
  await client.connect();
  const col = client.db(dbName).collection("participants");

  const paid = await col
    .find({ status: "paid" })
    .project({
      orderId: 1,
      participantId: 1,
      "student.email": 1,
      "student.phone": 1,
      paidAt: 1,
      createdAt: 1,
    })
    .toArray();

  const byEmail = new Map();
  const byPhone = new Map();
  const byPaymentId = new Map();
  const byRzpOrder = new Map();

  const all = await col
    .find({})
    .project({
      orderId: 1,
      participantId: 1,
      paymentId: 1,
      razorpayOrderId: 1,
      status: 1,
      "student.email": 1,
      "student.phone": 1,
    })
    .toArray();

  for (const doc of paid) {
    const email = normalizeEmail(doc.student?.email);
    const phone = String(doc.student?.phone || "").trim();
    if (email) {
      if (!byEmail.has(email)) byEmail.set(email, []);
      byEmail.get(email).push(doc);
    }
    if (phone) {
      if (!byPhone.has(phone)) byPhone.set(phone, []);
      byPhone.get(phone).push(doc);
    }
  }

  for (const doc of all) {
    if (doc.paymentId) {
      if (!byPaymentId.has(doc.paymentId)) byPaymentId.set(doc.paymentId, []);
      byPaymentId.get(doc.paymentId).push(doc);
    }
    if (doc.razorpayOrderId) {
      if (!byRzpOrder.has(doc.razorpayOrderId))
        byRzpOrder.set(doc.razorpayOrderId, []);
      byRzpOrder.get(doc.razorpayOrderId).push(doc);
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    totals: {
      participants: all.length,
      paid: paid.length,
    },
    duplicatePaidEmails: [...byEmail.entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([email, rows]) => ({
        email: email.replace(/(.).+(@.+)/, "$1***$2"),
        count: rows.length,
        orderIds: rows.map((r) => r.orderId),
        participantIds: rows.map((r) => r.participantId),
      })),
    duplicatePaidPhones: [...byPhone.entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([phone, rows]) => ({
        phone: `***${phone.slice(-4)}`,
        count: rows.length,
        orderIds: rows.map((r) => r.orderId),
        participantIds: rows.map((r) => r.participantId),
      })),
    duplicatePaymentIds: [...byPaymentId.entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([id, rows]) => ({
        paymentId: `***${String(id).slice(-4)}`,
        count: rows.length,
        orderIds: rows.map((r) => r.orderId),
      })),
    duplicateRazorpayOrderIds: [...byRzpOrder.entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([id, rows]) => ({
        razorpayOrderId: `***${String(id).slice(-4)}`,
        count: rows.length,
        orderIds: rows.map((r) => r.orderId),
      })),
    nextSteps: [
      "Review duplicates above before creating unique indexes.",
      "Resolve manually (keep one paid row per email/phone).",
      "Then deploy so payment-store ensures indexes on next boot.",
      "This script NEVER deletes data.",
    ],
  };

  console.log(JSON.stringify(report, null, 2));
  await client.close();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
