# Manikanchan — storefront + admin (Phase 1)

**Live:** store https://manikanchan.pages.dev (a Pages pass-through in `apps/pages` to the `manikanchan-store` Worker; the old workers.dev address redirects here) · admin https://manikanchan-admin.koustavsarkarapd.workers.dev

Two Cloudflare Workers sharing one D1 database and one Workers KV namespace for photos. Everything runs on Cloudflare's free tier at your traffic level (1k–10k visits/month).

```
apps/store    Customer site: home motion story, collections, product, cart, checkout (Razorpay / COD / WhatsApp),
              order page, policies, Meta + Google catalogue feeds, Pixel + Conversions API, owner email alerts
apps/admin    Owner panel: scan photos → AI draft → publish, orders, customers (CRM + CSV), settings
packages/db   SQL migrations and sample catalogue (seed.sql)
.claude/skills/ui-ux-pro-max   design skill used to set the palette/type/checklist
```

| Need | Service | Free allowance |
|---|---|---|
| Product photos | Workers KV (no card needed) | 1 GB (~4,000 photos), 1,000 uploads/day; edge cache absorbs views. Move to R2 (10 GB) when you outgrow it |
| Database (orders, customers, products) | Cloudflare D1 | 5 GB, 5M reads/day — far beyond 10,000 customers |
| Photo → name/category/tags | Workers AI | daily free allocation (hundreds of photos) |
| Payments | Razorpay | ~2% per transaction, no monthly fee |
| Order emails to you | Resend | 3,000 emails/month |
| WhatsApp updates | WhatsApp Cloud API (optional) | utility templates are low cost; wa.me links always free |

## Run locally

Needs Node 20+. Wrangler is pinned to v3 because v4 requires Node 22.

```bash
npm install
cp apps/store/.dev.vars.example apps/store/.dev.vars
cp apps/admin/.dev.vars.example apps/admin/.dev.vars
npm run db:migrate:local
npm run db:seed:local
npm run dev:store      # http://localhost:8787
npm run dev:admin      # http://localhost:8788  (password from apps/admin/.dev.vars)
```

AI tagging needs `npx wrangler login`, even locally. Without it, scans still upload and create drafts; you type the name yourself.

## Go live (about 30 minutes)

1. **Cloudflare account and login**
   ```bash
   npx wrangler login
   ```
2. **Create the database and bucket**
   ```bash
   npx wrangler d1 create manikanchan-db
   npx wrangler kv namespace create MEDIA
   ```
   Paste the printed `database_id` and KV `id` into **both** `apps/store/wrangler.toml` and `apps/admin/wrangler.toml`. (Already done for the live account.)
3. **Create the tables and load the sample catalogue**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   Seed prices and weights are placeholders. Correct them in the admin before running ads.
4. **Secrets.** Never put these in wrangler.toml.
   ```bash
   cd apps/admin
   npx wrangler secret put ADMIN_PASSWORD      # long passphrase
   npx wrangler secret put SESSION_SECRET      # output of: openssl rand -hex 32
   cd ../store
   npx wrangler secret put RAZORPAY_KEY_SECRET
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
   npx wrangler secret put META_CAPI_TOKEN
   npx wrangler secret put RESEND_API_KEY      # optional
   ```
5. **Vars.** Edit `apps/store/wrangler.toml`: `SITE_URL`, `RAZORPAY_KEY_ID`, `META_PIXEL_ID`, `INSTAGRAM_URL`, `FACEBOOK_URL`, `STORE_HOURS`, `OWNER_EMAIL`, `FROM_EMAIL`. Edit `apps/admin/wrangler.toml`: `STORE_URL`.
6. **Deploy**
   ```bash
   npm run deploy
   ```
7. **Custom domain.** In the Cloudflare dashboard, open Workers → manikanchan-store → Settings → Domains and add `manikanchan.in` (or your domain). For the admin, add something like `admin.manikanchan.in`.
8. **Protect the admin with Cloudflare Access** (free for up to 50 users). Go to Zero Trust → Access → Applications → Self-hosted → `admin.manikanchan.in`, and allow only your email addresses. This adds a second lock in front of the password.

### Razorpay
- Activate your account (KYC with GST/PAN and bank details). Use `rzp_test_…` keys first and place a test order.
- Webhook: Dashboard → Webhooks → `https://YOUR-DOMAIN/api/razorpay/webhook`, events `payment.captured` and `order.paid`, and set the same secret you stored as `RAZORPAY_WEBHOOK_SECRET`.
- Razorpay reviews your website. The policy pages are already at `/policies/shipping`, `/policies/returns`, `/policies/privacy` and `/policies/terms`. Read them and edit them in `apps/store/src/pages/info.tsx` so they match how you actually work.
- Without Razorpay keys, checkout still works: COD (you call to confirm) and "Order on WhatsApp".

### Meta (Instagram / Facebook ads)
1. Events Manager → create a Pixel. Put the ID in `META_PIXEL_ID`. Then Settings → Conversions API → generate an access token and save it as `META_CAPI_TOKEN`. Purchase events are sent from both the browser and the server and deduplicated by `event_id`.
> **Feeds are paused** (`FEEDS_ENABLED = "0"` in `apps/store/wrangler.toml`) while the site is a price-free catalogue. Enter real prices in admin, set it to `"1"`, and redeploy the store before adding the feeds below.

2. Commerce Manager → Catalogue → Data sources → **Data feed → Scheduled → hourly** → `https://YOUR-DOMAIN/feeds/meta.csv`. Every product you publish in the admin appears in the catalogue within an hour.
3. Connect the catalogue to the Pixel, then create **Advantage+ catalogue ads**. Use `custom_label_2 = new` for a "New arrivals" product set and `custom_label_0` for each category.
4. Ad links: add `?utm_source=instagram&utm_campaign=…`. The source is saved on each order and customer, so the admin shows which campaign sold.
5. Customers → Export CSV → upload to Meta as a Custom Audience (repeat buyers), then build a 1% Lookalike from it.

### Google
Merchant Center → Products → Feeds → scheduled fetch of `https://YOUR-DOMAIN/feeds/google.xml`.

### WhatsApp Cloud API (optional)
Admin order pages always have a one-tap "WhatsApp customer" button that uses your phone, with no setup. For automatic status messages, create an app at developers.facebook.com, add WhatsApp, and register a number. Create a **utility template** named `order_update` with three body variables: `{{1}}` name, `{{2}}` order number, `{{3}}` status. Then set the `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` secrets on the admin Worker.

### Better AI descriptions (optional)
The default model is LLaVA. Llama 3.2 Vision gives better names and tags, but Meta requires you to accept its licence first: Admin → Settings → read the licence → "I accept the Llama 3.2 licence".

## Daily routine
1. Update the silver rate in **Settings**.
2. **Scan** new pieces. Fill in the weight, then use "Suggest price from weight" and adjust. **Publish.**
3. Copy the product link into Instagram stories or WhatsApp status. Catalogue ads pick up the piece automatically.
4. Handle **Orders**: confirm, add the AWB number, mark shipped, and send the customer a WhatsApp update.

## Photo tips (these matter more than ads)
- Use a plain ivory or white background, daylight from the side, and the phone at the piece's height.
- Don't add text or watermarks to product photos. Meta catalogue ads perform worse with overlays, and the website already shows the brand.
- Take 3–5 angles per piece (front, side, worn on the wrist), and tick "same piece" when scanning.
