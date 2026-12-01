/**
 * Ensure the live participant email template includes {{participantId}}.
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
  .collection("email_templates");

const nextThankYou = `Hi {{name}},

Thank you for registering with Curious Rabit. Your payment was received successfully.

Your details:
Participant ID: {{participantId}}
Username: {{username}}`;

const result = await col.updateOne(
  { _id: "participant_confirmation" },
  {
    $set: {
      thankYouMessage: nextThankYou,
      updatedAt: new Date().toISOString(),
    },
  },
  { upsert: true }
);

console.log(
  JSON.stringify(
    {
      matched: result.matchedCount,
      modified: result.modifiedCount,
      upserted: result.upsertedCount,
    },
    null,
    2
  )
);

await client.close();
