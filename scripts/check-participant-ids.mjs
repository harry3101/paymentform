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

const paid = await col
  .find({ status: "paid" })
  .project({
    orderId: 1,
    participantId: 1,
    submitted: 1,
    "student.username": 1,
    "student.email": 1,
    paidAt: 1,
  })
  .sort({ paidAt: -1 })
  .limit(15)
  .toArray();

console.log(
  JSON.stringify(
    paid.map((p) => ({
      orderId: p.orderId,
      participantId: p.participantId ?? null,
      hasId: Boolean(p.participantId),
      submitted: !!p.submitted,
      username: p.student?.username || null,
    })),
    null,
    2
  )
);

const tpl = await client
  .db(process.env.MONGODB_DB || "soc_arena")
  .collection("email_templates")
  .findOne({ _id: "participant_confirmation" });
console.log(
  "templateThankYouPreview",
  (tpl?.thankYouMessage || "").slice(0, 300)
);

await client.close();
