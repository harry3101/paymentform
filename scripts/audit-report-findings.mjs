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

const paid = await col.find({ status: "paid" }).toArray();
const emailMap = new Map();
const phoneMap = new Map();
for (const p of paid) {
  const e = String(p.student?.email || "")
    .trim()
    .toLowerCase();
  const d = String(p.student?.phoneLast10 || p.student?.phone || "").replace(
    /\D/g,
    ""
  );
  const last10 = d.length >= 10 ? d.slice(-10) : "";
  if (e) emailMap.set(e, (emailMap.get(e) || 0) + 1);
  if (last10) phoneMap.set(last10, (phoneMap.get(last10) || 0) + 1);
}

const dupEmails = [...emailMap.entries()].filter(([, n]) => n > 1);
const dupPhones = [...phoneMap.entries()].filter(([, n]) => n > 1);

console.log(
  JSON.stringify(
    {
      paidCount: paid.length,
      duplicatePaidEmails: dupEmails.map(([email, n]) => ({
        email: email.replace(/(.).+(@.+)/, "$1***$2"),
        n,
      })),
      duplicatePaidPhonesLast10: dupPhones.map(([p, n]) => ({
        last4: p.slice(-4),
        n,
      })),
      indexNames: (await col.indexes()).map((i) => i.name),
      hasUniqPaidEmail: (await col.indexes()).some(
        (i) => i.name === "uniq_paid_email"
      ),
      hasUniqPaidPhoneLast10: (await col.indexes()).some(
        (i) => i.name === "uniq_paid_phone_last10"
      ),
      hasUniqPaymentId: (await col.indexes()).some(
        (i) => i.name === "uniq_payment_id"
      ),
    },
    null,
    2
  )
);

await client.close();
