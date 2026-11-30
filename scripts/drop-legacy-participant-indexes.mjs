/**
 * One-shot: drop legacy unique indexes that block pending registrations.
 * Safe — does not delete participant documents.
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
    let val = m[2] || "";
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(m[1] in process.env)) process.env[m[1]] = val;
  }
}

loadEnv();
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const col = client
  .db(process.env.MONGODB_DB || "soc_arena")
  .collection("participants");

const drop = [
  "participantId_1",
  "paymentId_1",
  "razorpayOrderId_1",
  "student.email_1",
  "student.phone_1",
];

for (const name of drop) {
  try {
    await col.dropIndex(name);
    console.log("dropped", name);
  } catch (err) {
    console.log("skip", name, err?.codeName || err?.message || "");
  }
}

// Ensure correct partial uniques exist
await col.createIndex(
  { participantId: 1 },
  {
    unique: true,
    name: "uniq_participant_id",
    partialFilterExpression: { participantId: { $type: "string" } },
  }
);
console.log("ok uniq_participant_id");

const indexes = await col.indexes();
console.log(
  "indexes now:",
  indexes.map((i) => i.name).join(", ")
);

await client.close();
