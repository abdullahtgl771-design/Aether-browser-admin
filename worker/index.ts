import { createRemoteJWKSet, jwtVerify } from "jose";

interface D1Result<T = Record<string, unknown>> { results?: T[]; meta: { changes: number }; }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}
interface D1Database { prepare(query: string): D1Statement; }
interface Fetcher { fetch(request: Request): Promise<Response>; }
interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ADMIN_EMAILS: string;
}
type AdminIdentity = { email: string; name?: string };
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let cachedIssuer = "";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
const fail = (message: string, status = 400, headers: Record<string, string> = {}) => json({ error: message }, status, headers);
const publicHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "Content-Type",
  "cache-control": "no-store"
};
const readBody = async (request: Request) => {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 16_000) throw new Error("Request body is too large");
  const body = await request.json() as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("A JSON object is required");
  return body as Record<string, unknown>;
};
const settingsMap = async (env: Env) => {
  const result = await env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  return Object.fromEntries((result.results || []).map(row => [row.key, row.value]));
};
const audit = async (env: Env, user: AdminIdentity, action: string, detail = "") => {
  await env.DB.prepare("INSERT INTO admin_audit (id, actor_email, action, detail) VALUES (?, ?, ?, ?)")
    .bind(crypto.randomUUID(), user.email, action, detail.slice(0, 240)).run();
};
async function requireAdmin(request: Request, env: Env): Promise<AdminIdentity | Response> {
  if (!env.TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAILS) return fail("Admin authentication is not configured", 503);
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return fail("Cloudflare Access sign-in required", 401);
  const issuer = env.TEAM_DOMAIN.replace(/\/$/, "");
  try {
    if (!cachedJwks || cachedIssuer !== issuer) {
      cachedJwks = createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
      cachedIssuer = issuer;
    }
    const { payload } = await jwtVerify(token, cachedJwks, { issuer, audience: env.ACCESS_AUD });
    const email = String(payload.email || "").trim().toLowerCase();
    const allowed = env.ADMIN_EMAILS.split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
    if (!email || !allowed.includes(email)) return fail("This account is not allowed to access Aether Admin", 403);
    return { email, name: typeof payload.name === "string" ? payload.name : undefined };
  } catch {
    return fail("Your secure session is invalid or expired. Sign in again.", 401);
  }
}
async function publicConfig(env: Env) {
  const settings = await settingsMap(env);
  const [announcement, release] = await Promise.all([
    env.DB.prepare("SELECT id, title, body, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 1").first(),
    env.DB.prepare("SELECT version, title, notes, download_url, min_supported_version, created_at FROM releases WHERE published = 1 ORDER BY created_at DESC LIMIT 1").first()
  ]);
  let remoteConfig: Record<string, unknown> = {};
  try { remoteConfig = JSON.parse(settings.remote_config || "{}") as Record<string, unknown>; } catch { /* malformed stored config is ignored */ }
  return {
    maintenance: settings.maintenance_mode === "true",
    maintenance_message: settings.maintenance_message || "",
    remote_config: remoteConfig,
    announcement: announcement || null,
    latest_release: release || null,
    updated_at: new Date().toISOString()
  };
}
async function handleAdmin(request: Request, env: Env, user: AdminIdentity, url: URL): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/admin/me" && method === "GET") return json({ user });
  if (path === "/api/admin/overview" && method === "GET") {
    const [settings, counts, days, latestAnnouncement, latestRelease] = await Promise.all([
      settingsMap(env),
      env.DB.prepare("SELECT COUNT(DISTINCT device_id) AS totalDevices, COUNT(DISTINCT CASE WHEN created_at >= datetime('now','-1 day') THEN device_id END) AS activeDevices, COUNT(CASE WHEN created_at >= datetime('now','-1 day') THEN 1 END) AS events24h, COUNT(*) AS totalEvents FROM telemetry_events").first<Record<string, number>>(),
      env.DB.prepare("SELECT date(created_at) AS day, COUNT(*) AS count FROM telemetry_events WHERE created_at >= datetime('now','-6 day') GROUP BY date(created_at) ORDER BY day").all(),
      env.DB.prepare("SELECT id, title, body, active, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 1").first(),
      env.DB.prepare("SELECT id, version, title, notes, download_url, min_supported_version, created_at FROM releases WHERE published = 1 ORDER BY created_at DESC LIMIT 1").first()
    ]);
    return json({
      user,
      settings,
      metrics: {
        totalDevices: Number(counts?.totalDevices || 0),
        activeDevices: Number(counts?.activeDevices || 0),
        events24h: Number(counts?.events24h || 0),
        totalEvents: Number(counts?.totalEvents || 0)
      },
      eventsByDay: days.results || [],
      latestAnnouncement,
      latestRelease
    });
  }
  if (path === "/api/admin/settings" && method === "GET") return json({ settings: await settingsMap(env) });
  if (path === "/api/admin/settings" && method === "PUT") {
    const body = await readBody(request);
    if (typeof body.maintenance_mode !== "boolean") return fail("maintenance_mode must be true or false");
    if (typeof body.maintenance_message !== "string" || body.maintenance_message.length > 280) return fail("Maintenance message must be 280 characters or fewer");
    if (!body.remote_config || typeof body.remote_config !== "object" || Array.isArray(body.remote_config)) return fail("remote_config must be a JSON object");
    const entries = [
      ["maintenance_mode", String(body.maintenance_mode)],
      ["maintenance_message", body.maintenance_message.trim()],
      ["remote_config", JSON.stringify(body.remote_config)]
    ];
    for (const [key, value] of entries) {
      await env.DB.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')")
        .bind(key, value).run();
    }
    await audit(env, user, "settings_updated", "Maintenance: " + String(body.maintenance_mode));
    return json({ ok: true });
  }
  if (path === "/api/admin/announcements" && method === "GET") {
    const result = await env.DB.prepare("SELECT id, title, body, active, created_at, updated_at FROM announcements ORDER BY created_at DESC LIMIT 100").all();
    return json({ announcements: result.results || [] });
  }
  if (path === "/api/admin/announcements" && method === "POST") {
    const body = await readBody(request);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const message = typeof body.body === "string" ? body.body.trim() : "";
    if (!title || title.length > 90 || !message || message.length > 600) return fail("Add a title (max 90 characters) and message (max 600 characters)");
    const id = crypto.randomUUID();
    const active = body.active === false || body.active === "false" ? 0 : 1;
    await env.DB.prepare("INSERT INTO announcements (id, title, body, active) VALUES (?, ?, ?, ?)")
      .bind(id, title, message, active).run();
    await audit(env, user, "announcement_created", title);
    return json({ ok: true, id }, 201);
  }
  const announcementMatch = path.match(/^\/api\/admin\/announcements\/([a-f0-9-]+)$/i);
  if (announcementMatch && method === "PATCH") {
    const body = await readBody(request);
    if (typeof body.active !== "boolean") return fail("active must be true or false");
    const result = await env.DB.prepare("UPDATE announcements SET active = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(body.active ? 1 : 0, announcementMatch[1]).run();
    if (!result.meta.changes) return fail("Announcement not found", 404);
    await audit(env, user, "announcement_status_changed", announcementMatch[1]);
    return json({ ok: true });
  }
  if (announcementMatch && method === "DELETE") {
    const result = await env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(announcementMatch[1]).run();
    if (!result.meta.changes) return fail("Announcement not found", 404);
    await audit(env, user, "announcement_deleted", announcementMatch[1]);
    return json({ ok: true });
  }
  if (path === "/api/admin/releases" && method === "GET") {
    const result = await env.DB.prepare("SELECT id, version, title, notes, download_url, min_supported_version, published, created_at FROM releases ORDER BY created_at DESC LIMIT 100").all();
    return json({ releases: result.results || [] });
  }
  if (path === "/api/admin/releases" && method === "POST") {
    const body = await readBody(request);
    const version = typeof body.version === "string" ? body.version.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    const download = typeof body.download_url === "string" ? body.download_url.trim() : "";
    let safeUrl: URL;
    try { safeUrl = new URL(download); } catch { return fail("Enter a valid HTTPS download URL"); }
    if (!version || version.length > 32 || !title || title.length > 90 || !notes || notes.length > 2000 || safeUrl.protocol !== "https:") {
      return fail("Version, title, release notes and a valid HTTPS download URL are required");
    }
    const minVersion = typeof body.min_supported_version === "string" ? body.min_supported_version.trim().slice(0, 32) : "";
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO releases (id, version, title, notes, download_url, min_supported_version, published) VALUES (?, ?, ?, ?, ?, ?, 1)")
      .bind(id, version, title, notes, safeUrl.toString(), minVersion || null).run();
    await audit(env, user, "release_published", "v" + version);
    return json({ ok: true, id }, 201);
  }
  if (path === "/api/admin/activity" && method === "GET") {
    const result = await env.DB.prepare("SELECT id, actor_email, action, detail, created_at FROM admin_audit ORDER BY created_at DESC LIMIT 50").all();
    return json({ items: result.results || [] });
  }
  return fail("Admin endpoint not found", 404);
}
async function handleTelemetry(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody(request);
    const deviceId = typeof body.device_id === "string" ? body.device_id : "";
    const eventType = typeof body.event_type === "string" ? body.event_type : "";
    const appVersion = typeof body.app_version === "string" ? body.app_version.slice(0, 32) : "";
    const platform = typeof body.platform === "string" ? body.platform.slice(0, 24) : "Android";
    const allowedEvents = new Set(["app_open", "remote_config_applied", "maintenance_shown"]);
    if (!/^[a-f0-9-]{36}$/i.test(deviceId) || !allowedEvents.has(eventType)) return fail("Invalid telemetry event", 400);
    await env.DB.prepare("INSERT INTO telemetry_events (id, device_id, event_type, app_version, platform) VALUES (?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), deviceId, eventType, appVersion, platform).run();
    return json({ ok: true }, 202);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return fail(message === "Request body is too large" ? message : "Unable to accept telemetry", message === "Request body is too large" ? 413 : 400);
  }
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({ ok: true, database: "connected" });
      } catch { return fail("Database unavailable", 503); }
    }
    if (url.pathname === "/api/telemetry") {
      if (request.method !== "POST") return fail("Method not allowed", 405);
      return handleTelemetry(request, env);
    }
    if (url.pathname === "/api/public/config") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: publicHeaders });
      if (request.method !== "GET") return fail("Method not allowed", 405,);
      try { return json(await publicConfig(env), 200, publicHeaders); }
      catch { return fail("Public configuration unavailable", 503, publicHeaders); }
    }
    if (url.pathname.startsWith("/api/admin/")) {
      const user = await requireAdmin(request, env);
      if (user instanceof Response) return user;
      try { return await handleAdmin(request, env, user, url); }
      catch (error) {
        const message = error instanceof Error ? error.message : "Unexpected server error";
        return fail(message === "Request body is too large" ? message : "Unable to complete this admin request", message === "Request body is too large" ? 413 : 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};