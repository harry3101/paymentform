"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Payment = {
  orderId: string;
  razorpayOrderId: string | null;
  amount: number;
  status: string;
  paymentId: string | null;
  couponCode?: string | null;
  discountPercent?: number;
  student: {
    fullName: string;
    email: string;
    phone: string;
    college: string;
    courseYear: string;
    notes: string;
  };
  createdAt: string;
  paidAt: string | null;
};

type Banner = {
  id: string;
  type: "early_bird" | "after_early_bird" | "other";
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  uiHeadline: string;
  uiBody: string;
  closesAt: string | null;
  showTimer: boolean;
  couponCode: string;
  discountPercent: number;
  backgroundColor: string;
  textColor: string;
  active: boolean;
  sortOrder: number;
};

type BannerFormState = {
  type: Banner["type"];
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  uiHeadline: string;
  uiBody: string;
  closesAtLocal: string;
  showTimer: boolean;
  couponCode: string;
  discountPercent: number;
  backgroundColor: string;
  textColor: string;
  active: boolean;
  sortOrder: number;
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

const SECRET_KEY = "admin_secret_v1";

const EMPTY_FORM: BannerFormState = {
  type: "early_bird",
  title: "",
  subtitle: "",
  badgeText: "",
  buttonText: "",
  uiHeadline: "",
  uiBody: "",
  closesAtLocal: "",
  showTimer: true,
  couponCode: "",
  discountPercent: 0,
  backgroundColor: "#6a1b9a",
  textColor: "#ffffff",
  active: true,
  sortOrder: 0,
};

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function bannerToForm(b: Banner): BannerFormState {
  return {
    type: b.type,
    title: b.title || "",
    subtitle: b.subtitle || "",
    badgeText: b.badgeText || "",
    buttonText: b.buttonText || "",
    uiHeadline: b.uiHeadline || "",
    uiBody: b.uiBody || "",
    closesAtLocal: toLocalInput(b.closesAt),
    showTimer: b.showTimer !== false,
    couponCode: b.couponCode || "",
    discountPercent: b.discountPercent || 0,
    backgroundColor: b.backgroundColor || "#6a1b9a",
    textColor: b.textColor || "#ffffff",
    active: b.active !== false,
    sortOrder: b.sortOrder || 0,
  };
}

function formPayload(form: BannerFormState) {
  return {
    type: form.type,
    title: form.title,
    subtitle: form.subtitle,
    badgeText: form.badgeText,
    buttonText: form.buttonText,
    uiHeadline: form.uiHeadline,
    uiBody: form.uiBody,
    closesAt: form.closesAtLocal
      ? new Date(form.closesAtLocal).toISOString()
      : null,
    showTimer: form.showTimer,
    couponCode: form.couponCode,
    discountPercent: form.discountPercent,
    backgroundColor: form.backgroundColor,
    textColor: form.textColor,
    active: form.active,
    sortOrder: form.sortOrder,
  };
}

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<"payments" | "banners" | "legal">("payments");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [summary, setSummary] = useState({ total: 0, paid: 0, totalPaidAmount: 0 });
  const [statusFilter, setStatusFilter] = useState("paid");

  const [banners, setBanners] = useState<Banner[]>([]);
  const [bannerForm, setBannerForm] = useState<BannerFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [legalKey, setLegalKey] = useState<"privacy" | "cookies">("privacy");
  const [legalTitle, setLegalTitle] = useState("");
  const [legalBody, setLegalBody] = useState("");
  const [legalUpdatedAt, setLegalUpdatedAt] = useState("");
  const [legalSaving, setLegalSaving] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(SECRET_KEY);
    if (saved) {
      setSecret(saved);
      setAuthed(true);
    }
  }, []);

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-admin-secret": secret,
    }),
    [secret]
  );

  async function loadPayments(nextSecret = secret) {
    setLoading(true);
    setError(null);
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`${API_BASE}/api/admin/payments${q}`, {
        headers: { "x-admin-secret": nextSecret },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load payments");
      }
      setPayments(data.payments || []);
      setSummary(data.summary || { total: 0, paid: 0, totalPaidAmount: 0 });
      setAuthed(true);
      localStorage.setItem(SECRET_KEY, nextSecret);
    } catch (err) {
      setAuthed(false);
      setError(err instanceof Error ? err.message : "Auth failed");
    } finally {
      setLoading(false);
    }
  }

  async function loadBanners() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/banners`, { headers });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load banners");
      }
      setBanners(data.banners || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load banners");
    } finally {
      setLoading(false);
    }
  }

  async function loadLegal(key = legalKey) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/legal`, { headers });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load legal docs");
      }
      const doc = data.docs?.[key];
      if (!doc) throw new Error("Document missing");
      setLegalTitle(doc.title || "");
      setLegalBody(doc.body || "");
      setLegalUpdatedAt(doc.updatedAt || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load legal");
    } finally {
      setLoading(false);
    }
  }

  async function saveLegal(e: FormEvent) {
    e.preventDefault();
    setLegalSaving(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/legal`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          key: legalKey,
          title: legalTitle,
          body: legalBody,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not save");
      }
      setLegalUpdatedAt(data.doc?.updatedAt || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setLegalSaving(false);
    }
  }

  useEffect(() => {
    if (!authed) return;
    if (tab === "payments") void loadPayments();
    else if (tab === "banners") void loadBanners();
    else void loadLegal(legalKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, tab, statusFilter, legalKey]);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    await loadPayments(secret.trim());
  }

  async function onSaveBanner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = formPayload(bannerForm);
      const res = await fetch(`${API_BASE}/api/admin/banners`, {
        method: editingId ? "PATCH" : "POST",
        headers,
        body: JSON.stringify(
          editingId ? { id: editingId, ...payload } : payload
        ),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not save banner");
      }
      setBannerForm(EMPTY_FORM);
      setEditingId(null);
      await loadBanners();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setLoading(false);
    }
  }

  function startEdit(banner: Banner) {
    setEditingId(banner.id);
    setBannerForm(bannerToForm(banner));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setBannerForm(EMPTY_FORM);
  }

  async function toggleBanner(banner: Banner) {
    const res = await fetch(`${API_BASE}/api/admin/banners`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ id: banner.id, active: !banner.active }),
    });
    if (res.ok) await loadBanners();
  }

  async function removeBanner(id: string) {
    if (!confirm("Delete this banner?")) return;
    const res = await fetch(
      `${API_BASE}/api/admin/banners?id=${encodeURIComponent(id)}`,
      { method: "DELETE", headers }
    );
    if (res.ok) {
      if (editingId === id) cancelEdit();
      await loadBanners();
    }
  }

  if (!authed) {
    return (
      <main className="container" style={{ maxWidth: 480 }}>
        <div className="card">
          <h1>Admin login</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            Enter the admin secret from the main app <code>.env</code> (
            <code>ADMIN_SECRET</code>).
          </p>
          <form onSubmit={onLogin} style={{ marginTop: 18 }}>
            <div className="field">
              <label htmlFor="secret">Admin secret</label>
              <input
                id="secret"
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="ADMIN_SECRET"
                required
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="btn" type="submit" disabled={loading}>
              {loading ? "Checking…" : "Open admin"}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 14 }}>
            API: {API_BASE}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="container">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <div>
          <h1>Admin panel</h1>
          <p className="muted">
            Payments · Banners · Privacy &amp; Cookies
          </p>
        </div>
        <div className="row">
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              localStorage.removeItem(SECRET_KEY);
              setAuthed(false);
            }}
          >
            Log out
          </button>
        </div>
      </div>

      <div className="tabs row" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={tab === "payments" ? "active" : ""}
          onClick={() => setTab("payments")}
        >
          Payments
        </button>
        <button
          type="button"
          className={tab === "banners" ? "active" : ""}
          onClick={() => setTab("banners")}
        >
          Banners / Offers
        </button>
        <button
          type="button"
          className={tab === "legal" ? "active" : ""}
          onClick={() => setTab("legal")}
        >
          Privacy / Cookies
        </button>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {tab === "legal" ? (
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <div>
              <h2>Legal pages</h2>
              <p className="muted">
                Edits appear on /privacy and /cookies for visitors.
              </p>
            </div>
            <div className="row">
              <select
                value={legalKey}
                onChange={(e) =>
                  setLegalKey(e.target.value as "privacy" | "cookies")
                }
              >
                <option value="privacy">Privacy Policy</option>
                <option value="cookies">Cookies Policy</option>
              </select>
              <button
                className="btn secondary"
                type="button"
                onClick={() => loadLegal(legalKey)}
              >
                Refresh
              </button>
            </div>
          </div>
          <form onSubmit={saveLegal}>
            <div className="field">
              <label>Title</label>
              <input
                value={legalTitle}
                onChange={(e) => setLegalTitle(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Body (blank line = new paragraph; short lines = headings)</label>
              <textarea
                rows={18}
                value={legalBody}
                onChange={(e) => setLegalBody(e.target.value)}
                required
                style={{ width: "100%", fontFamily: "inherit" }}
              />
            </div>
            {legalUpdatedAt ? (
              <p className="muted" style={{ marginBottom: 12 }}>
                Last updated: {new Date(legalUpdatedAt).toLocaleString()}
              </p>
            ) : null}
            <button className="btn" type="submit" disabled={legalSaving || loading}>
              {legalSaving ? "Saving…" : "Save legal page"}
            </button>
          </form>
        </section>
      ) : tab === "payments" ? (
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <div>
              <h2>Payment confirmations</h2>
              <p className="muted">
                Paid: {summary.paid} · Total records: {summary.total} · Collected: ₹
                {summary.totalPaidAmount}
              </p>
            </div>
            <div className="row">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="paid">Paid only</option>
                <option value="">All</option>
                <option value="created">Created</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
              <button className="btn secondary" type="button" onClick={() => loadPayments()}>
                Refresh
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>College</th>
                  <th>Amount</th>
                  <th>Coupon</th>
                  <th>Status</th>
                  <th>Payment ID</th>
                  <th>Paid at</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.orderId}>
                    <td>
                      <strong>{p.student.fullName}</strong>
                      <div className="muted">{p.student.email}</div>
                      <div className="muted">{p.student.phone}</div>
                    </td>
                    <td>
                      {p.student.college}
                      <div className="muted">{p.student.courseYear}</div>
                    </td>
                    <td>₹{p.amount}</td>
                    <td>
                      {p.couponCode ? (
                        <>
                          <code>{p.couponCode}</code>
                          {p.discountPercent ? (
                            <div className="muted">{p.discountPercent}% off</div>
                          ) : null}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className={`badge ${p.status === "paid" ? "paid" : p.status === "failed" ? "failed" : "pending"}`}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <code>{p.paymentId || "—"}</code>
                    </td>
                    <td>{p.paidAt ? new Date(p.paidAt).toLocaleString() : "—"}</td>
                  </tr>
                ))}
                {!payments.length ? (
                  <tr>
                    <td colSpan={7} className="muted">
                      No payments yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="grid-2">
          <div className="card">
            <h2>{editingId ? "Edit banner / offer" : "Create banner / offer"}</h2>
            <p className="muted" style={{ margin: "6px 0 14px" }}>
              Early bird timer, frontend copy, closing date, and coupon discount
              are all controlled here.
            </p>
            <form onSubmit={onSaveBanner}>
              <div className="field">
                <label>Type</label>
                <select
                  value={bannerForm.type}
                  onChange={(e) =>
                    setBannerForm((f) => ({
                      ...f,
                      type: e.target.value as Banner["type"],
                    }))
                  }
                >
                  <option value="early_bird">Early Bird (landing timer)</option>
                  <option value="after_early_bird">After Early Bird</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="field">
                <label>Title *</label>
                <input
                  required
                  value={bannerForm.title}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="Early bird registration"
                />
              </div>
              <div className="field">
                <label>Subtitle</label>
                <textarea
                  rows={2}
                  value={bannerForm.subtitle}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, subtitle: e.target.value }))
                  }
                  placeholder="Limited seats at early fee"
                />
              </div>
              <div className="field">
                <label>UI headline (frontend)</label>
                <input
                  value={bannerForm.uiHeadline}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, uiHeadline: e.target.value }))
                  }
                  placeholder="Overrides title on landing / register"
                />
              </div>
              <div className="field">
                <label>UI body text (frontend)</label>
                <textarea
                  rows={2}
                  value={bannerForm.uiBody}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, uiBody: e.target.value }))
                  }
                  placeholder="Supporting copy shown under the headline"
                />
              </div>
              <div className="field">
                <label>Badge text</label>
                <input
                  value={bannerForm.badgeText}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, badgeText: e.target.value }))
                  }
                  placeholder="Early Bird"
                />
              </div>
              <div className="field">
                <label>CTA / chip text</label>
                <input
                  value={bannerForm.buttonText}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, buttonText: e.target.value }))
                  }
                  placeholder="Register now"
                />
              </div>
              <div className="field">
                <label>Closing date &amp; time</label>
                <input
                  type="datetime-local"
                  value={bannerForm.closesAtLocal}
                  onChange={(e) =>
                    setBannerForm((f) => ({
                      ...f,
                      closesAtLocal: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>
                  <input
                    type="checkbox"
                    checked={bannerForm.showTimer}
                    onChange={(e) =>
                      setBannerForm((f) => ({
                        ...f,
                        showTimer: e.target.checked,
                      }))
                    }
                  />{" "}
                  Show countdown timer on frontend
                </label>
              </div>
              <div className="row">
                <div className="field" style={{ flex: 1 }}>
                  <label>Coupon code</label>
                  <input
                    value={bannerForm.couponCode}
                    onChange={(e) =>
                      setBannerForm((f) => ({
                        ...f,
                        couponCode: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="EARLY50"
                    style={{ textTransform: "uppercase" }}
                  />
                </div>
                <div className="field" style={{ flex: 1 }}>
                  <label>Discount %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={bannerForm.discountPercent}
                    onChange={(e) =>
                      setBannerForm((f) => ({
                        ...f,
                        discountPercent: Number(e.target.value) || 0,
                      }))
                    }
                    placeholder="20"
                  />
                </div>
              </div>
              <div className="row">
                <div className="field" style={{ flex: 1 }}>
                  <label>Background</label>
                  <input
                    type="color"
                    value={bannerForm.backgroundColor}
                    onChange={(e) =>
                      setBannerForm((f) => ({
                        ...f,
                        backgroundColor: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="field" style={{ flex: 1 }}>
                  <label>Text color</label>
                  <input
                    type="color"
                    value={bannerForm.textColor}
                    onChange={(e) =>
                      setBannerForm((f) => ({
                        ...f,
                        textColor: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
              <div className="field">
                <label>
                  <input
                    type="checkbox"
                    checked={bannerForm.active}
                    onChange={(e) =>
                      setBannerForm((f) => ({ ...f, active: e.target.checked }))
                    }
                  />{" "}
                  Active (show on frontend)
                </label>
              </div>
              <div className="row">
                <button className="btn" type="submit" disabled={loading}>
                  {loading
                    ? "Saving…"
                    : editingId
                      ? "Update banner"
                      : "Create banner"}
                </button>
                {editingId ? (
                  <button
                    className="btn secondary"
                    type="button"
                    onClick={cancelEdit}
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
            </form>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2>Existing banners</h2>
              <button className="btn secondary" type="button" onClick={() => loadBanners()}>
                Refresh
              </button>
            </div>
            <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
              {banners.map((b) => (
                <div
                  key={b.id}
                  style={{
                    border: "1px solid var(--line)",
                    borderRadius: 12,
                    padding: 12,
                    background: b.backgroundColor,
                    color: b.textColor,
                  }}
                >
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <strong>{b.badgeText || b.type}</strong>
                    <span className="muted" style={{ color: "inherit", opacity: 0.85 }}>
                      {b.active ? "Active" : "Hidden"}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, marginTop: 4 }}>
                    {b.uiHeadline || b.title}
                  </div>
                  {(b.uiBody || b.subtitle) ? (
                    <div style={{ opacity: 0.9, fontSize: 13 }}>
                      {b.uiBody || b.subtitle}
                    </div>
                  ) : null}
                  {b.closesAt ? (
                    <div style={{ marginTop: 6, fontSize: 12, opacity: 0.9 }}>
                      Closes: {new Date(b.closesAt).toLocaleString()}
                      {b.showTimer ? " · timer on" : ""}
                    </div>
                  ) : null}
                  {b.couponCode ? (
                    <div style={{ marginTop: 6, fontSize: 12 }}>
                      Coupon <code>{b.couponCode}</code> · {b.discountPercent}% off
                    </div>
                  ) : null}
                  <div className="row" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => startEdit(b)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => toggleBanner(b)}
                    >
                      {b.active ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => removeBanner(b.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {!banners.length ? (
                <p className="muted">No banners yet. Create one on the left.</p>
              ) : null}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
