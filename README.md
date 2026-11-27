# Student Participation Form + Admin

- **Student form** (port **3000**): Razorpay live checkout (₹1)
- **Admin panel** (port **3001**): payment confirmations + promo banners

## Setup

### 1. Main app env

```bash
cp .env.example .env
```

Fill:

```env
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=...
ADMIN_SECRET=your-strong-secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_ORIGIN=http://localhost:3001
```

Get live keys: [Razorpay Dashboard → API Keys](https://dashboard.razorpay.com/app/keys) (Live Mode).

### 2. Install & run

```bash
npm install
npm install --prefix admin

# Terminal 1 — student form
npm run dev

# Terminal 2 — admin panel
npm run dev:admin
```

- Form: http://localhost:3000  
- Admin: http://localhost:3001 (login with `ADMIN_SECRET`)

## Admin features

1. **Payments** — see paid / pending student payments confirmed via Razorpay  
2. **Banners** — create Early Bird / After Early Bird / Other banners  
   - Fill title, subtitle, colors, badge  
   - Active banners appear on the student form automatically  

## Razorpay webhook (recommended)

Dashboard → Webhooks → add:

`https://YOUR_DOMAIN/api/payment/webhook`

Event: `payment.captured`  
Copy secret into `RAZORPAY_WEBHOOK_SECRET`.

## Fee

Configured in `lib/config.ts` → `AMOUNT: 1`.
