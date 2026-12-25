"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type CertSettings = {
  sendingEnabled: boolean;
  subject: string;
  bodyMessage: string;
  footerText: string;
  templateImageUrl: string;
  templateFileUrl: string;
  templateFileName: string;
  hasTemplateFile: boolean;
  updatedAt: string;
};

type CertParticipant = {
  orderId: string;
  fullName: string;
  username: string;
  email: string;
  college: string;
  courseYear: string;
  paidAt: string | null;
  certificateId: string | null;
  hasCustomFile: boolean;
  fileName: string;
  sent: boolean;
  sentAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
};

type Props = {
  secret: string;
};

const EMPTY_SETTINGS: CertSettings = {
  sendingEnabled: false,
  subject: "",
  bodyMessage: "",
  footerText: "",
  templateImageUrl: "",
  templateFileUrl: "",
  templateFileName: "",
  hasTemplateFile: false,
  updatedAt: "",
};

export default function CertificationSection({ secret }: Props) {
  const [settings, setSettings] = useState<CertSettings>(EMPTY_SETTINGS);
  const [participants, setParticipants] = useState<CertParticipant[]>([]);
  const [summary, setSummary] = useState({
    totalPaid: 0,
    withCustomFile: 0,
    sent: 0,
    pending: 0,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filter, setFilter] = useState<
    "all" | "custom" | "no_custom" | "sent" | "pending"
  >("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<{
    fullName: string;
    email: string;
    certificateId: string;
    certificateHtml: string;
    mailSubject: string;
    mailText: string;
  } | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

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
      const res = await fetch("/api/admin/certification", { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to load certification data");
      }
      setSettings(data.settings || EMPTY_SETTINGS);
      setParticipants(data.participants || []);
      setSummary(
        data.summary || { totalPaid: 0, withCustomFile: 0, sent: 0, pending: 0 }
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
      const res = await fetch("/api/admin/certification", {
        method: "PUT",
        headers,
        body: JSON.stringify({
          subject: settings.subject,
          bodyMessage: settings.bodyMessage,
          footerText: settings.footerText,
          templateImageUrl: settings.templateImageUrl,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not save certification settings");
      }
      setSettings(data.settings);
      setNotice("Certification template saved (no emails sent).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleSendingEnabled(nextEnabled: boolean) {
    const msg = nextEnabled
      ? "Enable certificate email sending?\n\nOnce enabled, clicking Send buttons will deliver real emails to participants. Keep it OFF while preparing."
      : "Pause certificate email sending?\n\nNo certificate emails will be sent to any participant.";
    if (!window.confirm(msg)) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/certification", {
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
          ? "Sending enabled. Review carefully before clicking Send."
          : "Sending paused. Nothing will be sent to participants."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function assignMissingCertIds() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/certification", {
        method: "PUT",
        headers,
        body: JSON.stringify({ assignMissingIds: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not assign certificate IDs");
      }
      setNotice(
        `Assigned ${data.assigned || 0} missing certificate IDs (no emails sent).`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAsset(
    kind: "template_image" | "template_file" | "participant_file",
    file: File | null | undefined,
    orderId?: string
  ) {
    if (!file) return;
    setUploading(kind === "participant_file" ? orderId || "file" : kind);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("file", file);
      if (orderId) fd.append("orderId", orderId);

      const res = await fetch("/api/admin/certification/upload", {
        method: "POST",
        headers: { "x-admin-secret": secret },
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Upload failed");
      }
      if (kind === "template_image") {
        setSettings((s) => ({ ...s, templateImageUrl: data.previewUrl || "" }));
        setNotice("Shared certificate image uploaded.");
      } else if (kind === "template_file") {
        setSettings((s) => ({
          ...s,
          templateFileName: data.fileName || file.name,
          hasTemplateFile: true,
          templateFileUrl: "uploaded",
        }));
        setNotice("Shared certificate file uploaded.");
      } else {
        setNotice(`Uploaded certificate for participant (${data.fileName}).`);
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  async function clearTemplateField(kind: "image" | "file") {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/certification", {
        method: "PUT",
        headers,
        body: JSON.stringify(
          kind === "image"
            ? { clearTemplateImage: true }
            : { clearTemplateFile: true }
        ),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not clear template");
      }
      setSettings(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clear failed");
    } finally {
      setSaving(false);
    }
  }

  async function openPreview(orderId: string) {
    setPreviewLoadingId(orderId);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/certification/preview?orderId=${encodeURIComponent(orderId)}`,
        { headers }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not load preview");
      }
      setPreview({
        fullName: data.fullName,
        email: data.email,
        certificateId: data.certificateId,
        certificateHtml: data.certificateHtml,
        mailSubject: data.mailSubject,
        mailText: data.mailText,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setPreviewLoadingId(null);
    }
  }

  async function clearParticipantFile(orderId: string) {
    if (!window.confirm("Remove this participant's custom certificate file?")) {
      return;
    }
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/certification/upload?orderId=${encodeURIComponent(orderId)}`,
        { method: "DELETE", headers }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not clear file");
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clear failed");
    }
  }

  async function sendCertificates(payload: {
    mode: "single" | "bulk";
    orderId?: string;
    orderIds?: string[];
    onlyUnsent?: boolean;
  }) {
    if (!settings.sendingEnabled) {
      setError("Certification sending is paused. No emails were sent.");
      return;
    }
    const label =
      payload.mode === "single"
        ? "Send certificate email to this participant?"
        : payload.orderIds?.length
          ? `Send certificate emails to ${payload.orderIds.length} selected participant(s)?`
          : "Send certificate emails to ALL unsent paid participants?";
    if (!window.confirm(label)) return;

    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/certification/send", {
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
      if (filter === "custom" && !p.hasCustomFile) return false;
      if (filter === "no_custom" && p.hasCustomFile) return false;
      if (filter === "sent" && !p.sent) return false;
      if (filter === "pending" && p.sent) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.college.toLowerCase().includes(q) ||
        (p.certificateId || "").toLowerCase().includes(q)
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
              ? "Sending is LIVE for certificates"
              : "Sending PAUSED — safe draft mode"}
          </strong>
          <span>
            {settings.sendingEnabled
              ? "Emails will be sent only when you click a Send button."
              : "No certificate emails will be sent to any participant until you enable sending."}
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
            <h2>Certification template &amp; email</h2>
            <p className="muted">
              Prepare the certificate email and shared template file/image.
              Placeholders: {"{{name}}"}, {"{{username}}"}, {"{{college}}"},{" "}
              {"{{certificateId}}"}.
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
          <div className="field">
            <label>Email subject</label>
            <input
              required
              value={settings.subject}
              onChange={(e) =>
                setSettings((s) => ({ ...s, subject: e.target.value }))
              }
              placeholder="Your Certificate — SOC Arena"
            />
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
          <div className="field">
            <label>Footer text</label>
            <input
              value={settings.footerText}
              onChange={(e) =>
                setSettings((s) => ({ ...s, footerText: e.target.value }))
              }
            />
          </div>

          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="field" style={{ flex: 1, minWidth: 260 }}>
              <label>Shared template image (optional preview/banner)</label>
              <input
                value={
                  settings.templateImageUrl.startsWith("data:")
                    ? "(uploaded image)"
                    : settings.templateImageUrl
                }
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    templateImageUrl: e.target.value,
                  }))
                }
                placeholder="https://... or upload below"
                readOnly={settings.templateImageUrl.startsWith("data:")}
              />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ marginTop: 6 }}
                onChange={(e) =>
                  uploadAsset("template_image", e.target.files?.[0])
                }
              />
              {settings.templateImageUrl ? (
                <div style={{ marginTop: 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={settings.templateImageUrl}
                    alt="Certificate template preview"
                    style={{
                      maxWidth: 260,
                      borderRadius: 10,
                      border: "1px solid var(--ops-line)",
                      display: "block",
                    }}
                  />
                  <button
                    type="button"
                    className="btn secondary sm"
                    style={{ marginTop: 6 }}
                    onClick={() => clearTemplateField("image")}
                  >
                    Clear image
                  </button>
                </div>
              ) : null}
            </div>

            <div className="field" style={{ flex: 1, minWidth: 260 }}>
              <label>Shared certificate attachment (PDF / image, max 4MB)</label>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) =>
                  uploadAsset("template_file", e.target.files?.[0])
                }
              />
              {settings.hasTemplateFile ? (
                <p className="muted" style={{ marginTop: 8 }}>
                  Attached:{" "}
                  <strong>{settings.templateFileName || "template file"}</strong>
                  {" · "}
                  <button
                    type="button"
                    className="btn secondary sm"
                    onClick={() => clearTemplateField("file")}
                  >
                    Clear file
                  </button>
                </p>
              ) : (
                <p className="muted" style={{ marginTop: 8 }}>
                  Used for participants who do not have a custom file uploaded.
                </p>
              )}
            </div>
          </div>

          {settings.updatedAt ? (
            <p className="muted" style={{ marginBottom: 12 }}>
              Last updated: {new Date(settings.updatedAt).toLocaleString()}
            </p>
          ) : null}

          <div className="row">
            <button
              type="submit"
              className="btn"
              disabled={saving || uploading !== null || loading}
            >
              {saving
                ? "Saving…"
                : uploading
                  ? "Uploading…"
                  : "Save certification template"}
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={saving || loading}
              onClick={() => assignMissingCertIds()}
            >
              Assign missing certificate IDs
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
            <h2>Paid participants — certificates</h2>
            <p className="muted">
              Upload per-student certificates (optional). Per-student files
              override the shared template file when sending.
            </p>
          </div>
          <div className="row">
            <input
              type="search"
              className="search-input"
              placeholder="Search name, email, @user, cert ID"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
            >
              <option value="all">All paid</option>
              <option value="custom">Custom file attached</option>
              <option value="no_custom">No custom file</option>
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
            Custom files:<strong>{summary.withCustomFile}</strong>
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
                ? "Send certificates to selected participants"
                : "Paused — enable sending above when ready"
            }
            onClick={() =>
              sendCertificates({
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
                ? "Send certificates to all unsent participants"
                : "Paused — enable sending above when ready"
            }
            onClick={() => sendCertificates({ mode: "bulk", onlyUnsent: true })}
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
                <th>Certificate ID</th>
                <th>File</th>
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
                    <strong>{p.fullName}</strong>
                    {p.username ? (
                      <div className="muted">@{p.username}</div>
                    ) : null}
                    <div className="muted">{p.email}</div>
                    <div className="muted">{p.college}</div>
                  </td>
                  <td>
                    <code>{p.certificateId || "—"}</code>
                  </td>
                  <td>
                    {p.hasCustomFile ? (
                      <div>
                        <span className="badge paid">Custom</span>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {p.fileName}
                        </div>
                      </div>
                    ) : settings.hasTemplateFile ? (
                      <span className="muted">Uses shared template</span>
                    ) : (
                      <span className="muted">No file</span>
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
                        disabled={previewLoadingId === p.orderId}
                        onClick={() => openPreview(p.orderId)}
                      >
                        {previewLoadingId === p.orderId ? "Loading…" : "Preview"}
                      </button>
                      <label className="btn secondary sm" style={{ cursor: "pointer" }}>
                        {uploading === p.orderId
                          ? "Uploading…"
                          : p.hasCustomFile
                            ? "Replace file"
                            : "Upload file"}
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                          style={{ display: "none" }}
                          onChange={(e) =>
                            uploadAsset(
                              "participant_file",
                              e.target.files?.[0],
                              p.orderId
                            )
                          }
                        />
                      </label>
                      {p.hasCustomFile ? (
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => clearParticipantFile(p.orderId)}
                        >
                          Clear file
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn sm"
                        disabled={!settings.sendingEnabled || sending}
                        onClick={() =>
                          sendCertificates({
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
              ))}
              {!filtered.length ? (
                <tr>
                  <td colSpan={6} className="muted">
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

      {preview ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Certificate preview for ${preview.fullName}`}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(18, 38, 44, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setPreview(null)}
        >
          <div
            className="card"
            style={{
              maxWidth: 960,
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="row"
              style={{ justifyContent: "space-between", marginBottom: 12 }}
            >
              <div>
                <h3>
                  Preview: {preview.fullName} ({preview.certificateId})
                </h3>
                <p className="muted">
                  Auto-fetched for {preview.email} — no email sent.
                </p>
              </div>
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => setPreview(null)}
              >
                Close
              </button>
            </div>

            <div
              style={{
                width: "100%",
                aspectRatio: "1123 / 794",
                border: "1px solid var(--ops-line)",
                borderRadius: 10,
                overflow: "hidden",
                background: "#063D2E",
              }}
            >
              <iframe
                title={`Certificate preview for ${preview.fullName}`}
                srcDoc={preview.certificateHtml}
                style={{
                  width: 1123,
                  height: 794,
                  border: 0,
                  transformOrigin: "top left",
                  transform: "scale(0.8)",
                }}
              />
            </div>

            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 10,
                background: "#f8fbfa",
                border: "1px solid var(--ops-line)",
              }}
            >
              <div style={{ fontSize: 13, marginBottom: 6 }}>
                <strong>Mail subject:</strong> {preview.mailSubject}
              </div>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: "pre-wrap",
                  fontFamily: "inherit",
                  fontSize: 13,
                  color: "#334d54",
                }}
              >
                {preview.mailText}
              </pre>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
