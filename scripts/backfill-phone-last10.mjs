/**
 * Backfill student.phoneLast10 for all participants (report + update).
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

function last10(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : null;
}

loadEnv();
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const col = client
  .db(process.env.MONGODB_DB || "soc_arena")
  .collection("participants");

const docs = await col
  .find({})
  .project({ "student.phone": 1, "student.phoneLast10": 1 })
  .toArray();

let updated = 0;
for (const doc of docs) {
  const next = last10(doc.student?.phone);
  if (!next) continue;
  if (doc.student?.phoneLast10 === next) continue;
  await col.updateOne(
    { _id: doc._id },
    { $set: { "student.phoneLast10": next } }
  );
  updated += 1;
}
console.log(JSON.stringify({ scanned: docs.length, updated }, null, 2));
await client.close();
