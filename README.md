# Student Participation Form

One Next.js app: public site + obscure console at **`/12-30teext`**.

## Setup

```bash
cp .env.example .env
npm install
npm run dev
```

Env essentials:

```env
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=...
ADMIN_SECRET=your-strong-secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
MONGODB_URI=mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/
MONGODB_DB=soc_arena
```

- Site: http://localhost:3000  
- Console: http://localhost:3000/12-30teext (login with `ADMIN_SECRET`)

Participants are stored in MongoDB (`participants` collection) with a unique 8–9 character `participantId`.

## Console features

1. **Payments** — MongoDB participant records + IDs  
2. **Banners** — Early Bird timer, copy, coupons  
3. **Privacy / Cookies** — editable legal pages  

## Deploy (Render)

Single service from `render.yaml`. Set `ADMIN_SECRET` and Razorpay vars in the dashboard.  
Live console: `https://YOUR-SERVICE.onrender.com/12-30teext`

You can delete the old separate `soc-admin-12-30teext` Render service if it still exists.

## Razorpay webhook

`https://YOUR_DOMAIN/api/payment/webhook` — event `payment.captured` → `RAZORPAY_WEBHOOK_SECRET`.

## Fee

Configured in `lib/config.ts` → `AMOUNT`.
