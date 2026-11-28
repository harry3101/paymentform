# Student Participation Form

One Next.js app: public site + obscure console at **`/12-30teext`**.

Deploy target: **Vercel** (serverless). All persistent data is in **MongoDB Atlas**.

## Setup (local)

```bash
cp .env.example .env
npm install
npm run dev
```

- Site: http://localhost:3000  
- Console: http://localhost:3000/12-30teext (login with `ADMIN_SECRET`)

## Deploy on Vercel

### 1. Push code to GitHub
This repo should already be on GitHub (`main`).

### 2. Import project
1. Go to [vercel.com](https://vercel.com) → **Add New** → **Project**
2. Import your GitHub repo `paymentform` (or your fork)
3. Framework Preset: **Next.js** (auto-detected)
4. Root Directory: `.` (default)
5. Build Command: `npm run build`
6. Output: leave default

### 3. Environment variables
In Vercel → Project → **Settings → Environment Variables**, add for **Production** (and Preview if you want):

| Name | Example / notes |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://your-app.vercel.app` (update after first deploy) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | `rzp_live_...` |
| `RAZORPAY_KEY_ID` | same live key id |
| `RAZORPAY_KEY_SECRET` | live secret |
| `RAZORPAY_WEBHOOK_SECRET` | from Razorpay webhook |
| `ADMIN_SECRET` | strong secret for `/12-30teext` |
| `ORDER_ACCESS_SECRET` | random long string |
| `MONGODB_URI` | Atlas connection string |
| `MONGODB_DB` | `soc_arena` |
| `RESEND_API_KEY` | `re_...` |
| `SMTP_FROM` | `Curious Rabit <support@curiousrabit.online>` |
| `SMTP_REPLY_TO` | `support@curiousrabit.online` |
| `ADMIN_NOTIFY_EMAIL` | `support@curiousrabit.online` |
| `MAIL_EVENT_NAME` | `curious-rabbit` |

Optional GoDaddy SMTP vars are not needed on Vercel if Resend is set.

### 4. Deploy
Click **Deploy**. After it finishes, copy the URL and set `NEXT_PUBLIC_APP_URL` to that URL, then **Redeploy**.

### 5. MongoDB Atlas
Network Access → allow `0.0.0.0/0` (Vercel IPs change).

### 6. Resend domain
1. https://resend.com/domains → add `curiousrabit.online`
2. Add DNS records in GoDaddy
3. Wait until **Verified**
4. Keep `SMTP_FROM` on that domain

Without domain verify, Resend returns 403 and participants get no mail.

### 7. Razorpay webhook
Dashboard → Webhooks → URL:

`https://YOUR-VERCEL-DOMAIN/api/payment/webhook`

Event: `payment.captured` → put secret in `RAZORPAY_WEBHOOK_SECRET`.

### 8. Custom domain (optional)
Vercel → Project → Domains → add `curiousrabit.online` / `www` → follow DNS instructions.

Console URL: `https://YOUR-DOMAIN/12-30teext`

## Console features

1. **Payments** — MongoDB participants + IDs + username  
2. **Banners** — Early Bird / coupons (MongoDB)  
3. **Participant email** — editable template + optional image/file  
4. **Privacy / Cookies** — editable legal pages (MongoDB)  

## Fee

Configured in `lib/config.ts` → `AMOUNT`.
