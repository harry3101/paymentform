/**
 * Creates unique / partial indexes for payment security constraints.
 * Run AFTER scripts/report-duplicate-participants.mjs shows zero blockers.
 *
 * Usage:
 *   node scripts/ensure-payment-indexes.mjs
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

async function main() {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);
  const col = db.collection("participants");
  const events = db.collection("webhook_events");

  const ops = [
    col.createIndex({ participantId: 1 }, { unique: true, sparse: true }),
    col.createIndex({ orderId: 1 }, { unique: true }),
    col.createIndex({ razorpayOrderId: 1 }, { unique: true, sparse: true }),
    col.createIndex({ paymentId: 1 }, { unique: true, sparse: true }),
    col.createIndex(
      { "student.email": 1 },
      {
        unique: true,
        partialFilterExpression: { status: "paid" },
        name: "uniq_paid_email",
      }
    ),
    col.createIndex(
      { "student.phone": 1 },
      {
        unique: true,
        partialFilterExpression: { status: "paid" },
        name: "uniq_paid_phone",
      }
    ),
    col.createIndex({ expiresAt: 1, status: 1 }),
    events.createIndex({ at: 1 }),
  ];

  const results = await Promise.allSettled(ops);
  for (const r of results) {
    if (r.status === "fulfilled") {
      console.log("ok:", r.value);
    } else {
      console.error("index error:", r.reason?.message || r.reason);
    }
  }

  await client.close();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
