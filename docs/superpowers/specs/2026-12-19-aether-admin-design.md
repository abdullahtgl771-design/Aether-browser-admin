# Aether Admin — Design

## Intent
A private, phone-friendly control centre for the separate Aether Browser project. The owner can inspect browser telemetry when the browser integration exists, switch maintenance mode, publish announcements, manage release notes/download links, and edit remote configuration.

## Goals
- Professional, polished dashboard that works on desktop and Android.
- OLED-only dark theme; no light/theme selector.
- Reuse the exact Aether Browser launcher icon; installed app label is **Admin** and full name is **Aether Admin**.
- Secure admin-only API using Cloudflare Access JWT verification plus an explicit email allowlist.
- Cloudflare Workers Static Assets + Workers API + D1; no paid service dependency assumed.
- Clear empty states instead of invented usage numbers.

## Non-goals / constraints
- This admin app cannot change a Browser feature that has no remote-config integration in the Browser app.
- Analytics remain empty until Aether Browser sends telemetry events.
- No public registration, user-facing accounts, or hardcoded passwords/API keys.
- Do not change Aether Browser's app version when the admin dashboard changes.

## Approaches
1. Static PWA + Cloudflare Worker API + D1 — chosen. Small, fast, installable, one origin, and fits the Cloudflare-first/free-tier direction already discussed.
2. Separate frontend and API providers — rejected for this project because it adds hosting and CORS/security setup.
3. Native Android admin APK — rejected for the first release because a private web dashboard is easier to maintain and update independently.

## Design
- OLED black canvas, restrained violet accent, soft borders, premium typography, compact navigation rail on desktop and bottom navigation on mobile.
- Sections: Overview, Browser Controls, Announcements, Releases, Activity.
- Overview shows real D1 telemetry only; if no browser events have arrived, show “Waiting for browser telemetry”.
- Browser Controls stores maintenance mode/message and a JSON remote-config document.
- Announcements and Releases are stored in D1 and exposed through a read-only public browser config endpoint.
- Admin APIs require a valid Cloudflare Access JWT, the configured audience, and an email in ADMIN_EMAILS.
- Public browser config contains only non-secret settings, active announcement and latest release.

## Builder decisions
- Vanilla HTML/CSS/JS PWA to keep it light and dependency-free on the client.
- TypeScript Worker, D1 SQL schema, jose for Access JWT verification.
- App icon copied from Aether Browser's mipmap-xxxhdpi/ic_launcher.png; manifest short_name is Admin.
- Deployment and Access/D1 setup documented; no credentials committed.
