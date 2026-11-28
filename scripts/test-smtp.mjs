import fs from "fs";
import nodemailer from "nodemailer";

const env = Object.fromEntries(
  fs
    .readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      const k = l.slice(0, i).trim();
      const v = l
        .slice(i + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
      return [k, v];
    })
);

const user = env.SMTP_USER;
const pass = env.SMTP_PASS;
const from = env.SMTP_FROM;
const admin = env.ADMIN_NOTIFY_EMAIL;
const to = process.argv[2] || "harshpathak657@gmail.com";

const attempts = [
  {
    host: env.SMTP_HOST || "smtpout.secureserver.net",
    port: Number(env.SMTP_PORT || 465),
    secure: env.SMTP_SECURE === "true" || Number(env.SMTP_PORT || 465) === 465,
    label: `Current .env ${env.SMTP_HOST}:${env.SMTP_PORT}`,
  },
  { host: "smtpout.secureserver.net", port: 465, secure: true, label: "GoDaddy 465 SSL" },
  { host: "smtpout.secureserver.net", port: 587, secure: false, label: "GoDaddy 587 STARTTLS" },
  { host: "smtp.titan.email", port: 465, secure: true, label: "Titan 465" },
  { host: "smtp.titan.email", port: 587, secure: false, label: "Titan 587" },
  {
    host: "smtp.office365.com",
    port: 587,
    secure: false,
    requireTLS: true,
    label: "Microsoft 365 587",
  },
];

for (const a of attempts) {
  try {
    const t = nodemailer.createTransport({
      host: a.host,
      port: a.port,
      secure: a.secure,
      requireTLS: a.requireTLS,
      auth: { user, pass },
      connectionTimeout: 12000,
      greetingTimeout: 12000,
    });
    await t.verify();
    console.log("OK", a.label);

    await t.sendMail({
      from,
      to,
      subject: `curious-rabbit — Participant ID TEST8K2M9`,
      text: [
        "Hi Test Participant,",
        "",
        "This is a SMTP test from SOC Arena / curious-rabbit.",
        "Your unique Participant ID is: TEST8K2M9",
        "",
        "If you received this, outbound mail works.",
      ].join("\n"),
      html: `<p>Hi Test Participant,</p><p>Your unique Participant ID is: <strong>TEST8K2M9</strong></p><p>SMTP test via <code>${a.label}</code></p>`,
    });

    if (admin) {
      await t.sendMail({
        from,
        to: admin,
        subject: `[Admin] New registration TEST8K2M9 — Test Participant`,
        text: `Admin notify test OK via ${a.label}\nParticipant: ${to}\nID: TEST8K2M9`,
      });
    }

    console.log("SENT participant ->", to);
    console.log("SENT admin ->", admin || "(not set)");
    console.log("WORKING_CONFIG", JSON.stringify({ host: a.host, port: a.port, secure: a.secure }));
    process.exit(0);
  } catch (e) {
    console.log("FAIL", a.label, "-", String(e?.message || e).slice(0, 180));
  }
}

process.exit(1);
