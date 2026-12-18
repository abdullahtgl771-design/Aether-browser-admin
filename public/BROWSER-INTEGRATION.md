# Aether Browser integration contract

The Android app and admin console are separate deployments. The browser reads public configuration from the Vercel-hosted API.

## Public configuration
GET `https://aether-admin-abdullah-hossain.vercel.app/api/public/config`

The response contains only public values:
- `maintenance`: boolean
- `maintenance_message`: string
- `remote_config`: JSON object
- `announcement`: latest active announcement or null
- `latest_release`: latest published release or null
- `updated_at`: ISO timestamp

The endpoint supports cross-origin GET requests. It never returns admin credentials, sessions or audit records.

## Browser behaviour
- Fetch configuration on app startup and resume.
- Keep the browser usable if the API is offline.
- Apply only supported remote config keys; ignore unknown keys.
- Show maintenance messages and new announcements.
- Offer a release download only for HTTPS links.
- Telemetry is opt-in, off by default, and sends only an app-scoped random ID, allowlisted event type, app version and platform.
- Never send browsing history, visited URLs, page titles, search queries or personal content.

## Telemetry
POST `/api/telemetry` accepts only `app_open`, `remote_config_applied`, and `maintenance_shown`. Requests are rate-limited per app-scoped device ID.

## Admin endpoints
Admin routes require a valid Vercel session cookie. The password is checked only server-side. The Android app must never contain admin credentials or call protected admin routes.
