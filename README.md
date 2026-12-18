# Aether Admin

A private, installable OLED-dark control centre for Aether Browser. This is a separate project and can be updated independently from the Android browser app.

## What is included
- Responsive PWA dashboard with the Aether Browser launcher icon and **Admin** install label.
- Overview for real browser telemetry, system state, latest announcement and release.
- Maintenance mode and remote configuration editor.
- Announcement publishing and release management.
- Admin audit log.
- Cloudflare Worker API, D1 schema and Cloudflare Access authentication.
- Public, read-only browser configuration endpoint at /api/public/config.

> Analytics intentionally show zero/empty states until Aether Browser is integrated. Remote controls do not affect an already-installed browser build until that build reads the public config endpoint and implements the relevant setting.

## Stack
- Cloudflare Workers + Workers Static Assets
- Cloudflare D1
- Cloudflare Access for owner-only sign-in
- TypeScript Worker + jose
- Vanilla HTML/CSS/JavaScript PWA

## Cloudflare setup

1. Create a D1 database named **aether-browser-admin** in the Cloudflare dashboard.
2. Apply the SQL in migrations/0001_initial.sql to that database.
3. Update wrangler.jsonc:
   - Replace database_id with the D1 database ID.
   - Set TEAM_DOMAIN to your Cloudflare Access team domain.
   - Set ACCESS_AUD to the Access application's audience tag.
   - Set ADMIN_EMAILS to the exact owner email(s), comma-separated.
4. Create a Cloudflare Access self-hosted application for the admin hostname. Add an Allow policy for only the owner email(s). Protect the full hostname, including the Worker API.
5. Connect this GitHub repository to Cloudflare Workers Builds, or deploy from a trusted local environment with the Wrangler configuration in this repository.
6. Install dependencies and deploy:
   - npm install
   - npx wrangler deploy
7. Confirm /api/health reports database connected, then open the protected admin hostname.

Do not commit Access tokens, passwords, API keys, .dev.vars or environment-specific secrets. The Access audience and team domain are configuration values; the allowlist should contain only trusted administrator addresses.

## Local checks
- npm install
- npm run check

For local Worker development, configure the D1 binding and Access test identity in a local-only environment. Never add a development bypass to production authentication.

## Browser integration
See public/BROWSER-INTEGRATION.md for the API contract and the remaining Aether Browser changes required before remote controls and analytics become live.
