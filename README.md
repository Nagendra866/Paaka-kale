# Paka Kale — Pure Siridhanya Wellness Drinks

A full-stack web application for ordering traditional **Siridhanya (5 Positive Millet)** healthy drinks with separate customer & admin login portals, direct-to-bank UPI QR & bank transfer payment support, live order status tracking, and mandatory **OTP-verified deliveries** with WhatsApp & Gmail sharing.

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Lucide Icons, `qrcode.react` (live scannable NPCI UPI QR codes)
- **Backend:** Node.js, Express
- **Database:** Hosted PostgreSQL (`pg` + `@vercel/functions` pool attachment via `DATABASE_URL` / `POSTGRES_URL`) in production/Vercel, with automatic local SQLite (`node:sqlite` at `server/data/pakakale.db`) fallback when `DATABASE_URL` is not set.

## Deploying to Vercel

### Option A: Single Vercel Project (Recommended — connects `client` and `server` automatically)
1. Import the repository root (`./`) into Vercel (do not set Root Directory to `client` or `server`).
2. Add a hosted Postgres database from **Vercel Marketplace** (e.g., **Neon** or **Prisma Postgres**) so `DATABASE_URL` is automatically injected.
3. Deploy — [vercel.json](file:///vercel.json) builds `client/dist`, routes `/api/*` to [api/index.js](file:///api/index.js), and serves the React SPA.

### Option B: Separate `client` and `server` Vercel Projects
1. **Server project:** Import the repo with **Root Directory** set to `server`, connect your Marketplace Postgres (`DATABASE_URL`), and deploy.
2. **Client project:** Import the repo with **Root Directory** set to `client`, add environment variable `VITE_API_URL=https://your-server-project.vercel.app`, and deploy.
3. *(Optional)* Set `CLIENT_URL=https://your-client-project.vercel.app` in the server project to restrict CORS to your frontend domain.

## Key Features
- **Separate Customer & Admin Portals:**
  - Customers sign in at **`/login`** (cannot access admin routes).
  - Store Admin signs in privately at **`/admin/login`** (uses a separate `/api/auth/admin/login` endpoint; no admin buttons or passwords appear on the public storefront).
  - Admin can change their email and password anytime under **Admin → Security** (automatically revokes other admin sessions).
- **Direct-to-Bank Payments (UPI QR & IMPS/NEFT):**
  - Configure your **UPI ID** (e.g., `yourname@okaxis`), **Bank Name**, **Account Holder**, **Account Number**, **IFSC**, and **Branch** inside **Admin → Bank & UPI**.
  - Checkout automatically renders a **real scannable NPCI UPI QR code** (`upi://pay?...`) with the exact order amount and your bank transfer details with copy buttons.
  - Customers submit their **UTR / Transaction Reference** after paying; orders remain in `Verifying in Bank` until Admin clicks **Confirm** after verifying the credit in their bank app/SMS.
- **OTP-Verified Delivery (WhatsApp & Gmail Sharing):**
  - When an order is moved to **Out for Delivery** (or when Admin clicks **Generate Delivery OTP**), a unique **6-digit numeric OTP** is generated and shown to the customer on their tracking page.
  - Admin gets one-click **Send WhatsApp** and **Send Gmail** buttons pre-filled with the order summary and OTP.
  - **Server-enforced gate:** Admin cannot mark any order as `Delivered` without entering the customer's exact 6-digit OTP.

## Initial Account Setup
- **Customer Portal (`/login`):** Register any new customer account, or use the demo customer button (`priya@example.com` / `Customer@123`).
- **Admin Portal (`/admin/login`):** Use your initial seeded owner account and immediately update it inside **Admin → Security** before deploying publicly.

## Getting Started
```bash
npm run dev      # Dev mode (API :5000 + Vite UI :5173)
npm run build    # Production frontend build
npm start        # Single-port production server (:5000)
```
