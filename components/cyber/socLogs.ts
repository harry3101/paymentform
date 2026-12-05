export type SocLevel = "INFO" | "WARN" | "ALERT" | "OK" | "AI";

export type SocLog = { level: SocLevel; message: string };

export const SOC_LOG_TEMPLATES: SocLog[] = [
  { level: "INFO", message: "Login success user=analyst_07" },
  { level: "WARN", message: "Multiple failed SSH logins from 185.220.x.x" },
  { level: "ALERT", message: "Possible brute force detected -> ticket #4021" },
  { level: "AI", message: "Correlating events across 3 sources..." },
  { level: "OK", message: "Containment playbook applied · host=WKSTN-04" },
  { level: "INFO", message: "SIEM pipeline healthy · lag 41ms" },
  { level: "WARN", message: "Geo-anomaly login · mfa=challenge" },
  { level: "ALERT", message: "Ransomware canary touched · share=\\\\files" },
  { level: "AI", message: "MITRE map T1078 · confidence 0.84" },
  { level: "OK", message: "False positive cleared · rule=bruteforce_ssh" },
  { level: "INFO", message: "EDR agent heartbeat · fleet=98%" },
  { level: "WARN", message: "Certificate expiry window · vpn-gw 11d" },
];

export const LEVEL_COLOR: Record<SocLevel, string> = {
  INFO: "#00f0ff",
  WARN: "#fbbf24",
  ALERT: "#ff3b5c",
  OK: "#39ff14",
  AI: "#a855f7",
};

export function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function nextSocLog(): SocLog {
  return SOC_LOG_TEMPLATES[
    Math.floor(Math.random() * SOC_LOG_TEMPLATES.length)
  ];
}
