# Student Participation Form

One Next.js app: public site + obscure console at **`/12-30teext`**.

Deploy target: **Vercel**. Persistent data: **MongoDB Atlas**. Mail: **GoDaddy SMTP**.

## Setup (local)

```bash
cp .env.example .env
npm install
npm run dev
```

- Site: http://localhost:3000  
- Console: http://localhost:3000/12-30teext

## Deploy on Vercel

### 1. Import GitHub repo
[vercel.com](https://vercel.com) → **Add New** → **Project** → import `paymentform`.

### 2. Environment variables

| Name | Notes |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://your-app.vercel.app` (after first deploy) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay live key id |
| `RAZORPAY_KEY_ID` | same |
| `RAZORPAY_KEY_SECRET` | live secret |
| `RAZORPAY_WEBHOOK_SECRET` | webhook secret |
| `ADMIN_SECRET` | console login |
| `ORDER_ACCESS_SECRET` | long random string |
| `MONGODB_URI` | Atlas URI |
| `MONGODB_DB` | `soc_arena` |
| `SMTP_HOST` | `smtpout.secureserver.net` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | `support@curiousrabit.online` |
| `SMTP_PASS` | mailbox password |
| `SMTP_FROM` | `Curious Rabit <support@curiousrabit.online>` |
| `SMTP_REPLY_TO` | `support@curiousrabit.online` |
| `ADMIN_NOTIFY_EMAIL` | `support@curiousrabit.online` |
| `MAIL_EVENT_NAME` | `curious-rabbit` |

Do **not** set `RESEND_API_KEY` (removed).

### 3. Deploy → set `NEXT_PUBLIC_APP_URL` → Redeploy

### 4. MongoDB Atlas
Network Access → allow `0.0.0.0/0`.

### 5. Razorpay webhook
`https://YOUR-VERCEL-DOMAIN/api/payment/webhook` · event `payment.captured`

Admin: `https://YOUR-DOMAIN/12-30teext`

## Console

Payments · Banners · Participant email · Privacy / Cookies

## Fee

`lib/config.ts` → `AMOUNT`
