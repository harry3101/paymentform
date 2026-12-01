# Security notes — registration + Razorpay payment

## Issue → fix → verify

| Issue | Fix | File(s) | How to verify |
| --- | --- | --- | --- |
| 1 Payment replay / missing idempotency | Shared `finalizePaidRegistration`; unique `paymentId` + `razorpayOrderId`; HMAC verify + Razorpay API capture/amount check; replay returns same `participantId` | `lib/payment-finalize.ts`, `lib/payment-store.ts`, `app/api/verify-payment/route.ts` | Replay verify 5× → one paid row; parallel 20× → one row; bad sig/amount → 400 |
| 2 Pre-payment participant ID / token | Create `pending_payment` + 30m `expiresAt`; return only `pendingRef` + `pendingToken`; paid routes require `status=paid` | `app/api/payment/create/route.ts`, `lib/order-access.ts`, `app/api/cron/cleanup-pending/route.ts` | Create response has no `participantId`; submit with pending token → 404; cron with bad secret → 401 |
| 3 Duplicate email/phone | Normalize email + E.164 phone; partial unique indexes on paid email/phone; reuse pending; 409 on conflict | `lib/security/validation.ts`, `lib/payment-store.ts` | Same email/`+91…` vs `98…` → 409; `ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL=false` |
| 4 PII in URLs / logs | Status/username via POST body; redacting logger; no full body dumps | `lib/security/redact.ts`, `app/api/payment/status/route.ts`, `app/api/check-username/route.ts` | No email/phone/token in API query strings; logs show masked values |
| 5 Mass assignment | `zod` `.strict()` schemas; allow-list mapping; server-only amount/status | `lib/security/validation.ts`, create/verify/submit routes | Body with `role`/`amount`/`status` → 400 |
| 6 XSS / CSV / CSP | Name validation rejects `<>`; HTML escape in mail; CSV formula prefix; CSP + frame deny | `lib/security/validation.ts`, `lib/mail.ts`, `lib/security/csv.ts`, `middleware.ts` | `<script>` name → 400; CSP header present |
| 7 Verbose errors | Central `apiError` / `apiOk` + `requestId`; generic client messages | `lib/security/errors.ts` | 500 responses have no stack / Razorpay text |
| A Webhook | `/api/payment/webhook` + `/api/razorpay-webhook`; signature on raw body; event-id dedupe; shared finalize | `app/api/payment/webhook/route.ts` | Bad signature → 401; duplicate event → no double grant |
| B Rate limit | In-memory 5/min create (IP+email+phone), 10/min verify | `lib/security/rate-limit.ts` | Burst → 429 (per-instance; Upstash TODO) |
| C Headers | HSTS, nosniff, DENY, Referrer-Policy, Permissions-Policy, CSP (Razorpay allowed) | `middleware.ts` | Inspect response headers |
| D CORS | Own origins only | `middleware.ts` | Foreign `Origin` → 403 |
| E Secrets | Server-only secrets; placeholders in `.env.example` | `.env.example` | No `NEXT_PUBLIC_` on secrets |
| F Tokens | HMAC order tokens; random participant IDs | `lib/order-access.ts`, `lib/participant-id.ts` | Pending token fails paid routes |
| G Method / content-type | JSON + method checks | API routes | Wrong method/type → 405/415 |

### Razorpay Checkout SDK note

Razorpay’s hosted Checkout may call provider endpoints (e.g. customer-status) with identifiers in the URL. That request is **provider-controlled** — we do not patch the SDK. Our own APIs never put email/phone/tokens in paths or query strings.

### Analytics / monitoring

Prefer Referrer-Policy `strict-origin-when-cross-origin` (set in middleware). Do not enable full URL capture in third-party analytics on payment pages. Avoid logging request query strings server-side.

## Migration (safe)

1. Report only (no deletes):  
   `node scripts/report-duplicate-participants.mjs`
2. Manually resolve any duplicate paid email/phone / paymentId rows.
3. Apply indexes:  
   `node scripts/ensure-payment-indexes.mjs`  
   (also created lazily on first `payment-store` access)

## Manual retest checklist (Razorpay **TEST** mode only)

- [ ] Set `RAZORPAY_KEY_ID` / `SECRET` to **test** keys; `NEXT_PUBLIC_RAZORPAY_KEY_ID` matches.
- [ ] Register once → Checkout opens → pay with test card → verify returns `participantId`.
- [ ] Replay the same verify payload 5× → identical `participantId`, one DB row, one confirmation email after submit.
- [ ] Fire webhook `payment.captured` twice with same event id → second is deduped.
- [ ] Tamper signature / wrong `razorpay_order_id` / wrong amount → 400.
- [ ] Create with duplicate paid email/phone → 409 “Already registered”.
- [ ] POST create with `{ "amount": 1, "role": "admin" }` → 400.
- [ ] Name `<img onerror=1>` → 400.
- [ ] Pending token on `/api/submit` → 404.
- [ ] Wait >30m (or set short expiry in test) → pending rejected; cron cleans with `CRON_SECRET`.
- [ ] Webhook with bad `X-Razorpay-Signature` → 401.
- [ ] Confirm response headers include CSP + HSTS on HTML/API.

## TODOs / policy defaults

- `ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL=false` — safest default; flip only if event policy allows multiples.
- Rate limit is in-memory (per serverless instance). Wire Upstash when `UPSTASH_REDIS_REST_URL` is available.
- Mongo “transaction” boundary is atomic `findOneAndUpdate` + unique indexes (Atlas). Full multi-doc sessions can be added if a separate Payments collection is introduced later.

## Assessment report cross-check (29 Nov 2026)

| Report finding | Status | Notes |
| --- | --- | --- |
| 01 Payment replay / missing idempotency | **Fixed** | `uniq_payment_id` present; replay returns same registration (`replay:true`) without new participant / entitlement. Checkout HMAC runs on **every** verify (including replay) before paid-state short-circuit |
| 02 State-based signature bypass | **Fixed** | Paid DB state no longer skips `verifyCheckoutSignature`; fake signature → `BAD_SIGNATURE` |
| 02 Pre-payment participant ID / token | **Fixed** | Create returns `pendingRef`/`pendingToken` only; submit requires `status=paid`; 30m expiry + cron cleanup |
| 03 Duplicate email/phone | **Fixed at API** / **DB unique pending** | App blocks paid duplicates (email + last-10 phone). Partial unique indexes `uniq_paid_email` / `uniq_paid_phone_last10` cannot be created until legacy paid duplicates are manually resolved (`npm run report:duplicates`) |
| 04 PII in Razorpay URL | **N/A (provider)** | Razorpay Checkout SDK–controlled; our APIs use POST bodies; logs redacted; noted in SECURITY.md |
| 05 Mass assignment | **Fixed** | zod `.strict()` rejects `role`/`amount`/`status` etc. |
| 06 Stored XSS / HTML name | **Fixed** | Name rejects `<>`; React text escaping; email HTML escaped; CSP headers |
| 07 Verbose notes error | **Fixed** | Generic `INVALID_REQUEST` + `requestId`; notes optional string, no key:value leak |

### Residual ops task (Finding 03 DB constraint)

Run `node scripts/report-duplicate-participants.mjs`, keep one paid row per email / last-10 phone, then `npm run migrate:indexes` so `uniq_paid_email` and `uniq_paid_phone_last10` can be created.
