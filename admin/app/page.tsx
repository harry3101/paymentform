"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Payment = {
  orderId: string;
  razorpayOrderId: string | null;
  amount: number;
  status: string;
  paymentId: string | null;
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
  backgroundColor: string;
  textColor: string;
  active: boolean;
  sortOrder: number;
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

const SECRET_KEY = "admin_secret_v1";

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<"payments" | "banners">("payments");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [summary, setSummary] = useState({ total: 0, paid: 0, totalPaidAmount: 0 });
  const [statusFilter, setStatusFilter] = useState("paid");

  const [banners, setBanners] = useState<Banner[]>([]);
  const [bannerForm, setBannerForm] = useState({
    type: "early_bird" as Banner["type"],
    title: "",
    subtitle: "",
    badgeText: "",
    buttonText: "",
    backgroundColor: "#0f766e",
    textColor: "#ffffff",
    active: true,
    sortOrder: 0,
  });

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

  useEffect(() => {
    if (!authed) return;
    if (tab === "payments") void loadPayments();
    else void loadBanners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, tab, statusFilter]);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    await loadPayments(secret.trim());
  }

  async function onCreateBanner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/banners`, {
        method: "POST",
        headers,
        body: JSON.stringify(bannerForm),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not create banner");
      }
      setBannerForm({
        type: "early_bird",
        title: "",
        subtitle: "",
        badgeText: "",
        buttonText: "",
        backgroundColor: "#0f766e",
        textColor: "#ffffff",
        active: true,
        sortOrder: 0,
      });
      await loadBanners();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setLoading(false);
    }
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
    if (res.ok) await loadBanners();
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
          <p className="muted">Payments confirmation · Promo banners</p>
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
          Banners
        </button>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {tab === "payments" ? (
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
                    <td colSpan={6} className="muted">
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
            <h2>Create banner</h2>
            <p className="muted" style={{ margin: "6px 0 14px" }}>
              Early bird / after early bird / other — shows on the student form.
            </p>
            <form onSubmit={onCreateBanner}>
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
                  <option value="early_bird">Early Bird</option>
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
                  placeholder="Early bird offer ends soon"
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
                  placeholder="Register now at special fee"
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
                <label>Button / chip text</label>
                <input
                  value={bannerForm.buttonText}
                  onChange={(e) =>
                    setBannerForm((f) => ({ ...f, buttonText: e.target.value }))
                  }
                  placeholder="Limited seats"
                />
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
              <button className="btn" type="submit" disabled={loading}>
                {loading ? "Saving…" : "Create banner"}
              </button>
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
                  <div style={{ fontWeight: 800, marginTop: 4 }}>{b.title}</div>
                  {b.subtitle ? <div style={{ opacity: 0.9, fontSize: 13 }}>{b.subtitle}</div> : null}
                  <div className="row" style={{ marginTop: 10 }}>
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
