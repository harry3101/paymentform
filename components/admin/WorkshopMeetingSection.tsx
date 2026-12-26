"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type MeetingSettings = {
  subject: string;
  bodyMessage: string;
  meetingLink: string;
  meetingPassword: string;
  timings: string;
  platform: string;
  footerText: string;
  updatedAt: string;
};

type MeetingParticipant = {
  orderId: string;
  participantId: string;
  fullName: string;
  username: string;
  email: string;
  college: string;
  courseYear: string;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
};

type Props = {
  secret: string;
};

const EMPTY_SETTINGS: MeetingSettings = {
  subject: "",
  bodyMessage: "",
  meetingLink: "",
  meetingPassword: "",
  timings: "1:30 - 3:30 PM",
  platform: "Meet Hour",
  footerText: "— Curious Rabit Team",
  updatedAt: "",
};

export default function WorkshopMeetingSection({ secret }: Props) {
  const [settings, setSettings] = useState<MeetingSettings>(EMPTY_SETTINGS);
  const [participants, setParticipants] = useState<MeetingParticipant[]>([]);
  const [summary, setSummary] = useState({ totalPaid: 0, sent: 0, pending: 0 });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [testEmail, setTestEmail] = useState("harshpathak657@gmail.com");
  const [showPassword, setShowPassword] = useState(false);
  const [filter, setFilter] = useState<"all" | "sent" | "pending">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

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
      const res = await fetch("/api/admin/workshop-meeting", { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to load workshop meeting data");
      }
      setSettings(data.settings || EMPTY_SETTINGS);
      setParticipants(data.participants || []);
      setSummary(data.summary || { totalPaid: 0, sent: 0, pending: 0 });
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
      const res = await fetch("/api/admin/workshop-meeting", {
        method: "PUT",
        headers,
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not save meeting details");
      }
      setSettings(data.settings);
      setNotice("Meeting details saved (no emails were sent automatically).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function sendTestMail() {
    const email = testEmail.trim();
    if (!email || !email.includes("@")) {
      setError("Enter a valid test email address.");
      return;
    }
    if (!window.confirm(`Send a single test workshop meeting email to ${email}?`)) {
      return;
    }
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/workshop-meeting/send", {
        method: "POST",
        headers,
        body: JSON.stringify({ mode: "test", testEmail: email }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.message || data?.error || "Test mail failed");
      }
      setNotice(
        `Test meeting mail sent to ${data.to} (Name: ${data.fullName}, Username: ${data.username ? `@${data.username}` : "—"}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test mail failed");
    } finally {
      setSending(false);
    }
  }

  async function sendInvitations(payload: {
    mode: "single" | "bulk";
    orderId?: string;
    orderIds?: string[];
    onlyUnsent?: boolean;
  }) {
    const confirmMessage =
      payload.mode === "single"
        ? "Send workshop meeting invitation to this participant?"
        : payload.orderIds?.length
          ? `Send workshop meeting invitations to ${payload.orderIds.length} selected participant(s)?`
          : payload.onlyUnsent
            ? `Send workshop meeting invitations to all ${summary.pending} unsent paid participant(s)?`
            : `Send workshop meeting invitations to ALL ${summary.totalPaid} paid participants now?\n\nEach mail includes their Name, Username, Meeting Link, Password, Timings, Platform, and join-with-username reminder.`;

    if (!window.confirm(confirmMessage)) return;

    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/workshop-meeting/send", {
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
      if (filter === "sent" && !p.sent) return false;
      if (filter === "pending" && p.sent) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.participantId.toLowerCase().includes(q) ||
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
      <div className="hold-banner" role="status">
        <div>
          <strong>Manual send only — nothing sends automatically</strong>
          <span>
            Saving settings never sends emails. Invitations are delivered only
            when you explicitly click a Send button below.
          </span>
        </div>
        <button
          type="button"
          className="btn"
          disabled={sending || loading || summary.totalPaid === 0}
          onClick={() => sendInvitations({ mode: "bulk" })}
        >
          {sending
            ? "Sending…"
            : `Send to all participants (${summary.totalPaid})`}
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
            <h2>Workshop meeting invitation</h2>
            <p className="muted">
              Each mail automatically includes the participant&apos;s{" "}
              <strong>Name</strong>, registration <strong>Username</strong>,
              meeting link, password, timings, platform, and the reminder to
              join with their registered username (no participant ID).
              Placeholders: {"{{name}}"}, {"{{username}}"}, {"{{meetingLink}}"},{" "}
              {"{{meetingPassword}}"}, {"{{timings}}"}, {"{{platform}}"}.
            </p>
          </div>
          <button
            type="button"
            className="btn secondary"
            disabled={loading}
            onClick={() => loadData()}
          >
            Refresh
          </button>
        </div>

        <form onSubmit={saveSettings}>
          <div className="field">
            <label>Email subject</label>
            <input
              required
              value={settings.subject}
              onChange={(e) =>
                setSettings((s) => ({ ...s, subject: e.target.value }))
              }
            />
          </div>

          <div className="row">
            <div className="field" style={{ flex: 2, minWidth: 260 }}>
              <label>Meeting link (URL)</label>
              <input
                required
                value={settings.meetingLink}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, meetingLink: e.target.value }))
                }
                placeholder="https://meethour.io/..."
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 200 }}>
              <label>Meeting password</label>
              <div className="inline-actions" style={{ flexWrap: "nowrap" }}>
                <input
                  style={{ flex: 1 }}
                  type={showPassword ? "text" : "password"}
                  value={settings.meetingPassword}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      meetingPassword: e.target.value,
                    }))
                  }
                  placeholder="Enter meeting password"
                />
                <button
                  type="button"
                  className="btn secondary sm"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          </div>

          <div className="row">
            <div className="field" style={{ flex: 1, minWidth: 200 }}>
              <label>Timings</label>
              <input
                required
                value={settings.timings}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, timings: e.target.value }))
                }
                placeholder="1:30 - 3:30 PM"
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 200 }}>
              <label>Platform</label>
              <input
                required
                value={settings.platform}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, platform: e.target.value }))
                }
                placeholder="Meet Hour"
              />
            </div>
          </div>

          <div className="field">
            <label>Message body</label>
            <textarea
              required
              rows={7}
              value={settings.bodyMessage}
              onChange={(e) =>
                setSettings((s) => ({ ...s, bodyMessage: e.target.value }))
              }
              style={{ width: "100%", fontFamily: "inherit" }}
            />
          </div>

          <div className="field">
            <label>Footer text</label>
            <input
              value={settings.footerText}
              onChange={(e) =>
                setSettings((s) => ({ ...s, footerText: e.target.value }))
              }
            />
          </div>

          {settings.updatedAt ? (
            <p className="muted" style={{ marginBottom: 12 }}>
              Last updated: {new Date(settings.updatedAt).toLocaleString()}
            </p>
          ) : null}

          <div className="row" style={{ justifyContent: "space-between" }}>
            <button type="submit" className="btn" disabled={saving || loading}>
              {saving ? "Saving…" : "Save meeting details"}
            </button>

            <div className="row">
              <input
                type="email"
                className="search-input"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="test@example.com"
                aria-label="Test email recipient"
              />
              <button
                type="button"
                className="btn secondary"
                disabled={sending || loading}
                onClick={() => sendTestMail()}
              >
                {sending ? "Sending…" : "Send test mail"}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="card">
        <div
          className="row"
          style={{ justifyContent: "space-between", marginBottom: 12 }}
        >
          <div>
            <h2>Paid participants — workshop invite status</h2>
            <p className="muted">
              Send to everyone with one click, send only unsent, or send
              individually.
            </p>
          </div>
          <div className="row">
            <input
              type="search"
              className="search-input"
              placeholder="Search name, ID, email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
            >
              <option value="all">All paid</option>
              <option value="pending">Not sent</option>
              <option value="sent">Sent</option>
            </select>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-pill">
            Paid:<strong>{summary.totalPaid}</strong>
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
            disabled={sending || summary.totalPaid === 0}
            onClick={() => sendInvitations({ mode: "bulk" })}
          >
            Send to all participants ({summary.totalPaid})
          </button>
          <button
            type="button"
            className="btn secondary sm"
            disabled={sending || summary.pending === 0}
            onClick={() => sendInvitations({ mode: "bulk", onlyUnsent: true })}
          >
            Send all unsent ({summary.pending})
          </button>
          <button
            type="button"
            className="btn secondary sm"
            disabled={sending || selected.size === 0}
            onClick={() =>
              sendInvitations({
                mode: "bulk",
                orderIds: Array.from(selected),
              })
            }
          >
            Send selected ({selected.size})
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
                <th>Participant ID</th>
                <th>Participant</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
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
                    <code style={{ fontWeight: 800, letterSpacing: "0.04em" }}>
                      {p.participantId || "—"}
                    </code>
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
                      <span className="badge pending">Not sent</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn secondary sm"
                      disabled={sending}
                      onClick={() =>
                        sendInvitations({ mode: "single", orderId: p.orderId })
                      }
                    >
                      {p.sent ? "Resend" : "Send"}
                    </button>
                  </td>
                </tr>
              ))}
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
