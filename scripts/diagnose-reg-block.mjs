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
const uri = (process.env.MONGODB_URI || "").trim();
const dbName = (process.env.MONGODB_DB || "soc_arena").trim();

const client = new MongoClient(uri);
await client.connect();
const col = client.db(dbName).collection("participants");

const byStatus = await col
  .aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }])
  .toArray();
console.log("byStatus", byStatus);

const indexes = await col.indexes();
console.log(
  "indexes",
  indexes.map((i) => ({
    name: i.name,
    key: i.key,
    unique: !!i.unique,
    sparse: !!i.sparse,
    partial: i.partialFilterExpression || null,
  }))
);

const nullPay = await col.countDocuments({
  $or: [{ paymentId: null }, { paymentId: { $exists: false } }],
});
const nullPart = await col.countDocuments({
  $or: [{ participantId: null }, { participantId: { $exists: false } }],
});
console.log({ nullPaymentIdDocs: nullPay, nullParticipantIdDocs: nullPart });

const paidPhones = await col
  .aggregate([
    { $match: { status: "paid" } },
    { $group: { _id: "$student.phone", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: 10 },
  ])
  .toArray();
console.log(
  "topPaidPhones",
  paidPhones.map((p) => ({ phone: p._id ? `***${String(p._id).slice(-4)}` : null, n: p.n }))
);

await client.close();
