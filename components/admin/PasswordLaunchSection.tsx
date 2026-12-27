"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type LaunchSettings = {
  sendingEnabled: boolean;
  subject: string;
  bodyMessage: string;
  loginUrl: string;
  footerText: string;
  passwordLength: number;
  includeSymbols: boolean;
  updatedAt: string;
};

type CredentialParticipant = {
  orderId: string;
  fullName: string;
  username: string;
  email: string;
  college: string;
  courseYear: string;
  hasPassword: boolean;
  passwordLength: number;
  passwordUpdatedAt: string | null;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
};

type Props = {
  secret: string;
};

const EMPTY_SETTINGS: LaunchSettings = {
  sendingEnabled: true,
  subject: "",
  bodyMessage: "",
  loginUrl: "https://soc-arena-web.onrender.com",
  footerText: "",
  passwordLength: 12,
  includeSymbols: true,
  updatedAt: "",
};

export default function PasswordLaunchSection({ secret }: Props) {
  const [settings, setSettings] = useState<LaunchSettings>(EMPTY_SETTINGS);
  const [participants, setParticipants] = useState<CredentialParticipant[]>([]);
  const [summary, setSummary] = useState({
    totalPaid: 0,
    withPassword: 0,
    missingPassword: 0,
    sent: 0,
    pending: 0,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filter, setFilter] = useState<
    "all" | "ready" | "missing" | "sent" | "pending"
  >("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [manualPassword, setManualPassword] = useState("");
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    sent: number;
    failed: number;
    currentEmail: string;
  } | null>(null);

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-admin-secret": secret,
    }),
    [secret]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/password-launch", { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to load password launch data");
      }
      setSettings(data.settings || EMPTY_SETTINGS);
      setParticipants(data.participants || []);
      setSummary(
        data.summary || {
          totalPaid: 0,
          withPassword: 0,
          missingPassword: 0,
          sent: 0,
          pending: 0,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load data");
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function downloadCredentialsCsv() {
    const missingNote =
      summary.missingPassword > 0
        ? `\n\n${summary.missingPassword} participant(s) don't have a password yet — strong passwords will be generated and encrypted automatically first so every row is filled.`
        : "";
    const ok = window.confirm(
      `Download CSV file with username, email, and plaintext passwords for all ${summary.totalPaid} paid participants?${missingNote}\n\nKeep this file private and delete it after use.`
    );
    if (!ok) return;

    setExporting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        "/api/admin/password-launch/export?generateMissing=1",
        {
          headers: { "x-admin-secret": secret },
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `Export failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "participants-credentials.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("Downloaded participants-credentials.csv (username, email, password).");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export CSV");
    } finally {
      setExporting(false);
    }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch", {
        method: "PUT",
        headers,
        body: JSON.stringify({
          subject: settings.subject,
          bodyMessage: settings.bodyMessage,
          loginUrl: settings.loginUrl,
          footerText: settings.footerText,
          passwordLength: settings.passwordLength,
          includeSymbols: settings.includeSymbols,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not save settings");
      }
      setSettings(data.settings);
      setNotice("Password launch settings saved (no emails sent).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSendingEnabled(nextEnabled: boolean) {
    const msg = nextEnabled
      ? "Enable password launch email sending?\n\nOnce enabled, clicking Send buttons will deliver real passwords to participants. Keep it OFF until launch day."
      : "Pause password launch email sending?\n\nNo passwords will be sent to any participant.";
    if (!window.confirm(msg)) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch", {
        method: "PUT",
        headers,
        body: JSON.stringify({ sendingEnabled: nextEnabled }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not update sending status");
      }
      setSettings(data.settings);
      setNotice(
        data.settings.sendingEnabled
          ? "Sending enabled. Double-check before sending passwords."
          : "Sending paused. Nothing will be sent to participants."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function generateBulk(action: "generate_missing" | "generate_all") {
    const msg =
      action === "generate_all"
        ? "Regenerate passwords for ALL paid participants?\n\nExisting passwords will be replaced. No emails will be sent."
        : "Generate passwords for paid participants who don't have one yet?\n\nNo emails will be sent.";
    if (!window.confirm(msg)) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch/credentials", {
        method: "POST",
        headers,
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Generation failed");
      }
      setRevealed({});
      setNotice(
        `Generated ${data.updatedCount || 0} password(s) (encrypted in DB, no emails sent).`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setSaving(false);
    }
  }

  async function generateOne(orderId: string, hadPassword: boolean) {
    if (
      hadPassword &&
      !window.confirm(
        "Replace this participant's password with a new random one? (No email sent.)"
      )
    ) {
      return;
    }
    setBusyOrderId(orderId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch/credentials", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "generate_one", orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not generate password");
      }
      setRevealed((r) => ({ ...r, [orderId]: data.password }));
      setNotice("Password generated and saved (no email sent).");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function saveManualPassword(orderId: string) {
    if (manualPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusyOrderId(orderId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch/credentials", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "set_one",
          orderId,
          password: manualPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not set password");
      }
      setRevealed((r) => ({ ...r, [orderId]: manualPassword }));
      setEditingOrderId(null);
      setManualPassword("");
      setNotice("Password saved (encrypted, no email sent).");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function toggleReveal(orderId: string) {
    if (revealed[orderId]) {
      setRevealed((r) => {
        const next = { ...r };
        delete next[orderId];
        return next;
      });
      return;
    }
    setBusyOrderId(orderId);
    setError(null);
    try {
      const res = await fetch("/api/admin/password-launch/credentials", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "reveal_one", orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not reveal password");
      }
      setRevealed((r) => ({ ...r, [orderId]: data.password }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reveal failed");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function copyPassword(orderId: string) {
    try {
      let pwd = revealed[orderId];
      if (!pwd) {
        const res = await fetch("/api/admin/password-launch/credentials", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "reveal_one", orderId }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Could not fetch password");
        }
        pwd = data.password;
      }
      await navigator.clipboard.writeText(pwd);
      setNotice("Password copied to clipboard.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copy failed");
    }
  }

  async function clearPassword(orderId: string) {
    if (!window.confirm("Remove stored password for this participant?")) return;
    setBusyOrderId(orderId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/password-launch/credentials?orderId=${encodeURIComponent(orderId)}`,
        { method: "DELETE", headers }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not clear password");
      }
      setRevealed((r) => {
        const next = { ...r };
        delete next[orderId];
        return next;
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clear failed");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function sendOneWithRetry(orderId: string): Promise<{
    sent: boolean;
    sentAt: string | null;
    hasPassword: boolean;
    passwordLength: number;
    passwordUpdatedAt: string | null;
    error: string | null;
  }> {
    let lastError = "Send failed";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch("/api/admin/password-launch/send", {
          method: "POST",
          headers,
          body: JSON.stringify({
            mode: "single",
            orderId,
            confirmSend: true,
          }),
        });
        const data = await res.json().catch(() => null);
        const item = Array.isArray(data?.results) ? data.results[0] : null;
        if (res.ok && item?.sent) {
          return {
            sent: true,
            sentAt: item.sentAt || new Date().toISOString(),
            hasPassword: true,
            passwordLength: item.passwordLength || 12,
            passwordUpdatedAt: item.passwordUpdatedAt || null,
            error: null,
          };
        }
        lastError =
          item?.error ||
          data?.message ||
          data?.error ||
          `HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403 || res.status === 400) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error";
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    return {
      sent: false,
      sentAt: null,
      hasPassword: true,
      passwordLength: 0,
      passwordUpdatedAt: null,
      error: lastError,
    };
  }

  async function sendPasswords(payload: {
    mode: "single" | "bulk";
    orderId?: string;
    orderIds?: string[];
    onlyUnsent?: boolean;
    onlyFailed?: boolean;
  }) {
    if (!settings.sendingEnabled) {
      setError("Password launch sending is paused. Click Enable sending first.");
      return;
    }

    let targets: CredentialParticipant[] = [];
    if (payload.mode === "single" && payload.orderId) {
      targets = participants.filter((p) => p.orderId === payload.orderId);
    } else if (payload.orderIds?.length) {
      const wanted = new Set(payload.orderIds);
      targets = participants.filter((p) => wanted.has(p.orderId));
    } else if (payload.onlyFailed) {
      targets = participants.filter((p) => !p.sent && Boolean(p.lastError));
    } else if (payload.onlyUnsent) {
      targets = participants.filter((p) => !p.sent);
    } else {
      targets = participants;
    }

    if (!targets.length) {
      setError("No matching participants to send.");
      return;
    }

    const missingCount = targets.filter((p) => !p.hasPassword).length;
    const missingNote = missingCount
      ? `\n\n${missingCount} participant(s) don't have a password yet — strong passwords will be generated and encrypted automatically before sending.`
      : "";

    const label =
      payload.mode === "single"
        ? `Send login password email to ${targets[0]!.fullName} (${targets[0]!.email})?${missingNote}`
        : `Send login password emails to ${targets.length} paid participant(s)?\n\nEmails send one-by-one with automatic retry so every participant receives their mail without timeouts.${missingNote}`;
    if (!window.confirm(label)) return;

    setSending(true);
    setError(null);
    setNotice(null);
    let sentCount = 0;
    let failedCount = 0;
    setProgress({
      done: 0,
      total: targets.length,
      sent: 0,
      failed: 0,
      currentEmail: "",
    });

    try {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i]!;
        setProgress({
          done: i,
          total: targets.length,
          sent: sentCount,
          failed: failedCount,
          currentEmail: target.email,
        });

        const outcome = await sendOneWithRetry(target.orderId);
        if (outcome.sent) sentCount++;
        else failedCount++;

        setParticipants((prev) =>
          prev.map((row) =>
            row.orderId === target.orderId
              ? {
                  ...row,
                  hasPassword: row.hasPassword || outcome.hasPassword,
                  passwordLength: row.passwordLength || outcome.passwordLength,
                  passwordUpdatedAt:
                    row.passwordUpdatedAt || outcome.passwordUpdatedAt,
                  sent: outcome.sent,
                  sentAt: outcome.sentAt,
                  lastError: outcome.error,
                }
              : row
          )
        );

        setProgress({
          done: i + 1,
          total: targets.length,
          sent: sentCount,
          failed: failedCount,
          currentEmail: target.email,
        });
      }

      setNotice(
        `Finished ${targets.length}: ${sentCount} sent, ${failedCount} failed.`
      );
      if (failedCount > 0) {
        setError(
          `${failedCount} email(s) failed. Use "Retry failed" to resend only failed participants.`
        );
      }
      setSelected(new Set());
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSending(false);
      setProgress(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return participants.filter((p) => {
      if (filter === "ready" && !p.hasPassword) return false;
      if (filter === "missing" && p.hasPassword) return false;
      if (filter === "sent" && !p.sent) return false;
      if (filter === "pending" && p.sent) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.college.toLowerCase().includes(q)
      );
    });
  }, [participants, filter, query]);

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((p) => selected.has(p.orderId));

  function toggleSelectAll() {
    if (allVisibleSelected) {
      const next = new Set(selected);
      for (const p of filtered) next.delete(p.orderId);
      setSelected(next);
    } else {
      const next = new Set(selected);
      for (const p of filtered) next.add(p.orderId);
      setSelected(next);
    }
  }

  function toggleOne(orderId: string) {
    const next = new Set(selected);
    if (next.has(orderId)) next.delete(orderId);
    else next.add(orderId);
    setSelected(next);
  }

  const failedCount = useMemo(
    () => participants.filter((p) => !p.sent && Boolean(p.lastError)).length,
    [participants]
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className={`hold-banner ${settings.sendingEnabled ? "live" : ""}`}
        role="status"
      >
        <div>
          <strong>
            {settings.sendingEnabled
              ? "Sending is UNLOCKED — manual click only"
              : "Sending PAUSED — locked"}
          </strong>
          <span>
            {settings.sendingEnabled
              ? "Click Send to deliver login passwords to participants. Missing passwords are generated automatically."
              : "No passwords will be sent until you enable sending."}
          </span>
        </div>
        <div className="inline-actions">
          <button
            type="button"
            className="btn sm"
            disabled={
              !settings.sendingEnabled || sending || loading || summary.totalPaid === 0
            }
            onClick={() => sendPasswords({ mode: "bulk" })}
          >
            {sending && progress
              ? `Sending ${progress.done}/${progress.total}…`
              : `Send to all participants (${summary.totalPaid})`}
          </button>
          <button
            type="button"
            className={`btn sm ${settings.sendingEnabled ? "danger" : "secondary"}`}
            disabled={saving || sending}
            onClick={() => toggleSendingEnabled(!settings.sendingEnabled)}
          >
            {settings.sendingEnabled ? "Pause sending" : "Enable sending"}
          </button>
        </div>
      </div>

      {progress ? (
        <div
          className="card"
          style={{ padding: "12px 16px", background: "#f8fbfa" }}
          aria-live="polite"
        >
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
            <strong style={{ fontSize: 13 }}>
              Sending {progress.done} / {progress.total} · Sent: {progress.sent} · Failed:{" "}
              {progress.failed}
            </strong>
            <span className="muted" style={{ fontSize: 12 }}>
              {progress.currentEmail}
            </span>
          </div>
          <div
            style={{
              height: 8,
              width: "100%",
              background: "#e1ece9",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                background: "var(--ops-mint)",
                transition: "width 0.2s ease",
              }}
            />
          </div>
        </div>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="notice">{notice}</p> : null}

      <section className="card">
        <div
          className="row"
          style={{ justifyContent: "space-between", marginBottom: 12 }}
        >
          <div>
            <h2>Password launch settings &amp; email</h2>
            <p className="muted">
              Passwords are encrypted at rest (AES-256-GCM) and never sent while
              paused. Placeholders: {"{{name}}"}, {"{{username}}"},{" "}
              {"{{email}}"}, {"{{password}}"}, {"{{loginUrl}}"}.
            </p>
          </div>
          <button
            className="btn secondary"
            type="button"
            disabled={loading}
            onClick={() => loadData()}
          >
            Refresh
          </button>
        </div>

        <form onSubmit={saveSettings}>
          <div className="row">
            <div className="field" style={{ flex: 1, minWidth: 240 }}>
              <label>Email subject</label>
              <input
                required
                value={settings.subject}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, subject: e.target.value }))
                }
                placeholder="Your Portal Login Credentials"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 240 }}>
              <label>Portal login URL (optional)</label>
              <input
                value={settings.loginUrl}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, loginUrl: e.target.value }))
                }
                placeholder="https://soc-arena-web.onrender.com"
              />
            </div>
          </div>

          <div className="field">
            <label>Message body</label>
            <textarea
              required
              rows={5}
              value={settings.bodyMessage}
              onChange={(e) =>
                setSettings((s) => ({ ...s, bodyMessage: e.target.value }))
              }
              style={{ width: "100%", fontFamily: "inherit" }}
            />
          </div>

          <div className="row">
            <div className="field" style={{ flex: 2, minWidth: 220 }}>
              <label>Footer text</label>
              <input
                value={settings.footerText}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, footerText: e.target.value }))
                }
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 140 }}>
              <label>Generated password length</label>
              <input
                type="number"
                min={8}
                max={32}
                value={settings.passwordLength}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    passwordLength: Number(e.target.value) || 12,
                  }))
                }
              />
            </div>
            <div className="field" style={{ justifyContent: "flex-end" }}>
              <label>
                <input
                  type="checkbox"
                  checked={settings.includeSymbols}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      includeSymbols: e.target.checked,
                    }))
                  }
                />{" "}
                Include symbols
              </label>
            </div>
          </div>

          {settings.updatedAt ? (
            <p className="muted" style={{ marginBottom: 12 }}>
              Last updated: {new Date(settings.updatedAt).toLocaleString()}
            </p>
          ) : null}

          <div className="row">
            <button type="submit" className="btn" disabled={saving || loading}>
              {saving ? "Saving…" : "Save launch settings"}
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={saving || loading}
              onClick={() => generateBulk("generate_missing")}
            >
              Generate missing passwords
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={saving || loading}
              onClick={() => generateBulk("generate_all")}
            >
              Regenerate all passwords
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={exporting || loading || summary.totalPaid === 0}
              onClick={() => downloadCredentialsCsv()}
            >
              {exporting ? "Preparing CSV…" : "Download CSV"}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div
          className="row"
          style={{ justifyContent: "space-between", marginBottom: 12 }}
        >
          <div>
            <h2>Paid participants — launch passwords</h2>
            <p className="muted">
              Manage individual or bulk passwords before launch day. Passwords
              remain masked until you click Show.
            </p>
          </div>
          <div className="row">
            <input
              type="search"
              className="search-input"
              placeholder="Search name, email, @user"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
            >
              <option value="all">All paid</option>
              <option value="ready">Password ready</option>
              <option value="missing">Missing password</option>
              <option value="sent">Sent</option>
              <option value="pending">Not sent</option>
            </select>
            <button
              type="button"
              className="btn secondary"
              disabled={exporting || loading || summary.totalPaid === 0}
              onClick={() => downloadCredentialsCsv()}
            >
              {exporting ? "Preparing CSV…" : "Download CSV"}
            </button>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-pill">
            Paid:<strong>{summary.totalPaid}</strong>
          </div>
          <div className="stat-pill">
            Ready:<strong>{summary.withPassword}</strong>
          </div>
          <div className="stat-pill">
            Missing:<strong>{summary.missingPassword}</strong>
          </div>
          <div className="stat-pill">
            Sent:<strong>{summary.sent}</strong>
          </div>
          <div className="stat-pill">
            Pending:<strong>{summary.pending}</strong>
          </div>
          <div className="stat-pill">
            Selected:<strong>{selected.size}</strong>
          </div>
        </div>

        <div className="row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className="btn sm"
            disabled={!settings.sendingEnabled || sending || summary.totalPaid === 0}
            title={
              settings.sendingEnabled
                ? "Send passwords to all paid participants (auto-generates missing passwords)"
                : "Paused — enable sending above first"
            }
            onClick={() => sendPasswords({ mode: "bulk" })}
          >
            {settings.sendingEnabled
              ? `Send to all (${summary.totalPaid})`
              : "Send to all (paused)"}
          </button>
          <button
            type="button"
            className="btn secondary sm"
            disabled={!settings.sendingEnabled || sending || summary.pending === 0}
            title={
              settings.sendingEnabled
                ? "Send passwords to all unsent paid participants"
                : "Paused — enable sending above first"
            }
            onClick={() => sendPasswords({ mode: "bulk", onlyUnsent: true })}
          >
            {settings.sendingEnabled
              ? `Send all unsent (${summary.pending})`
              : "Send all unsent (paused)"}
          </button>
          <button
            type="button"
            className="btn secondary sm"
            disabled={!settings.sendingEnabled || sending || selected.size === 0}
            title={
              settings.sendingEnabled
                ? "Send passwords to selected participants"
                : "Paused — enable sending above first"
            }
            onClick={() =>
              sendPasswords({
                mode: "bulk",
                orderIds: Array.from(selected),
              })
            }
          >
            {settings.sendingEnabled
              ? `Send selected (${selected.size})`
              : "Send selected (paused)"}
          </button>
          {failedCount > 0 ? (
            <button
              type="button"
              className="btn danger sm"
              disabled={!settings.sendingEnabled || sending}
              onClick={() => sendPasswords({ mode: "bulk", onlyFailed: true })}
            >
              Retry failed ({failedCount})
            </button>
          ) : null}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all visible participants"
                  />
                </th>
                <th>Participant</th>
                <th>Password</th>
                <th>Mail status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const isEditing = editingOrderId === p.orderId;
                const plain = revealed[p.orderId];
                return (
                  <tr key={p.orderId}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.has(p.orderId)}
                        onChange={() => toggleOne(p.orderId)}
                        aria-label={`Select ${p.fullName}`}
                      />
                    </td>
                    <td>
                      <strong>{p.fullName}</strong>
                      {p.username ? (
                        <div className="muted">@{p.username}</div>
                      ) : null}
                      <div className="muted">{p.email}</div>
                      <div className="muted">{p.college}</div>
                    </td>
                    <td>
                      {isEditing ? (
                        <div className="inline-actions">
                          <input
                            type="text"
                            value={manualPassword}
                            onChange={(e) => setManualPassword(e.target.value)}
                            placeholder="Min 6 chars"
                            style={{
                              padding: "5px 8px",
                              borderRadius: 8,
                              border: "1px solid var(--ops-line)",
                              width: 150,
                            }}
                          />
                          <button
                            type="button"
                            className="btn sm"
                            disabled={busyOrderId === p.orderId}
                            onClick={() => saveManualPassword(p.orderId)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn secondary sm"
                            onClick={() => {
                              setEditingOrderId(null);
                              setManualPassword("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : p.hasPassword ? (
                        <div>
                          <code>
                            {plain || "•".repeat(Math.min(16, p.passwordLength || 12))}
                          </code>
                          {p.passwordUpdatedAt ? (
                            <div className="muted" style={{ fontSize: 11 }}>
                              Updated{" "}
                              {new Date(p.passwordUpdatedAt).toLocaleString()}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <span className="badge pending">Missing</span>
                      )}
                    </td>
                    <td>
                      {p.sent ? (
                        <>
                          <span className="badge paid">Sent</span>
                          {p.sentAt ? (
                            <div className="muted" style={{ fontSize: 11 }}>
                              {new Date(p.sentAt).toLocaleString()}
                            </div>
                          ) : null}
                        </>
                      ) : p.lastError ? (
                        <>
                          <span className="badge failed">Failed</span>
                          <div className="muted" style={{ fontSize: 11 }}>
                            {p.lastError}
                          </div>
                        </>
                      ) : (
                        <span className="badge pending">
                          {settings.sendingEnabled ? "Not sent" : "Paused"}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="btn secondary sm"
                          disabled={busyOrderId === p.orderId}
                          onClick={() => generateOne(p.orderId, p.hasPassword)}
                        >
                          {p.hasPassword ? "Regenerate" : "Generate"}
                        </button>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => {
                            setEditingOrderId(p.orderId);
                            setManualPassword(plain || "");
                          }}
                        >
                          Set
                        </button>
                        {p.hasPassword ? (
                          <>
                            <button
                              type="button"
                              className="btn secondary sm"
                              disabled={busyOrderId === p.orderId}
                              onClick={() => toggleReveal(p.orderId)}
                            >
                              {plain ? "Hide" : "Show"}
                            </button>
                            <button
                              type="button"
                              className="btn secondary sm"
                              onClick={() => copyPassword(p.orderId)}
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              className="btn secondary sm"
                              disabled={busyOrderId === p.orderId}
                              onClick={() => clearPassword(p.orderId)}
                            >
                              Clear
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          className="btn sm"
                          disabled={!settings.sendingEnabled || sending}
                          title={
                            p.hasPassword
                              ? "Send password email"
                              : "Will auto-generate a password and send it"
                          }
                          onClick={() =>
                            sendPasswords({
                              mode: "single",
                              orderId: p.orderId,
                            })
                          }
                        >
                          {settings.sendingEnabled
                            ? p.sent
                              ? "Resend"
                              : "Send"
                            : "Paused"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length ? (
                <tr>
                  <td colSpan={5} className="muted">
                    {loading
                      ? "Loading participants…"
                      : "No matching paid participants."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
