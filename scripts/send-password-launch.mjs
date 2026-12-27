/**
 * Test/single-recipient password launch mailer.
 * Generates (or reuses) an AES-256-GCM encrypted password for a paid participant
 * and sends it via SMTP without unlocking global admin sending.
 *
 * Usage:
 *   node scripts/send-password-launch.mjs --email=harshpathak657@gmail.com --send
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
} from "crypto";
import fs from "fs";
import path from "path";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*-_";

function loadEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

function getEncryptionKey() {
  const secret = (
    process.env.CREDENTIAL_ENCRYPTION_KEY ||
    process.env.ADMIN_SECRET ||
    ""
  ).trim();
  if (!secret) {
    throw new Error("CREDENTIAL_ENCRYPTION_KEY or ADMIN_SECRET is required");
  }
  return createHash("sha256").update(`soc-arena-cred-v1:${secret}`).digest();
}

function encryptCredential(plaintext) {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptCredential(payload) {
  const parts = String(payload || "").split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted credential format");
  }
  const key = getEncryptionKey();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(parts[1], "base64")
  );
  decipher.setAuthTag(Buffer.from(parts[2], "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(parts[3], "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function generateStrongPassword({ length = 12, includeSymbols = true } = {}) {
  const clamped = Math.min(32, Math.max(8, Math.round(Number(length) || 12)));
  const groups = includeSymbols
    ? [LOWER, UPPER, DIGITS, SYMBOLS]
    : [LOWER, UPPER, DIGITS];
  const all = groups.join("");
  const chars = groups.map((g) => g[randomInt(0, g.length)]);
  while (chars.length < clamped) chars.push(all[randomInt(0, all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createSmtpTransport(portOverride) {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = portOverride ?? Number(process.env.SMTP_PORT || 465);
  const secureFlag = (process.env.SMTP_SECURE || "").trim();
  const secure =
    portOverride === 587
      ? false
      : secureFlag === "true" ||
        secureFlag === "1" ||
        (!secureFlag && port === 465);
  const requireTLS = !secure && (port === 587 || port === 25);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS,
    auth: {
      user: (process.env.SMTP_USER || "").trim(),
      pass: (process.env.SMTP_PASS || "").trim(),
    },
    tls: { minVersion: "TLSv1.2", servername: host },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

async function main() {
  loadEnv();
  const argv = process.argv.slice(2);
  let targetEmail = "";
  let shouldSend = false;
  let regenerate = false;

  for (const raw of argv) {
    if (raw === "--send") shouldSend = true;
    else if (raw === "--regenerate") regenerate = true;
    else if (raw.startsWith("--email=")) {
      targetEmail = raw.slice(8).trim().toLowerCase();
    }
  }

  if (!targetEmail) {
    throw new Error(
      "Safety guard: --email=<addr> is required for single test password mail."
    );
  }

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI is required in .env");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB?.trim() || "soc_arena");

  const participant = await db.collection("participants").findOne({
    status: "paid",
    "student.email": {
      $regex: `^${targetEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      $options: "i",
    },
  });

  if (!participant) {
    await client.close();
    throw new Error(`No paid participant found for ${targetEmail}`);
  }

  const settings = (await db
    .collection("password_launch_settings")
    .findOne({ _id: "password_launch_default" })) || {
    sendingEnabled: false,
    subject: "Your Portal Login Credentials — SOC Arena",
    bodyMessage:
      "Hi {{name}},\n\nYour access credentials for SOC Arena are ready.\n\nUsername: {{username}}\nEmail: {{email}}\nPassword: {{password}}\nLogin URL: {{loginUrl}}\n\nPlease keep these credentials private.",
    loginUrl: "",
    footerText: "— Curious Rabit Team",
    passwordLength: 12,
    includeSymbols: true,
  };

  const credsCol = db.collection("participant_credentials");
  const existingCred = await credsCol.findOne({ _id: participant.orderId });

  let plainPassword;
  let createdNew = false;
  if (existingCred?.passwordEncrypted && !regenerate) {
    plainPassword = decryptCredential(existingCred.passwordEncrypted);
  } else {
    plainPassword = generateStrongPassword({
      length: settings.passwordLength || 12,
      includeSymbols: settings.includeSymbols !== false,
    });
    const now = new Date().toISOString();
    await credsCol.updateOne(
      { _id: participant.orderId },
      {
        $set: {
          orderId: participant.orderId,
          passwordEncrypted: encryptCredential(plainPassword),
          passwordLength: plainPassword.length,
          passwordUpdatedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          sent: false,
          sentAt: null,
          lastError: null,
        },
      },
      { upsert: true }
    );
    createdNew = true;
  }

  const fullName =
    String(participant.student?.fullName || "").replace(/\s+/g, " ").trim() ||
    "Participant";
  const username = String(participant.student?.username || "").replace(/^@/, "");
  const email = String(participant.student?.email || targetEmail).trim();
  const loginHref = /^https?:\/\//i.test(String(settings.loginUrl || "").trim())
    ? String(settings.loginUrl).trim()
    : "https://soc-arena-web.onrender.com";

  const applyVars = (raw) =>
    String(raw || "")
      .replace(/\{\{\s*participantId\s*\}\}/gi, "")
      .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
      .replace(/\{\{\s*name\s*\}\}/gi, fullName)
      .replace(/\{\{\s*username\s*\}\}/gi, username ? `@${username}` : "—")
      .replace(/\{\{\s*email\s*\}\}/gi, email)
      .replace(/\{\{\s*password\s*\}\}/gi, plainPassword)
      .replace(/\{\{\s*loginUrl\s*\}\}/gi, loginHref || "—");

  const subject = applyVars(settings.subject);
  const body = applyVars(settings.bodyMessage);
  const footerText = settings.footerText || "— Curious Rabit Team";

  const text = [
    body,
    "",
    "Login credentials",
    `Username: ${username ? `@${username}` : "—"}`,
    `Email: ${email}`,
    `Password: ${plainPassword}`,
    loginHref ? `Login URL: ${loginHref}` : null,
    "",
    footerText,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#12262c;line-height:1.5">
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(body)}</div>
    <div style="margin:20px 0;padding:16px 18px;border-radius:12px;background:#12262c;color:#fff">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.75;margin-bottom:8px">Your login credentials</div>
      <div>Name: <strong>${escapeHtml(fullName)}</strong></div>
      <div>Username: <strong>${escapeHtml(username ? `@${username}` : "—")}</strong></div>
      <div>Email: <strong>${escapeHtml(email)}</strong></div>
      <div style="margin-top:6px">Password: <code style="background:rgba(255,255,255,0.14);padding:3px 8px;border-radius:6px;font-weight:700">${escapeHtml(plainPassword)}</code></div>
    </div>
    ${
      loginHref
        ? `<p style="margin:18px 0"><a href="${escapeHtml(loginHref)}" style="display:inline-block;background:#1fb87e;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Login to SOC Arena Hackathon</a></p>
           <p style="font-size:12px;color:#5b7076;word-break:break-all">Platform URL: <a href="${escapeHtml(loginHref)}">${escapeHtml(loginHref)}</a></p>`
        : ""
    }
    <p style="margin-top:22px;color:#5b7076;font-size:13px">${escapeHtml(footerText)}</p>
  </div>`;

  console.log(
    `[PWD] ${fullName} <${email}> (@${username || "—"}) | ${createdNew ? "Generated new encrypted password" : "Reused existing encrypted password"} | len=${plainPassword.length}`
  );
  console.log(`[LOCK] Admin panel sendingEnabled=${settings.sendingEnabled === true}`);

  if (shouldSend) {
    const from = (process.env.SMTP_FROM || "").trim();
    const replyTo = (process.env.SMTP_REPLY_TO || from).trim();
    const mailOptions = { from, to: email, replyTo, subject, text, html };
    const configuredPort = Number(process.env.SMTP_PORT || 465);
    try {
      try {
        await createSmtpTransport().sendMail(mailOptions);
      } catch (err) {
        if (configuredPort === 465) {
          await createSmtpTransport(587).sendMail(mailOptions);
        } else {
          throw err;
        }
      }
      await credsCol.updateOne(
        { _id: participant.orderId },
        {
          $set: {
            sent: true,
            sentAt: new Date().toISOString(),
            lastError: null,
            updatedAt: new Date().toISOString(),
          },
        }
      );
      console.log(`[MAIL] Sent test password email to ${email}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await credsCol.updateOne(
        { _id: participant.orderId },
        {
          $set: {
            sent: false,
            lastError: msg,
            updatedAt: new Date().toISOString(),
          },
        }
      );
      await client.close();
      throw err;
    }
  } else {
    console.log("[DRY] No email sent (pass --send to send test mail).");
  }

  await client.close();
}

main().catch((err) => {
  console.error("ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
