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
  sendingEnabled: false,
  subject: "",
  bodyMessage: "",
  loginUrl: "",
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

  async function sendPasswords(payload: {
    mode: "single" | "bulk";
    orderId?: string;
    orderIds?: string[];
    onlyUnsent?: boolean;
  }) {
    if (!settings.sendingEnabled) {
      setError("Password launch sending is paused. No emails were sent.");
      return;
    }
    const label =
      payload.mode === "single"
        ? "Send login password email to this participant?"
        : payload.orderIds?.length
          ? `Send login password emails to ${payload.orderIds.length} selected participant(s)?`
          : "Send login password emails to ALL unsent paid participants?";
    if (!window.confirm(label)) return;

    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/password-launch/send", {
        method: "POST",
        headers,
        body: JSON.stringify({ ...payload, confirmSend: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.message || data?.error || "Send failed");
      }
      setNotice(
        `Processed ${data.total}: ${data.sentCount} sent, ${data.failedCount} failed.`
      );
      setSelected(new Set());
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSending(false);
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

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className={`hold-banner ${settings.sendingEnabled ? "live" : ""}`}
        role="status"
      >
        <div>
          <strong>
            {settings.sendingEnabled
              ? "Sending is LIVE for password launch"
              : "Sending PAUSED — safe draft mode"}
          </strong>
          <span>
            {settings.sendingEnabled
              ? "Password emails will be sent only when you click a Send button."
              : "No passwords will be sent to any participant until you enable sending."}
          </span>
        </div>
        <button
          type="button"
          className={`btn sm ${settings.sendingEnabled ? "danger" : "secondary"}`}
          disabled={saving}
          onClick={() => toggleSendingEnabled(!settings.sendingEnabled)}
        >
          {settings.sendingEnabled ? "Pause sending" : "Enable sending (later)"}
        </button>
      </div>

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
                placeholder="https://arena.curiousrabit.online/login"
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
            disabled={!settings.sendingEnabled || sending || selected.size === 0}
            title={
              settings.sendingEnabled
                ? "Send passwords to selected participants"
                : "Paused — enable sending above on launch day"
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
          <button
            type="button"
            className="btn secondary sm"
            disabled={!settings.sendingEnabled || sending || summary.pending === 0}
            title={
              settings.sendingEnabled
                ? "Send passwords to all unsent participants"
                : "Paused — enable sending above on launch day"
            }
            onClick={() => sendPasswords({ mode: "bulk", onlyUnsent: true })}
          >
            {settings.sendingEnabled
              ? `Send all unsent (${summary.pending})`
              : "Send all unsent (paused)"}
          </button>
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
                          disabled={
                            !settings.sendingEnabled || sending || !p.hasPassword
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
