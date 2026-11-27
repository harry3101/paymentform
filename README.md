# Student Participation Form

Mobile-friendly student registration with **Mohur** — an open-source **0% fee** UPI payment gateway ([ashusoni-eng/mohur](https://github.com/ashusoni-eng/mohur)).

Money goes straight to your UPI ID. Mohur confirms payments from bank email/SMS (or test-mode simulate).

## Quick start

```bash
npm install
cp .env.example .env
# edit .env → set MOHUR_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## 1. Set up Mohur (required)

1. Create an account at [https://mohur.sanjeevaniprime.com](https://mohur.sanjeevaniprime.com)  
   *(or [self-host Mohur](https://github.com/ashusoni-eng/mohur))*
2. **Configuration → UPI accounts** → add `9599566502@ptsbi` (and bank details).
3. Connect **Gmail** (bank alerts) and/or the Android SMS app so Mohur can auto-confirm.
4. **Developers → API keys** → create a **test** key (`mhr_test_…`).
5. **Developers → Webhooks** → add:
   - URL: `https://YOUR_FORM_DOMAIN/api/payment/webhook`
   - Copy the **signing secret**
6. **Developers → Allowed redirect domains** → add your form domain (`localhost` for local, your Render URL for prod).

Put secrets in `.env`:

```env
MOHUR_API_KEY=mhr_test_...
MOHUR_API_URL=https://mohur.sanjeevaniprime.com
MOHUR_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

On Render, set the same keys under **Environment**. Use your live Render URL for `NEXT_PUBLIC_APP_URL` and the webhook URL.

## 2. Form fee settings

Edit [`lib/config.ts`](lib/config.ts):

| Setting | Current | Purpose |
| --- | --- | --- |
| `UPI_ID` | `9599566502@ptsbi` | Display only (settle VPA is in Mohur) |
| `AMOUNT` | `499` | Fee in INR |
| `PAYEE_NAME` | `Student Participation` | Payment title |
| `TRANSACTION_NOTE` | `Student Participation Fee` | UPI note |

## Payment flow

1. Student fills the form → **Pay ₹499 with UPI**.
2. Server creates a Mohur payment (`POST /api/payment/create`).
3. Phone opens UPI intent / Mohur checkout QR.
4. Mohur confirms via bank alert (or **Mark paid (Mohur test mode)** with a test key).
5. Form polls `/api/payment/status` (+ webhook) → **Payment Successful ✅**.
6. **Submit Form** unlocks and saves the response.

### Test without real money

Use a `mhr_test_` key. After clicking Pay, use **Mark paid (Mohur test mode)** — it calls Mohur’s official `/simulate` API.

## API routes

| Route | Role |
| --- | --- |
| `GET /api/payment/config` | Public flags (gateway ready / test mode) |
| `POST /api/payment/create` | Create Mohur payment |
| `GET /api/payment/status` | Poll Mohur status |
| `POST /api/payment/webhook` | Mohur signed webhooks |
| `POST /api/payment/simulate` | Test-key simulate paid |
| `POST /api/submit` | Save submission (verifies paid with Mohur) |

## Deploy on Render

1. Push to GitHub (`harry3101/paymentform`).
2. **New + → Blueprint** (or Web Service) with this repo.
3. Build: `npm install && npm run build` · Start: `npm start`
4. Set env vars:
   - `MOHUR_API_KEY`
   - `MOHUR_WEBHOOK_SECRET`
   - `NEXT_PUBLIC_APP_URL=https://YOUR-SERVICE.onrender.com`
   - `MOHUR_API_URL=https://mohur.sanjeevaniprime.com`
5. In Mohur, point the webhook to `https://YOUR-SERVICE.onrender.com/api/payment/webhook`
6. Add your Render domain under Mohur allowed redirect domains.
7. Swap to a `mhr_live_` key when going live.

Free Render apps sleep when idle; first request after sleep can take ~30–60s. UPI works best on phones.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Local development |
| `npm run build` | Production build |
| `npm start` | Run production build |

## Project structure

```
app/
  page.tsx
  api/payment/create|status|webhook|simulate|config
  api/submit/route.ts
components/
  StudentParticipationForm.tsx
lib/
  config.ts      # amount / display UPI
  mohur.ts       # Mohur API client
  paymentStore.ts
  upi.ts
  storage.ts
.env.example
render.yaml
```
