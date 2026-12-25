/**
 * Automatic SOC Arena 2026 certificate generator (fetches paid participants from MongoDB).
 *
 * Examples:
 *   # Generate PDF + PNG for ONE participant only (no email sent):
 *   node scripts/generate-certificates.mjs --email=harshpathak657@gmail.com
 *
 *   # Generate AND send test email ONLY to harshpathak657@gmail.com:
 *   node scripts/generate-certificates.mjs --email=harshpathak657@gmail.com --send
 *
 *   # Generate certificates for ALL paid participants & save into MongoDB (no email sent):
 *   node scripts/generate-certificates.mjs --upload
 *
 *   # Custom winner badge / eyebrow via CLI or JSON map:
 *   node scripts/generate-certificates.mjs --email=winner@example.com --eyebrow="CERTIFICATE OF ACHIEVEMENT" --badge-short=1st --badge-text="1ST RANK IN THE HACKATHON"
 *   node scripts/generate-certificates.mjs --ranks-file=ranks.json --upload
 */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";
import {
  formatIssueDate,
  loadCertificateAssets,
  renderCertificateHtml,
} from "../lib/certificate-template.mjs";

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

function parseArgs(argv) {
  const out = {
    email: "",
    outDir: path.join(process.cwd(), ".data", "certificates"),
    upload: false,
    send: false,
    confirmSendAll: false,
    skipPng: false,
    issueDate: formatIssueDate(new Date()),
    eyebrow: "CERTIFICATE OF PARTICIPATION",
    badgeShort: "★",
    badgeText: "SUCCESSFUL PARTICIPATION",
    signatoryName: "Authorised Signatory",
    signatoryTitle: "Collaboration Partner, Techbooz",
    ranksFile: "",
  };

  for (const raw of argv) {
    if (raw === "--upload") out.upload = true;
    else if (raw === "--send") out.send = true;
    else if (raw === "--confirm-send-all") out.confirmSendAll = true;
    else if (raw === "--skip-png") out.skipPng = true;
    else if (raw.startsWith("--email=")) out.email = raw.slice(8).trim().toLowerCase();
    else if (raw.startsWith("--out=")) out.outDir = path.resolve(raw.slice(6).trim());
    else if (raw.startsWith("--issue-date=")) out.issueDate = raw.slice(13).trim();
    else if (raw.startsWith("--eyebrow=")) out.eyebrow = raw.slice(10).trim();
    else if (raw.startsWith("--badge-short=")) out.badgeShort = raw.slice(14).trim();
    else if (raw.startsWith("--badge-text=")) out.badgeText = raw.slice(13).trim();
    else if (raw.startsWith("--signatory-name=")) out.signatoryName = raw.slice(17).trim();
    else if (raw.startsWith("--signatory-title=")) out.signatoryTitle = raw.slice(18).trim();
    else if (raw.startsWith("--ranks-file=")) out.ranksFile = path.resolve(raw.slice(13).trim());
  }
  return out;
}

function findBrowserBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "Chrome or Edge executable not found. Set CHROME_PATH environment variable."
  );
}

function safeSlug(str) {
  return String(str || "participant")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "participant";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderWithBrowser(browserBin, htmlPath, pdfPath, pngPath) {
  const fileUrl = pathToFileURL(htmlPath).href;
  const commonFlags = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--allow-file-access-from-files",
    "--virtual-time-budget=6000",
    "--hide-scrollbars",
  ];

  execFileSync(browserBin, [
    ...commonFlags,
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdfPath}`,
    fileUrl,
  ], { stdio: "pipe" });

  if (pngPath) {
    execFileSync(browserBin, [
      ...commonFlags,
      "--window-size=1123,794",
      "--force-device-scale-factor=2",
      `--screenshot=${pngPath}`,
      fileUrl,
    ], { stdio: "pipe" });
  }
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

async function sendCertificateSmtp({ to, fullName, username, certId, pdfBuffer, pngBuffer, fileName, settings }) {
  const from = (process.env.SMTP_FROM || "").trim();
  const replyTo = (process.env.SMTP_REPLY_TO || from).trim();
  if (!from || !process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error("SMTP is not fully configured in .env");
  }

  const subjectTemplate =
    settings?.subject || "Your Certificate — SOC Arena 2026 | Curious Rabit";
  const bodyTemplate =
    settings?.bodyMessage ||
    "Hi {{name}},\n\nCongratulations on participating in SOC Arena 2026! Your official certificate is attached below.\n\nUsername: {{username}}\nCertificate ID: {{certificateId}}";
  const footerText = settings?.footerText || "— Curious Rabit Team";

  const apply = (raw) =>
    String(raw || "")
      .replace(/\{\{\s*participantId\s*\}\}/gi, "")
      .replace(/\{\{\s*participant_id\s*\}\}/gi, "")
      .replace(/\{\{\s*name\s*\}\}/gi, fullName)
      .replace(/\{\{\s*username\s*\}\}/gi, username ? `@${username}` : "—")
      .replace(/\{\{\s*certificateId\s*\}\}/gi, certId);

  const subject = apply(subjectTemplate);
  let body = apply(bodyTemplate);
  if (!body.toLowerCase().includes(fullName.toLowerCase())) {
    body = `Hi ${fullName},\n\n${body}`;
  }
  const text = `${body}\n\nPresented to: ${fullName}\nCertificate ID: ${certId}\n\n${footerText}`;

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;color:#12262c;line-height:1.55">
    ${
      pngBuffer
        ? `<div style="margin:0 0 18px"><img src="cid:certificate_preview" alt="SOC Arena 2026 Certificate" style="max-width:100%;border-radius:10px;border:1px solid #d5e0e3;display:block"/></div>`
        : ""
    }
    <div style="white-space:pre-wrap;font-size:15px">${escapeHtml(body)}</div>
    <div style="margin:18px 0;padding:12px 16px;border-radius:12px;background:#f4f7f6;border:1px solid #d5e0e3">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#5b7076">Certificate details</div>
      <div style="font-size:16px;font-weight:700;margin-top:4px;color:#063D2E">Presented to: ${escapeHtml(fullName)}</div>
      <div style="font-size:14px;font-weight:700;margin-top:4px;color:#063D2E">Certificate ID: ${escapeHtml(certId)}</div>
    </div>
    <p style="font-size:13px;color:#5b7076">Your high-resolution PDF certificate is attached to this email.</p>
    <p style="margin-top:20px;color:#5b7076;font-size:13px">${escapeHtml(footerText)}</p>
  </div>`;

  const attachments = [
    {
      filename: fileName,
      content: pdfBuffer,
      contentType: "application/pdf",
    },
  ];
  if (pngBuffer) {
    attachments.push({
      filename: fileName.replace(/\.pdf$/i, ".png"),
      content: pngBuffer,
      contentType: "image/png",
      cid: "certificate_preview",
    });
  }

  const mailOptions = { from, to, replyTo, subject, text, html, attachments };
  const configuredPort = Number(process.env.SMTP_PORT || 465);
  try {
    await createSmtpTransport().sendMail(mailOptions);
  } catch (err) {
    if (configuredPort === 465) {
      await createSmtpTransport(587).sendMail(mailOptions);
      return;
    }
    throw err;
  }
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));

  if (args.send && !args.email && !args.confirmSendAll) {
    throw new Error(
      "Refusing to bulk-send without --confirm-send-all. Use --email=<addr> --send for a single test email."
    );
  }

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI is required in .env");

  const browserBin = findBrowserBinary();
  const assets = loadCertificateAssets();
  const ranksMap = args.ranksFile && fs.existsSync(args.ranksFile)
    ? JSON.parse(fs.readFileSync(args.ranksFile, "utf8"))
    : {};

  fs.mkdirSync(args.outDir, { recursive: true });
  const tmpHtmlDir = path.join(args.outDir, "_html");
  fs.mkdirSync(tmpHtmlDir, { recursive: true });

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB?.trim() || "soc_arena");
  const participantsCol = db.collection("participants");
  const certsCol = db.collection("participant_certificates");
  const settingsCol = db.collection("certification_settings");

  const certSettings = await settingsCol.findOne({ _id: "certification_default" });

  // Fetch all paid participants in deterministic order so sequential SOC26-XXXX IDs stay stable
  const allPaid = await participantsCol
    .find({ status: "paid" })
    .sort({ paidAt: 1, createdAt: 1 })
    .toArray();

  const existingCerts = await certsCol.find({}).toArray();
  const certByOrder = new Map(existingCerts.map((c) => [String(c._id), c]));

  // Assign deterministic SOC26-XXXX certificate IDs across all paid participants
  const certIdByOrder = new Map();
  const usedIds = new Set();
  for (const c of existingCerts) {
    if (c.certificateId && /^SOC26-\d+$/.test(c.certificateId)) {
      usedIds.add(c.certificateId);
    }
  }
  let nextNum = 1;
  const allocateNextId = () => {
    while (usedIds.has(`SOC26-${String(nextNum).padStart(4, "0")}`)) {
      nextNum++;
    }
    const id = `SOC26-${String(nextNum).padStart(4, "0")}`;
    usedIds.add(id);
    nextNum++;
    return id;
  };
  for (const p of allPaid) {
    const existing = certByOrder.get(p.orderId);
    if (existing?.certificateId && /^SOC26-\d+$/.test(existing.certificateId)) {
      certIdByOrder.set(p.orderId, existing.certificateId);
    } else {
      certIdByOrder.set(p.orderId, allocateNextId());
    }
  }

  const targets = args.email
    ? allPaid.filter(
        (p) => (p.student?.email || "").trim().toLowerCase() === args.email
      )
    : allPaid;

  if (!targets.length) {
    await client.close();
    throw new Error(
      args.email
        ? `No paid participant found matching ${args.email}`
        : "No paid participants found in MongoDB."
    );
  }

  console.log(`Browser: ${browserBin}`);
  console.log(`Targets: ${targets.length} / ${allPaid.length} paid participants`);
  console.log(`Output:  ${args.outDir}`);

  let generated = 0;
  let uploaded = 0;
  let sent = 0;

  for (const p of targets) {
    const email = (p.student?.email || "").trim().toLowerCase();
    const fullName = String(p.student?.fullName || "Participant")
      .replace(/\s+/g, " ")
      .trim() || "Participant";
    const username = (p.student?.username || "").replace(/^@/, "");
    const certId = certIdByOrder.get(p.orderId);
    const override = ranksMap[email] || {};

    const html = renderCertificateHtml({
      fullName,
      certificateId: certId,
      issueDate: override.issueDate || args.issueDate,
      eyebrow: override.eyebrow || args.eyebrow,
      badgeShort: override.badgeShort || args.badgeShort,
      badgeText: override.badgeText || args.badgeText,
      descriptionText: override.descriptionText,
      signatoryName: override.signatoryName || args.signatoryName,
      signatoryTitle: override.signatoryTitle || args.signatoryTitle,
      assets,
    });

    const baseName = `${certId}-${safeSlug(fullName)}`;
    const htmlPath = path.join(tmpHtmlDir, `${baseName}.html`);
    const pdfPath = path.join(args.outDir, `${baseName}.pdf`);
    const pngPath = args.skipPng ? null : path.join(args.outDir, `${baseName}.png`);
    const pdfFileName = `${baseName}.pdf`;

    fs.writeFileSync(htmlPath, html, "utf8");
    renderWithBrowser(browserBin, htmlPath, pdfPath, pngPath);
    generated++;

    const pdfBuffer = fs.readFileSync(pdfPath);
    const pngBuffer = pngPath && fs.existsSync(pngPath) ? fs.readFileSync(pngPath) : null;
    console.log(
      `[GEN] ${certId} | ${fullName} <${email}> | PDF ${(pdfBuffer.length / 1024).toFixed(0)} KB${pngBuffer ? ` | PNG ${(pngBuffer.length / 1024).toFixed(0)} KB` : ""}`
    );

    if (args.upload) {
      const pdfBase64 = pdfBuffer.toString("base64");
      const now = new Date().toISOString();
      await certsCol.updateOne(
        { _id: p.orderId },
        {
          $set: {
            orderId: p.orderId,
            certificateId: certId,
            fileName: pdfFileName,
            fileUrl: `data:application/pdf;base64,${pdfBase64}`,
            fileBase64: pdfBase64,
            fileMimeType: "application/pdf",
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
      uploaded++;
      console.log(`[DB]  Uploaded ${pdfFileName} to participant_certificates`);
    }

    if (args.send) {
      try {
        await sendCertificateSmtp({
          to: email,
          fullName,
          username,
          certId,
          pdfBuffer,
          pngBuffer,
          fileName: pdfFileName,
          settings: certSettings,
        });
        sent++;
        await certsCol.updateOne(
          { _id: p.orderId },
          {
            $set: {
              orderId: p.orderId,
              certificateId: certId,
              fileName: pdfFileName,
              sent: true,
              sentAt: new Date().toISOString(),
              lastError: null,
              updatedAt: new Date().toISOString(),
            },
          },
          { upsert: true }
        );
        console.log(`[MAIL] Sent certificate ${certId} to ${email}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await certsCol.updateOne(
          { _id: p.orderId },
          {
            $set: {
              orderId: p.orderId,
              certificateId: certId,
              sent: false,
              lastError: msg,
              updatedAt: new Date().toISOString(),
            },
          },
          { upsert: true }
        );
        console.error(`[FAIL] ${email}: ${msg}`);
      }
    }
  }

  await client.close();
  console.log(`\nDone: generated=${generated}, uploaded=${uploaded}, sent=${sent}`);
}

main().catch((err) => {
  console.error("ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
