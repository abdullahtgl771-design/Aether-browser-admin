# Aether Browser integration contract

The admin console and browser app are separate deployments. This API is ready to publish configuration, announcements and release metadata, but a browser build must explicitly fetch and apply them.

## Public configuration

Request:

GET https://YOUR-ADMIN-HOST/api/public/config

No admin token is required. The endpoint returns only public, non-secret data:

- maintenance: boolean
- maintenance_message: string
- remote_config: JSON object
- announcement: latest active announcement or null
- latest_release: latest published release or null
- updated_at: ISO timestamp

Example response:

    {
      "maintenance": false,
      "maintenance_message": "Aether Browser is temporarily under maintenance.",
      "remote_config": {
        "homepage_discover": true,
        "homepage_shortcuts": true,
        "force_update": false
      },
      "announcement": null,
      "latest_release": null,
      "updated_at": "2026-12-19T00:00:00.000Z"
    }

The endpoint allows cross-origin GET requests because the Android browser and admin panel are hosted separately. It does not expose the admin email allowlist or audit history.

## Browser-side work still required

1. Fetch the endpoint on browser startup and periodically refresh it with a reasonable cache interval.
2. If maintenance is true, show the maintenance_message in the browser UI. Keep a safe offline fallback if the endpoint is unavailable.
3. Apply only remote_config keys that the browser app explicitly supports. Unknown keys must be ignored.
4. Display the active announcement and latest_release only in the browser UI surfaces designed for them.
5. Add a privacy notice and an opt-out/consent decision before sending analytics.
6. If analytics are enabled, send a minimal event schema to a dedicated, rate-limited ingestion endpoint. Do not send browsing history, visited URLs, page titles, search queries, or personal content.

## Suggested telemetry schema

The admin dashboard reads telemetry_events and calculates distinct devices, recent events, and event totals. A future ingestion endpoint should accept only:
- device_id: random app-scoped identifier, not an account identifier
- event_type: a small allowlisted event name such as app_open, app_update, or crash_report
- app_version: installed Aether Browser version
- platform: Android version family, not a unique device fingerprint

Telemetry is not live until a separate authenticated/rate-limited ingestion endpoint and the browser-side consent-aware sender are implemented. Do not write directly to D1 from the browser.

## Admin API

All /api/admin/* routes require Cloudflare Access authentication and an email in the server-side ADMIN_EMAILS allowlist. Never embed Access credentials in the browser app.
