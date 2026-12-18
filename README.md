# Aether Admin

A private, installable OLED-dark control centre for Aether Browser.

## Features
- Responsive PWA dashboard with Aether Browser branding and an Admin install label.
- Live overview based on consented, privacy-minimal browser telemetry.
- Maintenance mode and allowlisted remote configuration.
- Announcement publishing and release management.
- Admin audit log.
- Password-protected Vercel Functions API with secure HTTP-only sessions.
- Neon Postgres provisioned through the Vercel Marketplace.
- Public read-only browser configuration endpoint at `/api/public/config`.

## Stack
- Vercel hosting and Node.js Functions
- Neon Postgres via the Vercel Marketplace
- Vanilla HTML/CSS/JavaScript PWA
- HMAC-signed, expiring session cookie; same-origin mutation checks

## Setup
1. Install the Neon integration from the Vercel Marketplace and connect it to the `aether-admin` project. Choose the free plan; no paid tier is required.
2. Run `migrations/0002_postgres.sql` in the Neon SQL editor connected to the production database.
3. In Vercel Project Settings → Environment Variables, set:
   - `ADMIN_PASSWORD`: a strong password of at least 16 characters.
   - `SESSION_SECRET`: a random secret of at least 32 bytes.
   - `ADMIN_EMAIL`: optional display identity for the audit log.
   Ensure the secret variables are added to Production, Preview and Development as appropriate.
4. Redeploy the project.
5. Verify `/api/health` returns `{ "ok": true, "database": "connected" }`, then sign in at the production domain.

Never commit passwords, session secrets or database URLs. Keep all secrets in Vercel encrypted environment variables.

## Browser connection
Aether Browser calls the public `/api/public/config` endpoint on startup and resume. The browser applies only explicitly supported settings, displays maintenance notices, and surfaces new announcements/releases. Anonymous telemetry is disabled by default and can only be sent after the user opts in. It contains a random app-scoped device ID and an allowlisted event type, app version and platform—never browsing history, URLs, search queries or page content.

## Local checks
- `npm install`
- `npm run check`
