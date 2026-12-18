# Aether Admin Dashboard Implementation Plan

> REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax for tracking.

**Goal:** Build a secure, OLED-dark, installable Aether Browser admin dashboard in its own repository.

**Architecture:** Cloudflare Worker serves the PWA and API; D1 stores settings, announcements, releases, telemetry and audit history. Cloudflare Access authenticates the owner, and the Worker verifies the JWT and email allowlist.

**Tech Stack:** HTML, CSS, vanilla JavaScript PWA, TypeScript Cloudflare Worker, D1, jose, TypeScript checks.

**Spec:** docs/superpowers/specs/2026-12-19-aether-admin-design.md

## Global Constraints
- OLED-only dark theme; no light mode or theme switch.
- App manifest name is Aether Admin and short name is Admin.
- Reuse the Aether Browser launcher icon.
- Never show fabricated telemetry as live data.
- No passwords, API keys, Access tokens, or secrets in source control.
- Remote settings only affect Browser features after Browser-side integration.

## Review Focus
- Missing/invalid Access JWT returns 401/403 and never exposes admin data.
- Valid Access identity not in ADMIN_EMAILS is rejected.
- Invalid JSON, overlong text, and unsafe release URLs are rejected.
- Empty D1 tables produce honest empty states, not fabricated metrics.
- Public config omits admin-only and secret fields.

---

### Task 1: Project shell and PWA
Files: public/index.html, public/styles.css, public/app.js, public/manifest.webmanifest, public/sw.js, public/icons/aether-icon-192.png

- [ ] Build responsive OLED-only app shell with sections and accessible controls.
- [ ] Add Aether Browser icon and Admin install label.
- [ ] Add offline shell caching; never cache API responses.
- [ ] Verify JavaScript syntax and PWA manifest fields.

### Task 2: Worker API and D1
Files: worker/index.ts, schema.sql, wrangler.jsonc, package.json, tsconfig.json

- [ ] Define settings, announcements, releases, telemetry and audit tables.
- [ ] Verify Access JWT, audience, issuer and email allowlist.
- [ ] Implement admin overview/settings/announcement/release/activity endpoints.
- [ ] Implement safe public config endpoint for the Browser app.
- [ ] Type-check Worker and validate API behavior.

### Task 3: Integration and operator documentation
Files: README.md, docs/BROWSER-INTEGRATION.md, .github/workflows/check.yml

- [ ] Document Cloudflare D1, Worker, Access and secret setup.
- [ ] Document Browser-side remote-config and telemetry integration contract.
- [ ] Add CI checks for frontend syntax and Worker TypeScript.
- [ ] Verify repository tree and ensure no credentials are committed.
