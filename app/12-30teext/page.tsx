"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import CertificationSection from "@/components/admin/CertificationSection";
import PasswordLaunchSection from "@/components/admin/PasswordLaunchSection";
import WorkshopMeetingSection from "@/components/admin/WorkshopMeetingSection";

type Payment = {
  participantId?: string;
  orderId: string;
  razorpayOrderId: string | null;
  amount: number;
  status: string;
  paymentId: string | null;
  couponCode?: string | null;
  discountPercent?: number;
  submitted?: boolean;
  confirmationEmailSent?: boolean;
  confirmationEmailSentAt?: string | null;
  confirmationEmailError?: string | null;
  student: {
    fullName: string;
    username?: string;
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

const SECRET_KEY = "ops_secret_v1";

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

export default function OpsPage() {
  const [secret, setSecret] = useState("");
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<
    | "payments"
    | "banners"
    | "legal"
    | "email"
    | "workshop"
    | "certification"
    | "password_launch"
  >("payments");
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

  const [emailForm, setEmailForm] = useState({
    subject: "",
    thankYouMessage: "",
    showPaymentReceipt: true,
    receiptTitle: "Payment receipt",
    whatsappUrl: "",
    whatsappLabel: "",
    extraLinkUrl: "",
    extraLinkLabel: "",
    footerText: "",
    imageUrl: "",
    fileUrl: "",
    fileName: "",
    updatedAt: "",
  });
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailUploading, setEmailUploading] = useState(false);
  const [mailingOrderId, setMailingOrderId] = useState<string | null>(null);
  const [actionOrderId, setActionOrderId] = useState<string | null>(null);

  function statusLabel(status: string): string {
    if (status === "pending_payment" || status === "created" || status === "pending") {
      return "Pending";
    }
    if (status === "paid") return "Paid";
    if (status === "failed") return "Failed";
    if (status === "expired") return "Expired";
    return status;
  }

  function isPendingLike(status: string): boolean {
    return (
      status === "pending_payment" ||
      status === "created" ||
      status === "pending" ||
      status === "failed" ||
      status === "expired"
    );
  }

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
      const res = await fetch(`/api/admin/payments${q}`, {
        headers: { "x-admin-secret": nextSecret },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg =
          data?.message ||
          data?.error ||
          (res.status === 401
            ? "Wrong admin secret"
            : res.status === 403
              ? "Origin not allowed — check NEXT_PUBLIC_APP_URL on Vercel"
              : "Failed to load payments");
        throw new Error(msg);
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
      const res = await fetch(`/api/admin/banners`, { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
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
      const res = await fetch(`/api/admin/legal`, { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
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
      const res = await fetch(`/api/admin/legal`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          key: legalKey,
          title: legalTitle,
          body: legalBody,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data.error || "Could not save");
      }
      setLegalUpdatedAt(data.doc?.updatedAt || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setLegalSaving(false);
    }
  }

  async function loadEmailTemplate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/email-template`, { headers });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data.error || "Failed to load email template");
      }
      const t = data.template || {};
      setEmailForm({
        subject: t.subject || "",
        thankYouMessage: t.thankYouMessage || "",
        showPaymentReceipt: t.showPaymentReceipt !== false,
        receiptTitle: t.receiptTitle || "Payment receipt",
        whatsappUrl: t.whatsappUrl || "",
        whatsappLabel: t.whatsappLabel || "",
        extraLinkUrl: t.extraLinkUrl || "",
        extraLinkLabel: t.extraLinkLabel || "",
        footerText: t.footerText || "",
        imageUrl: t.imageUrl || "",
        fileUrl: t.fileUrl || "",
        fileName: t.fileName || "",
        updatedAt: t.updatedAt || "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load email");
    } finally {
      setLoading(false);
    }
  }

  async function saveEmailTemplate(e: FormEvent) {
    e.preventDefault();
    setEmailSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/email-template`, {
        method: "PUT",
        headers,
        body: JSON.stringify(emailForm),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data.error || "Could not save email template");
      }
      const t = data.template || {};
      setEmailForm((f) => ({ ...f, ...t, updatedAt: t.updatedAt || f.updatedAt }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setEmailSaving(false);
    }
  }

  async function uploadEmailAsset(
    kind: "image" | "file",
    file: File | null | undefined
  ) {
    if (!file) return;
    setEmailUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("file", file);
      const res = await fetch(`/api/admin/email-template/upload`, {
        method: "POST",
        headers: { "x-admin-secret": secret },
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data.error || "Upload failed");
      }
      if (kind === "image") {
        setEmailForm((f) => ({
          ...f,
          imageUrl: data.previewUrl || data.url || "",
        }));
      } else {
        setEmailForm((f) => ({
          ...f,
          fileUrl: data.previewUrl || data.url || "",
          fileName: data.fileName || file.name,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setEmailUploading(false);
    }
  }

  useEffect(() => {
    if (!authed) return;
    if (tab === "payments") void loadPayments();
    else if (tab === "banners") void loadBanners();
    else if (tab === "legal") void loadLegal(legalKey);
    else if (tab === "email") void loadEmailTemplate();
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
      const res = await fetch(`/api/admin/banners`, {
        method: editingId ? "PATCH" : "POST",
        headers,
        body: JSON.stringify(
          editingId ? { id: editingId, ...payload } : payload
        ),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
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
    const res = await fetch(`/api/admin/banners`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ id: banner.id, active: !banner.active }),
    });
    if (res.ok) await loadBanners();
  }

  async function removeBanner(id: string) {
    if (!confirm("Delete this banner?")) return;
    const res = await fetch(
      `/api/admin/banners?id=${encodeURIComponent(id)}`,
      { method: "DELETE", headers }
    );
    if (res.ok) {
      if (editingId === id) cancelEdit();
      await loadBanners();
    }
  }

  async function removeParticipant(p: Payment) {
    const label =
      p.participantId ||
      p.student.fullName ||
      p.student.email ||
      p.orderId;
    const ok = window.confirm(
      `Delete participant data for "${label}"?\n\nThis permanently removes their registration and payment record from the database. This cannot be undone.`
    );
    if (!ok) return;

    setError(null);
    try {
      const res = await fetch(
        `/api/admin/payments?orderId=${encodeURIComponent(p.orderId)}`,
        { method: "DELETE", headers }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(
          data?.message || data?.error || "Could not delete participant"
        );
      }
      await loadPayments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete participant"
      );
    }
  }

  function patchPayment(orderId: string, patch: Partial<Payment>) {
    setPayments((prev) =>
      prev.map((row) => (row.orderId === orderId ? { ...row, ...patch } : row))
    );
  }

  async function confirmPaid(p: Payment) {
    const ok = window.confirm(
      `Confirm payment for "${p.student.fullName || p.student.email}"?\n\nThis checks Razorpay and, if captured, marks them Paid and generates a participant ID.`
    );
    if (!ok) return;

    setError(null);
    setActionOrderId(p.orderId);
    try {
      const res = await fetch(`/api/admin/payments/confirm-paid`, {
        method: "POST",
        headers,
        body: JSON.stringify({ orderId: p.orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(
          data?.message || data?.error || "Could not confirm payment"
        );
      }
      if (data.payment) {
        patchPayment(p.orderId, {
          status: data.payment.status || "paid",
          participantId: data.payment.participantId || data.participantId,
          paymentId: data.payment.paymentId,
          paidAt: data.payment.paidAt,
        });
      }
      await loadPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm payment");
    } finally {
      setActionOrderId(null);
    }
  }

  async function generateParticipantId(p: Payment) {
    const ok = window.confirm(
      `Generate participant ID for "${p.student.fullName || p.student.email}"?\n\nIf still pending, this will also try to confirm Razorpay payment first.`
    );
    if (!ok) return;

    setError(null);
    setActionOrderId(p.orderId);
    try {
      const res = await fetch(`/api/admin/payments/generate-id`, {
        method: "POST",
        headers,
        body: JSON.stringify({ orderId: p.orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(
          data?.message || data?.error || "Could not generate participant ID"
        );
      }
      if (data.payment) {
        patchPayment(p.orderId, {
          status: data.payment.status || p.status,
          participantId: data.payment.participantId || data.participantId,
          paymentId: data.payment.paymentId ?? p.paymentId,
          paidAt: data.payment.paidAt ?? p.paidAt,
        });
      } else if (data.participantId) {
        patchPayment(p.orderId, { participantId: data.participantId });
      }
      await loadPayments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate participant ID"
      );
    } finally {
      setActionOrderId(null);
    }
  }

  async function sendConfirmationMail(p: Payment) {
    if (p.status !== "paid") {
      setError("Confirm paid first, then send confirmation mail.");
      return;
    }
    if (!p.student.email) {
      setError("This participant has no email address.");
      return;
    }

    const label = p.participantId || p.student.fullName || p.student.email;
    const again = p.confirmationEmailSent ? " again" : "";
    const ok = window.confirm(
      `Send confirmation mail${again} to ${p.student.email}?\n\nParticipant: ${label}`
    );
    if (!ok) return;

    setError(null);
    setMailingOrderId(p.orderId);
    try {
      const res = await fetch(`/api/admin/payments/send-mail`, {
        method: "POST",
        headers,
        body: JSON.stringify({ orderId: p.orderId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const failMsg =
          data?.message || data?.error || "Could not send confirmation mail";
        patchPayment(p.orderId, {
          confirmationEmailSent: false,
          confirmationEmailError: failMsg,
        });
        throw new Error(failMsg);
      }
      patchPayment(p.orderId, {
        confirmationEmailSent: true,
        confirmationEmailSentAt:
          data.confirmationEmailSentAt || new Date().toISOString(),
        confirmationEmailError: null,
        participantId: data.participantId || p.participantId,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send confirmation mail"
      );
    } finally {
      setMailingOrderId(null);
    }
  }

  if (!authed) {
    return (
      <main className="container" style={{ maxWidth: 480 }}>
        <div className="card">
          <h1>Sign in</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            Enter the secret from <code>ADMIN_SECRET</code> in <code>.env</code>.
          </p>
          <form onSubmit={onLogin} style={{ marginTop: 18 }}>
            <div className="field">
              <label htmlFor="secret">Secret</label>
              <input
                id="secret"
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="btn" type="submit" disabled={loading}>
              {loading ? "Checking…" : "Continue"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="container">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <div>
          <h1>Console</h1>
          <p className="muted">
            Payments · Banners · Email · Workshop Meeting · Certification · Password Launch · Privacy &amp; Cookies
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
          className={tab === "email" ? "active" : ""}
          onClick={() => setTab("email")}
        >
          Participant email
        </button>
        <button
          type="button"
          className={tab === "workshop" ? "active" : ""}
          onClick={() => setTab("workshop")}
        >
          Workshop meeting
        </button>
        <button
          type="button"
          className={tab === "certification" ? "active" : ""}
          onClick={() => setTab("certification")}
        >
          Certification
        </button>
        <button
          type="button"
          className={tab === "password_launch" ? "active" : ""}
          onClick={() => setTab("password_launch")}
        >
          Password launch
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

      {tab === "workshop" ? (
        <WorkshopMeetingSection secret={secret} />
      ) : tab === "certification" ? (
        <CertificationSection secret={secret} />
      ) : tab === "password_launch" ? (
        <PasswordLaunchSection secret={secret} />
      ) : tab === "email" ? (
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <div>
              <h2>Participant email</h2>
              <p className="muted">
                Sent on Submit: thank-you + payment receipt + WhatsApp/link.
                Use {"{{name}}"}, {"{{username}}"}, {"{{amount}}"}, {"{{paymentId}}"}. Participant ID is not sent in student mail — username only.
              </p>
            </div>
            <button
              className="btn secondary"
              type="button"
              onClick={() => loadEmailTemplate()}
            >
              Refresh
            </button>
          </div>
          <form onSubmit={saveEmailTemplate}>
            <div className="field">
              <label>Subject</label>
              <input
                value={emailForm.subject}
                onChange={(e) =>
                  setEmailForm((f) => ({ ...f, subject: e.target.value }))
                }
                required
              />
            </div>
            <div className="field">
              <label>Thank-you message</label>
              <textarea
                rows={6}
                value={emailForm.thankYouMessage}
                onChange={(e) =>
                  setEmailForm((f) => ({
                    ...f,
                    thankYouMessage: e.target.value,
                  }))
                }
                required
                style={{ width: "100%", fontFamily: "inherit" }}
              />
            </div>
            <div className="field">
              <label>
                <input
                  type="checkbox"
                  checked={emailForm.showPaymentReceipt}
                  onChange={(e) =>
                    setEmailForm((f) => ({
                      ...f,
                      showPaymentReceipt: e.target.checked,
                    }))
                  }
                />{" "}
                Include payment receipt
              </label>
            </div>
            <div className="field">
              <label>Receipt title</label>
              <input
                value={emailForm.receiptTitle}
                onChange={(e) =>
                  setEmailForm((f) => ({ ...f, receiptTitle: e.target.value }))
                }
              />
            </div>
            <div className="row">
              <div className="field" style={{ flex: 1 }}>
                <label>WhatsApp community URL</label>
                <input
                  value={emailForm.whatsappUrl}
                  onChange={(e) =>
                    setEmailForm((f) => ({ ...f, whatsappUrl: e.target.value }))
                  }
                  placeholder="https://chat.whatsapp.com/..."
                />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label>WhatsApp button label</label>
                <input
                  value={emailForm.whatsappLabel}
                  onChange={(e) =>
                    setEmailForm((f) => ({
                      ...f,
                      whatsappLabel: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="row">
              <div className="field" style={{ flex: 1 }}>
                <label>Extra link URL (optional)</label>
                <input
                  value={emailForm.extraLinkUrl}
                  onChange={(e) =>
                    setEmailForm((f) => ({
                      ...f,
                      extraLinkUrl: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label>Extra link label</label>
                <input
                  value={emailForm.extraLinkLabel}
                  onChange={(e) =>
                    setEmailForm((f) => ({
                      ...f,
                      extraLinkLabel: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="field">
              <label>Footer text</label>
              <input
                value={emailForm.footerText}
                onChange={(e) =>
                  setEmailForm((f) => ({ ...f, footerText: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label>Image URL (optional) or upload</label>
              <input
                value={emailForm.imageUrl}
                onChange={(e) =>
                  setEmailForm((f) => ({ ...f, imageUrl: e.target.value }))
                }
                placeholder="/uploads/email/... or https://..."
              />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ marginTop: 8 }}
                onChange={(e) =>
                  uploadEmailAsset("image", e.target.files?.[0])
                }
              />
              {emailForm.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={emailForm.imageUrl}
                  alt="Email hero preview"
                  style={{
                    marginTop: 10,
                    maxWidth: 280,
                    borderRadius: 10,
                    border: "1px solid var(--ops-line)",
                  }}
                />
              ) : null}
            </div>
            <div className="field">
              <label>Attachment file (optional PDF/image)</label>
              <input
                value={emailForm.fileUrl}
                onChange={(e) =>
                  setEmailForm((f) => ({ ...f, fileUrl: e.target.value }))
                }
                placeholder="/uploads/email/..."
              />
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                style={{ marginTop: 8 }}
                onChange={(e) => uploadEmailAsset("file", e.target.files?.[0])}
              />
              {emailForm.fileUrl ? (
                <p className="muted" style={{ marginTop: 6 }}>
                  Attached: {emailForm.fileName || emailForm.fileUrl}
                  {" · "}
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() =>
                      setEmailForm((f) => ({
                        ...f,
                        fileUrl: "",
                        fileName: "",
                      }))
                    }
                  >
                    Clear file
                  </button>
                </p>
              ) : null}
            </div>
            {emailForm.updatedAt ? (
              <p className="muted" style={{ marginBottom: 12 }}>
                Last updated: {new Date(emailForm.updatedAt).toLocaleString()}
              </p>
            ) : null}
            <div className="row">
              <button
                className="btn"
                type="submit"
                disabled={emailSaving || emailUploading || loading}
              >
                {emailSaving
                  ? "Saving…"
                  : emailUploading
                    ? "Uploading…"
                    : "Save email template"}
              </button>
              <button
                className="btn secondary"
                type="button"
                disabled={emailUploading}
                onClick={() =>
                  setEmailForm((f) => ({ ...f, imageUrl: "" }))
                }
              >
                Clear image
              </button>
            </div>
          </form>
        </section>
      ) : tab === "legal" ? (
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
                <option value="pending_payment">Pending payment</option>
                <option value="created">Created</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="expired">Expired</option>
              </select>
              <button className="btn secondary" type="button" onClick={() => loadPayments()}>
                Refresh
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={() => {
                  const cell = (v: unknown) => {
                    const raw = v == null ? "" : String(v);
                    const escaped = raw.replace(/"/g, '""');
                    const formula = /^[=+\-@]/.test(escaped)
                      ? `'${escaped}`
                      : escaped;
                    return /[",\n\r]/.test(formula) || formula.startsWith("'")
                      ? `"${formula}"`
                      : formula;
                  };
                  const header = [
                    "participantId",
                    "fullName",
                    "username",
                    "email",
                    "phone",
                    "college",
                    "courseYear",
                    "amount",
                    "status",
                    "paymentId",
                    "paidAt",
                    "notes",
                  ];
                  const rows = payments.map((p) =>
                    [
                      p.participantId,
                      p.student.fullName,
                      p.student.username,
                      p.student.email,
                      p.student.phone,
                      p.student.college,
                      p.student.courseYear,
                      p.amount,
                      p.status,
                      p.paymentId,
                      p.paidAt,
                      p.student.notes,
                    ]
                      .map(cell)
                      .join(",")
                  );
                  const csv = [header.join(","), ...rows].join("\n");
                  const blob = new Blob([csv], {
                    type: "text/csv;charset=utf-8",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `participants-${statusFilter || "all"}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Export CSV
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Participant ID</th>
                  <th>Student</th>
                  <th>College</th>
                  <th>Amount</th>
                  <th>Coupon</th>
                  <th>Status</th>
                  <th>Mail</th>
                  <th>Payment ID</th>
                  <th>Paid at</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.orderId}>
                    <td>
                      <code style={{ fontWeight: 800, letterSpacing: "0.04em" }}>
                        {p.participantId || "—"}
                      </code>
                      {p.submitted ? (
                        <div className="muted">Submitted</div>
                      ) : null}
                    </td>
                    <td>
                      <strong>{p.student.fullName}</strong>
                      {p.student.username ? (
                        <div className="muted">@{p.student.username}</div>
                      ) : null}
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
                      <span
                        className={`badge ${
                          p.status === "paid"
                            ? "paid"
                            : p.status === "failed" || p.status === "expired"
                              ? "failed"
                              : "pending"
                        }`}
                      >
                        {statusLabel(p.status)}
                      </span>
                    </td>
                    <td>
                      {p.status !== "paid" ? (
                        <span className="muted">—</span>
                      ) : p.confirmationEmailSent === true ? (
                        <>
                          <span className="badge paid">Sent</span>
                          {p.confirmationEmailSentAt ? (
                            <div className="muted" style={{ fontSize: 11 }}>
                              {new Date(
                                p.confirmationEmailSentAt
                              ).toLocaleString()}
                            </div>
                          ) : null}
                        </>
                      ) : p.confirmationEmailSent === false ||
                        p.confirmationEmailError ? (
                        <>
                          <span className="badge failed">Not sent</span>
                          {p.confirmationEmailError ? (
                            <div className="muted" style={{ fontSize: 11 }}>
                              {p.confirmationEmailError}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <code>{p.paymentId || "—"}</code>
                    </td>
                    <td>{p.paidAt ? new Date(p.paidAt).toLocaleString() : "—"}</td>
                    <td>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          minWidth: 132,
                        }}
                      >
                        {isPendingLike(p.status) ? (
                          <button
                            className="btn"
                            type="button"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            disabled={
                              actionOrderId === p.orderId || loading
                            }
                            onClick={() => confirmPaid(p)}
                          >
                            {actionOrderId === p.orderId
                              ? "Checking…"
                              : "Confirm paid"}
                          </button>
                        ) : null}
                        {(p.status === "paid" && !p.participantId) ||
                        isPendingLike(p.status) ? (
                          <button
                            className="btn secondary"
                            type="button"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            disabled={
                              actionOrderId === p.orderId || loading
                            }
                            onClick={() => generateParticipantId(p)}
                          >
                            {actionOrderId === p.orderId
                              ? "Working…"
                              : "Generate ID"}
                          </button>
                        ) : null}
                        {p.status === "paid" ? (
                          <button
                            className="btn secondary"
                            type="button"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            disabled={
                              mailingOrderId === p.orderId ||
                              actionOrderId === p.orderId ||
                              loading
                            }
                            onClick={() => sendConfirmationMail(p)}
                          >
                            {mailingOrderId === p.orderId
                              ? "Sending…"
                              : p.confirmationEmailSent
                                ? "Resend mail"
                                : "Send mail"}
                          </button>
                        ) : null}
                        <button
                          className="btn danger"
                          type="button"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          onClick={() => removeParticipant(p)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!payments.length ? (
                  <tr>
                    <td colSpan={10} className="muted">
                      No participants in MongoDB yet.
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
                    border: "1px solid var(--ops-line)",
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
