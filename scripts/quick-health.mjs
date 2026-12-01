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

const byStatus = await col
  .aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }])
  .toArray();
console.log("status", byStatus);

const indexes = await col.indexes();
console.log(
  "indexes",
  indexes.map((i) => ({
    name: i.name,
    unique: !!i.unique,
    partial: !!i.partialFilterExpression,
  }))
);

const paid = await col
  .find({ status: "paid" })
  .project({ "student.phone": 1, "student.phoneLast10": 1, "student.email": 1 })
  .toArray();

const by10 = new Map();
for (const p of paid) {
  const d = String(p.student?.phoneLast10 || p.student?.phone || "").replace(
    /\D/g,
    ""
  );
  const last10 = d.length >= 10 ? d.slice(-10) : "";
  if (!last10) continue;
  by10.set(last10, (by10.get(last10) || 0) + 1);
}
const dups = [...by10.entries()].filter(([, n]) => n > 1);
console.log(
  "duplicatePaidLast10",
  dups.map(([k, n]) => ({ last4: k.slice(-4), n }))
);

const missingLast10 = paid.filter((p) => !p.student?.phoneLast10).length;
console.log({ paid: paid.length, missingLast10 });

await client.close();
