import fs from "fs";
import path from "path";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readAssetDataUrl(assetsDir, filename, mimeType) {
  const fullPath = path.join(assetsDir, filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing certificate asset: ${fullPath}`);
  }
  const b64 = fs.readFileSync(fullPath).toString("base64");
  return `data:${mimeType};base64,${b64}`;
}

let cachedAssets = null;

export function loadCertificateAssets(
  assetsDir = path.join(process.cwd(), "public", "certificate-assets")
) {
  if (cachedAssets && cachedAssets.dir === assetsDir) {
    return cachedAssets.data;
  }
  const data = {
    curiousRabit: readAssetDataUrl(
      assetsDir,
      "curious-rabit-logo.png",
      "image/png"
    ),
    techbooz: readAssetDataUrl(assetsDir, "techbooz-logo.jpg", "image/jpeg"),
    beanAndBites: readAssetDataUrl(
      assetsDir,
      "bean-and-bites-logo.jpg",
      "image/jpeg"
    ),
  };
  cachedAssets = { dir: assetsDir, data };
  return data;
}

function computeNameFontSize(name) {
  const len = String(name || "").trim().length;
  if (len <= 20) return 40;
  if (len <= 28) return 34;
  if (len <= 36) return 29;
  return 24;
}

/**
 * Formats an issue date cleanly, e.g. "25 Dec 2026".
 */
export function formatIssueDate(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Renders the SOC Arena 2026 certificate HTML at exact 1123x794 (A4 landscape).
 * Supports both general participation certificates and custom winner/rank badges.
 *
 * @param {object} options
 * @param {string} options.fullName
 * @param {string} options.certificateId
 * @param {string} [options.issueDate]
 * @param {string} [options.eyebrow]
 * @param {string} [options.badgeShort]
 * @param {string} [options.badgeText]
 * @param {string} [options.descriptionText]
 * @param {string} [options.signatoryName]
 * @param {string} [options.signatoryTitle]
 * @param {string} [options.assetsDir]
 * @param {{ curiousRabit: string; techbooz: string; beanAndBites: string }} [options.assets]
 */
export function renderCertificateHtml({
  fullName,
  certificateId,
  issueDate,
  eyebrow = "CERTIFICATE OF PARTICIPATION",
  badgeShort = "★",
  badgeText = "SUCCESSFUL PARTICIPATION",
  descriptionText = "",
  signatoryName = "Authorised Signatory",
  signatoryTitle = "Collaboration Partner, Techbooz",
  assetsDir = "",
  assets,
}) {
  const imgs = assets || loadCertificateAssets(assetsDir || undefined);
  const displayName =
    String(fullName || "Participant").replace(/\s+/g, " ").trim() || "Participant";
  const nameFontSize = computeNameFontSize(displayName);
  const certId = String(certificateId || "SOC26-0001").trim();
  const dateLabel = issueDate || formatIssueDate();

  const isAchievement =
    eyebrow.toUpperCase().includes("ACHIEVEMENT") ||
    Boolean(descriptionText && descriptionText.includes("securing"));

  const bodyCopy = descriptionText
    ? escapeHtml(descriptionText)
    : isAchievement
      ? `for successfully participating in <b>SOC Arena 2026</b>, the hands-on SOC workshop and live incident response hackathon organised by Curious Rabit (5–10 December 2026), and for outstanding performance in securing`
      : `for successfully participating in <b>SOC Arena 2026</b>, the hands-on SOC workshop and live incident response hackathon organised by Curious Rabit (5–10 December 2026), and for demonstrating dedication in cybersecurity operations.`;

  const safeBadgeShort = escapeHtml(badgeShort);
  const safeBadgeText = escapeHtml(badgeText);
  const safeEyebrow = escapeHtml(eyebrow);
  const safeName = escapeHtml(displayName);
  const safeCertId = escapeHtml(certId);
  const safeDate = escapeHtml(dateLabel);
  const safeSignatoryName = escapeHtml(signatoryName);
  const safeSignatoryTitle = escapeHtml(signatoryTitle);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>SOC Arena 2026 – Certificate (${safeName})</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&amp;family=JetBrains+Mono:wght@500;700&amp;family=Inter:wght@400;500;600&amp;family=Mrs+Saint+Delafield&amp;display=swap">
<style>
  @page {
    size: 1123px 794px;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 1123px;
    height: 794px;
    overflow: hidden;
    background: #063D2E;
  }
</style>
</head>
<body>
<div style="width:1123px;height:794px;box-sizing:border-box;padding:22px;background:#063D2E;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#063D2E">
  <div style="width:100%;height:100%;box-sizing:border-box;background:#FFF8E9;border:3px solid #B8E82B;padding:30px 48px 26px;display:flex;flex-direction:column;justify-content:space-between;position:relative">

    <div style="display:flex;justify-content:space-between;align-items:center">
      <div style="display:flex;align-items:center;gap:14px">
        <img src="${imgs.curiousRabit}" alt="Curious Rabit logo" style="width:84px;height:84px;object-fit:contain">
        <div style="display:flex;flex-direction:column;gap:2px">
          <span style="font-family:'Space Grotesk','Segoe UI',sans-serif;font-weight:700;font-size:26px;letter-spacing:1px;line-height:1">CURIOUS RABIT</span>
          <span style="font-family:'JetBrains Mono',Consolas,monospace;font-weight:500;font-size:11px;letter-spacing:2px;color:#3A5A4D">PRESENTS</span>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        <span style="font-family:'JetBrains Mono',Consolas,monospace;font-weight:700;font-size:10px;letter-spacing:2px;color:#3A5A4D">COLLABORATION PARTNER</span>
        <div style="background:#ffffff;border:1.5px solid #063D2E;border-radius:8px;padding:6px 14px">
          <img src="${imgs.techbooz}" alt="Techbooz logo" style="height:48px;width:auto;display:block">
        </div>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px">
      <span style="font-family:'JetBrains Mono',Consolas,monospace;font-weight:700;font-size:13px;letter-spacing:5px;color:#3A5A4D">${safeEyebrow}</span>
      <h1 style="margin:0;font-family:'Space Grotesk','Segoe UI',sans-serif;font-weight:700;font-size:64px;line-height:1;letter-spacing:2px">SOC ARENA 2026</h1>
      <span style="font-family:Inter,'Segoe UI',sans-serif;font-size:15px;margin-top:6px">This certificate is proudly presented to</span>
      <div style="border-bottom:2px solid #063D2E;padding:2px 60px 6px;margin-top:2px;min-width:440px;max-width:880px">
        <span style="font-family:'Space Grotesk','Segoe UI',sans-serif;font-size:${nameFontSize}px;letter-spacing:1px;font-weight:700;white-space:nowrap">${safeName}</span>
      </div>
      <p style="margin:10px 0 0;max-width:760px;font-size:15px;line-height:1.55">
        ${bodyCopy}
      </p>
      <div style="display:flex;align-items:center;gap:14px;margin-top:10px;background:#063D2E;color:#FFF8E9;border-radius:999px;padding:8px 30px 8px 10px">
        <span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:#B8E82B;color:#063D2E;font-family:'Space Grotesk','Segoe UI',sans-serif;font-weight:700;font-size:20px">${safeBadgeShort}</span>
        <span style="font-family:'Space Grotesk','Segoe UI',sans-serif;font-weight:700;font-size:24px;letter-spacing:3px">${safeBadgeText}</span>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px">
      <div style="width:240px;text-align:center">
        <div style="border-bottom:1.5px solid #063D2E;height:30px;display:flex;align-items:flex-end;justify-content:center">
          <span style="font-family:'Mrs Saint Delafield','Brush Script MT',cursive;font-size:46px;line-height:0.7;color:#0B2A6B;transform:rotate(-4deg);display:block;padding-bottom:2px">Sahil Punia</span>
        </div>
        <div style="font-weight:600;font-size:13px;margin-top:5px">Sahil Punia</div>
        <div style="font-size:11px;color:#3A5A4D">Event Director, Curious Rabit</div>
        <div style="font-family:'JetBrains Mono',Consolas,monospace;font-size:10px;color:#3A5A4D;margin-top:8px">ID: ${safeCertId} · ${safeDate}</div>
      </div>

      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px">
        <span style="font-family:'JetBrains Mono',Consolas,monospace;font-weight:700;font-size:10px;letter-spacing:2px;color:#3A5A4D">HIRING PARTNERS</span>
        <div style="display:flex;gap:14px">
          <div style="display:flex;align-items:center;gap:8px;border:1.5px dashed #063D2E;border-radius:8px;padding:8px 14px;background:#ffffff">
            <img src="${imgs.beanAndBites}" alt="Bean &amp; Bites by Zhilmil logo" style="height:56px;width:auto;display:block">
          </div>
          <div style="display:flex;align-items:center;gap:8px;border:1.5px dashed #063D2E;border-radius:8px;padding:8px 14px;background:#ffffff">
            <img src="${imgs.techbooz}" alt="Techbooz logo" style="height:40px;width:auto;display:block">
          </div>
          <div style="display:flex;align-items:center;gap:8px;border:1.5px dashed #063D2E;border-radius:8px;padding:8px 14px;background:#ffffff">
            <svg width="44" height="44" viewBox="0 0 26 26" role="img" aria-label="Hiring partner 3 logo"><path d="M2 4h6l5 12 5-12h6L16 22H10z" fill="#063D2E"></path></svg>
          </div>
        </div>
        <span style="font-size:10px;color:#3A5A4D">&nbsp;</span>
      </div>

      <div style="width:240px;text-align:center">
        <div style="border-bottom:1.5px solid #063D2E;height:30px"></div>
        <div style="font-weight:600;font-size:13px;margin-top:5px">${safeSignatoryName}</div>
        <div style="font-size:11px;color:#3A5A4D">${safeSignatoryTitle}</div>
        <div style="font-family:'JetBrains Mono',Consolas,monospace;font-size:10px;color:#3A5A4D;margin-top:8px">curious rabit × techbooz</div>
      </div>
    </div>

  </div>
</div>
</body>
</html>`;
}
