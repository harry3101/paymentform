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

  async function recreate(keys, options) {
    const name =
      options.name ||
      Object.entries(keys)
        .map(([k, v]) => `${k}_${v}`)
        .join("_");
    try {
      await col.createIndex(keys, options);
      console.log("ok:", name);
    } catch (err) {
      const msg = err?.message || String(err);
      if (/same name|already exists|IndexOptionsConflict|equivalent/i.test(msg)) {
        try {
          await col.dropIndex(name);
        } catch {
          try {
            await col.dropIndex(
              Object.entries(keys)
                .map(([k, v]) => `${k}_${v}`)
                .join("_")
            );
          } catch {
            /* ignore */
          }
        }
        await col.createIndex(keys, options);
        console.log("recreated:", name);
      } else {
        console.error("index error:", msg);
      }
    }
  }

  await recreate(
    { participantId: 1 },
    {
      unique: true,
      name: "uniq_participant_id",
      partialFilterExpression: { participantId: { $type: "string" } },
    }
  );
  await recreate({ orderId: 1 }, { unique: true, name: "uniq_order_id" });
  await recreate(
    { razorpayOrderId: 1 },
    {
      unique: true,
      name: "uniq_razorpay_order_id",
      partialFilterExpression: { razorpayOrderId: { $type: "string" } },
    }
  );
  await recreate(
    { paymentId: 1 },
    {
      unique: true,
      name: "uniq_payment_id",
      partialFilterExpression: { paymentId: { $type: "string" } },
    }
  );
  await recreate(
    { "student.email": 1 },
    {
      unique: true,
      partialFilterExpression: { status: "paid" },
      name: "uniq_paid_email",
    }
  );
  await recreate(
    { "student.phone": 1 },
    {
      unique: true,
      partialFilterExpression: { status: "paid" },
      name: "uniq_paid_phone",
    }
  );
  await recreate({ expiresAt: 1, status: 1 }, { name: "expiresAt_status" });
  try {
    await events.createIndex({ at: 1 });
    console.log("ok: webhook_events.at");
  } catch (err) {
    console.error("webhook index:", err?.message || err);
  }

  await client.close();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
