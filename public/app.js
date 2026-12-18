const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { page: "overview", user: null, announcement: false, release: false, settings: null, selectedSetting: "maintenance" };
const api = async (path, options = {}) => {
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) };
  const response = await fetch(path, { ...options, headers, cache: "no-store", credentials: "same-origin" });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    $("#auth-overlay").classList.remove("hidden");
    throw new Error(payload.error || "Admin authentication required");
  }
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
};
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const dateLabel = value => value ? new Date(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z")).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";
const toast = (message, error = false) => {
  const item = document.createElement("div");
  item.className = "toast" + (error ? " error" : "");
  item.textContent = message;
  $("#toast-region").append(item);
  setTimeout(() => item.remove(), 3400);
};
const showPage = page => {
  if (!$("#page-" + page)) return;
  state.page = page;
  $$(".page").forEach(node => node.classList.toggle("active", node.id === "page-" + page));
  $$(".nav-item").forEach(node => node.classList.toggle("active", node.dataset.page === page));
  const label = ({ overview: "Overview", controls: "Browser controls", announcements: "Announcements", releases: "Releases", activity: "Activity log" })[page];
  $("#crumb").textContent = label;
  document.title = label + " · Aether Admin";
  if (page === "controls") loadControls();
  if (page === "announcements") loadAnnouncements();
  if (page === "releases") loadReleases();
  if (page === "activity") loadActivity();
};
const showError = error => toast(error?.message || "Something went wrong", true);
async function loadOverview() {
  try {
    const data = await api("/api/admin/overview");
    $("#active-devices").textContent = data.metrics.activeDevices ? data.metrics.activeDevices.toLocaleString() : "0";
    $("#total-devices").textContent = data.metrics.totalDevices ? data.metrics.totalDevices.toLocaleString() : "0";
    $("#events-today").textContent = data.metrics.events24h ? data.metrics.events24h.toLocaleString() : "0";
    $("#setup-notice").style.display = data.metrics.totalEvents ? "none" : "flex";
    const release = data.latestRelease;
    $("#current-version").textContent = release?.version || "Not set";
    $("#release-status").textContent = release ? "Published " + dateLabel(release.created_at) : "No release published";
    $("#release-latest-version").textContent = release?.version || "Not published";
    $("#release-latest-title").textContent = release?.title || "Publish your first Aether Browser release.";
    $("#database-status").textContent = "Vercel Postgres connected";
    $("#database-health").textContent = "Healthy";
    $("#database-health").className = "status-ok";
    const maintenance = data.settings.maintenance_mode === "true";
    $("#maintenance-summary").textContent = maintenance ? "Browser maintenance is enabled" : "Currently disabled";
    $("#maintenance-health").textContent = maintenance ? "Active" : "Off";
    $("#maintenance-health").style.color = maintenance ? "var(--amber)" : "var(--green)";
    renderChart(data.eventsByDay || []);
    const announcement = data.latestAnnouncement;
    $("#latest-announcement").textContent = announcement?.title ? announcement.title + " — " + announcement.body : "No active announcement published.";
    state.user = data.user;
    if (data.user?.email) {
      $("#admin-email").textContent = data.user.email;
      $("#user-short").textContent = data.user.email.split("@")[0];
      $("#avatar").textContent = data.user.email.charAt(0).toUpperCase();
      $(".avatar.small").textContent = data.user.email.charAt(0).toUpperCase();
    }
  } catch (error) { if (!$("#auth-overlay").classList.contains("hidden")) return; showError(error); }
}
function renderChart(rows) {
  const root = $("#activity-chart");
  if (!rows.length || rows.every(row => !Number(row.count))) {
    root.innerHTML = '<div class="empty-chart"><span class="empty-icon">⌁</span><strong>No activity yet</strong><small>Connect Aether Browser to start seeing usage.</small></div>';
    return;
  }
  const max = Math.max(1, ...rows.map(row => Number(row.count)));
  root.innerHTML = rows.map(row => {
    const height = Math.max(4, Number(row.count) / max * 135);
    const day = new Date(row.day + "T12:00:00").toLocaleDateString([], { weekday: "short" });
    return '<div class="bar-col" title="' + escapeHtml(row.day) + ': ' + Number(row.count) + ' events"><div class="bar" style="height:' + height + 'px"></div><small>' + escapeHtml(day) + '</small></div>';
  }).join("");
  $(".chart-axis").style.display = "none";
}
async function loadControls() {
  try {
    const data = await api("/api/admin/settings");
    let remoteConfig = {};
    try { remoteConfig = JSON.parse(data.settings.remote_config || "{}"); } catch {}
    state.settings = {
      maintenance_mode: data.settings.maintenance_mode === "true",
      maintenance_message: data.settings.maintenance_message || "",
      remote_config: {
        homepage_discover: remoteConfig.homepage_discover !== false,
        homepage_shortcuts: remoteConfig.homepage_shortcuts !== false
      }
    };
    renderSettingList();
    showSettingDetail(state.selectedSetting, false);
  } catch (error) { showError(error); }
}
const settingDefinitions = [
  { id: "maintenance", number: "01", title: "Maintenance mode", description: "Show a maintenance notice in the browser", icon: "◷" },
  { id: "discover", number: "02", title: "Homepage Discover", description: "Show or hide the Discover feed", icon: "✧" },
  { id: "shortcuts", number: "03", title: "Homepage shortcuts", description: "Show or hide website shortcuts", icon: "▦" }
];
function settingEnabled(id) {
  if (!state.settings) return false;
  if (id === "maintenance") return state.settings.maintenance_mode;
  return state.settings.remote_config[id === "discover" ? "homepage_discover" : "homepage_shortcuts"] !== false;
}
function renderSettingList() {
  const root = $("#setting-list");
  if (!root || !state.settings) return;
  root.innerHTML = '<div class="setting-list-heading"><span>ALL SETTINGS</span><small>3 OPTIONS</small></div>' + settingDefinitions.map(item =>
    '<button type="button" class="setting-row ' + (state.selectedSetting === item.id ? "selected" : "") + '" data-open-setting="' + item.id + '">' +
      '<span class="setting-number">' + item.number + '</span><span class="setting-icon">' + item.icon + '</span>' +
      '<span class="setting-row-copy"><strong>' + item.title + '</strong><small>' + item.description + '</small></span>' +
      '<span class="setting-row-state ' + (settingEnabled(item.id) ? "is-on" : "") + '">' + (settingEnabled(item.id) ? "ON" : "OFF") + '</span><span class="setting-chevron">›</span></button>'
  ).join("");
}
function showSettingDetail(id, scroll = true) {
  const item = settingDefinitions.find(x => x.id === id);
  if (!item || !state.settings) return;
  state.selectedSetting = id;
  renderSettingList();
  const enabled = settingEnabled(id);
  const detail = $("#setting-detail");
  const isMaintenance = id === "maintenance";
  const description = isMaintenance
    ? "When enabled, Aether Browser displays your maintenance message after its next cloud sync. It does not uninstall or erase browser data."
    : id === "discover"
      ? "Control the Discover news/feed card on the Aether Browser homepage."
      : "Control the website shortcut grid on the Aether Browser homepage.";
  detail.innerHTML = '<div class="detail-top"><div><p class="eyebrow">SETTING ' + item.number + '</p><h2>' + item.title + '</h2><p>' + description + '</p></div><span class="detail-state ' + (enabled ? "is-on" : "") + '">' + (enabled ? "ENABLED" : "DISABLED") + '</span></div>' +
    '<div class="setting-control-card"><div class="setting-control-copy"><strong>' + (isMaintenance ? "Enable maintenance notice" : enabled ? "Feature is enabled" : "Feature is disabled") + '</strong><p>' + (isMaintenance ? "Turn this on to show the message below in the browser." : "Turn this switch on or off, then the browser applies it after syncing.") + '</p></div>' +
    '<label class="large-switch"><input type="checkbox" data-setting-toggle="' + id + '" ' + (enabled ? "checked" : "") + '><span></span></label></div>' +
    (isMaintenance ? '<div class="setting-message"><label class="field-label" for="maintenance-message">Maintenance message</label><textarea id="maintenance-message" rows="4" maxlength="280" placeholder="Tell users what is happening…">' + escapeHtml(state.settings.maintenance_message) + '</textarea><button class="button button-primary" id="save-maintenance-message">Save message <span>→</span></button></div>' : '<div class="setting-preview"><span class="preview-mark">✓</span><div><strong>Applied by Aether Browser</strong><p>' + (id === "discover" ? "The Discover feed card will be shown or hidden on the homepage." : "The shortcut grid will be shown or hidden on the homepage.") + '</p></div></div>');
  if (scroll && window.matchMedia("(max-width: 720px)").matches) detail.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function updateOneSetting(id, enabled) {
  if (!state.settings) return;
  const next = {
    maintenance_mode: state.settings.maintenance_mode,
    maintenance_message: state.settings.maintenance_message,
    remote_config: { ...state.settings.remote_config }
  };
  if (id === "maintenance") next.maintenance_mode = enabled;
  else next.remote_config[id === "discover" ? "homepage_discover" : "homepage_shortcuts"] = enabled;
  const toggle = $('[data-setting-toggle="' + id + '"]');
  if (toggle) toggle.disabled = true;
  try {
    await api("/api/admin/settings", { method: "PUT", body: JSON.stringify(next) });
    state.settings = next;
    toast("Setting updated. Browser will sync shortly.");
    renderSettingList();
    showSettingDetail(id, false);
    loadOverview();
  } catch (error) {
    showError(error);
    await loadControls();
  }
}
async function saveMaintenanceMessage() {
  if (!state.settings) return;
  const next = { ...state.settings, remote_config: { ...state.settings.remote_config }, maintenance_message: $("#maintenance-message").value.trim() };
  try {
    await api("/api/admin/settings", { method: "PUT", body: JSON.stringify(next) });
    state.settings = next;
    toast("Maintenance message saved");
    showSettingDetail("maintenance", false);
  } catch (error) { showError(error); }
}
function setModal(type) {
  state.modalType = type;
  const isAnnouncement = type === "announcement";
  $("#modal-eyebrow").textContent = isAnnouncement ? "COMMUNICATION" : "DISTRIBUTION";
  $("#modal-title").textContent = isAnnouncement ? "New announcement" : "Publish release";
  $("#modal-submit").innerHTML = isAnnouncement ? "Publish announcement <span>→</span>" : "Publish release <span>→</span>";
  $("#modal-fields").innerHTML = isAnnouncement
    ? '<label class="field-label" for="record-title">Title</label><input id="record-title" name="title" type="text" maxlength="90" required placeholder="A short, clear headline"><label class="field-label" for="record-body">Message</label><textarea id="record-body" name="body" rows="5" maxlength="600" required placeholder="Write the message users should see…"></textarea><label class="field-label check-field"><input type="checkbox" name="active" checked> Publish immediately</label>'
    : '<label class="field-label" for="record-version">Version</label><input id="record-version" name="version" type="text" maxlength="32" required placeholder="1.0.0"><label class="field-label" for="record-title">Release title</label><input id="record-title" name="title" type="text" maxlength="90" required placeholder="Aether Browser 1.0"><label class="field-label" for="record-notes">Release notes</label><textarea id="record-notes" name="notes" rows="4" maxlength="2000" required placeholder="What changed in this release?"></textarea><label class="field-label" for="record-url">Download URL (HTTPS)</label><input id="record-url" name="download_url" type="url" required placeholder="https://…"><label class="field-label" for="record-min">Minimum supported version (optional)</label><input id="record-min" name="min_supported_version" type="text" maxlength="32" placeholder="1.0.0">';
  $("#record-dialog").showModal();
}
async function submitRecord(event) {
  event.preventDefault();
  const form = new FormData($("#record-form"));
  const value = Object.fromEntries(form.entries());
  try {
    if (state.modalType === "announcement") {
      value.active = form.has("active");
      await api("/api/admin/announcements", { method: "POST", body: JSON.stringify(value) });
      toast("Announcement published");
      await loadAnnouncements();
    } else {
      await api("/api/admin/releases", { method: "POST", body: JSON.stringify(value) });
      toast("Release published");
      await loadReleases();
      loadOverview();
    }
    $("#record-dialog").close();
  } catch (error) { showError(error); }
}
async function loadAnnouncements() {
  try {
    const data = await api("/api/admin/announcements");
    $("#announcement-list").innerHTML = data.announcements.length ? data.announcements.map(item => '<article class="record-card"><div class="record-icon">◉</div><div class="record-main"><h3>' + escapeHtml(item.title) + '</h3><p>' + escapeHtml(item.body) + '</p><div class="record-meta"><span>Created ' + escapeHtml(dateLabel(item.created_at)) + '</span><span>ID ' + escapeHtml(item.id.slice(0, 8)) + '</span></div></div><div class="record-actions"><span class="status-tag ' + (item.active ? "" : "inactive") + '">' + (item.active ? "ACTIVE" : "INACTIVE") + '</span><button class="mini-button" data-toggle-announcement="' + escapeHtml(item.id) + '" data-active="' + (item.active ? "1" : "0") + '">' + (item.active ? "Disable" : "Activate") + '</button><button class="mini-button danger" data-delete-announcement="' + escapeHtml(item.id) + '">Delete</button></div></article>').join("") : '<div class="empty-state">No announcements yet. Publish your first message when you are ready.</div>';
  } catch (error) { showError(error); }
}
async function loadReleases() {
  try {
    const data = await api("/api/admin/releases");
    $("#release-list").innerHTML = data.releases.length ? data.releases.map(item => '<article class="record-card"><div class="record-icon">⇧</div><div class="record-main"><h3>' + escapeHtml(item.title) + ' <span class="muted-label">v' + escapeHtml(item.version) + '</span></h3><p>' + escapeHtml(item.notes) + '</p><div class="record-meta"><span>Published ' + escapeHtml(dateLabel(item.created_at)) + '</span><span>Min version: ' + escapeHtml(item.min_supported_version || "Not specified") + '</span><a href="' + escapeHtml(item.download_url) + '" target="_blank" rel="noreferrer">Download ↗</a></div></div><div class="record-actions"><span class="status-tag">PUBLISHED</span></div></article>').join("") : '<div class="empty-state">No releases published yet. Your release history will appear here.</div>';
  } catch (error) { showError(error); }
}
async function loadActivity() {
  try {
    const data = await api("/api/admin/activity");
    $("#activity-rows").innerHTML = data.items.length ? data.items.map(item => '<tr><td>' + escapeHtml(item.action.replaceAll("_", " ")) + '</td><td>' + escapeHtml(item.detail || "—") + '</td><td>' + escapeHtml(item.actor_email) + '</td><td>' + escapeHtml(dateLabel(item.created_at)) + '</td></tr>').join("") : '<tr><td colspan="4" class="table-empty">No admin actions recorded yet.</td></tr>';
  } catch (error) { showError(error); }
}
document.addEventListener("click", async event => {
  const pageButton = event.target.closest("[data-page]");
  if (pageButton) showPage(pageButton.dataset.page);
  const settingButton = event.target.closest("[data-open-setting]");
  if (settingButton) showSettingDetail(settingButton.dataset.openSetting);
  const toggle = event.target.closest("[data-toggle-announcement]");
  if (toggle) {
    try { await api("/api/admin/announcements/" + encodeURIComponent(toggle.dataset.toggleAnnouncement), { method: "PATCH", body: JSON.stringify({ active: toggle.dataset.active !== "1" }) }); toast("Announcement updated"); loadAnnouncements(); }
    catch (error) { showError(error); }
  }
  const remove = event.target.closest("[data-delete-announcement]");
  if (remove && confirm("Delete this announcement?")) {
    try { await api("/api/admin/announcements/" + encodeURIComponent(remove.dataset.deleteAnnouncement), { method: "DELETE" }); toast("Announcement deleted"); loadAnnouncements(); }
    catch (error) { showError(error); }
  }
});
document.addEventListener("change", event => {
  const toggle = event.target.closest("[data-setting-toggle]");
  if (toggle) updateOneSetting(toggle.dataset.settingToggle, toggle.checked);
});
document.addEventListener("click", event => {
  if (event.target.closest("#save-maintenance-message")) saveMaintenanceMessage();
});
$("#format-json").addEventListener("click", () => {
  try { $("#remote-config").value = JSON.stringify(JSON.parse($("#remote-config").value), null, 2); $("#config-validation").textContent = "Valid JSON"; }
  catch { $("#config-validation").textContent = "Invalid JSON"; }
});
$("#remote-config").addEventListener("input", () => {
  try { JSON.parse($("#remote-config").value); $("#config-validation").textContent = "Valid JSON"; }
  catch { $("#config-validation").textContent = "Invalid JSON"; }
});
$("#new-announcement").addEventListener("click", () => setModal("announcement"));
$("#new-release").addEventListener("click", () => setModal("release"));
$("#record-form").addEventListener("submit", submitRecord);
$("#refresh-btn").addEventListener("click", () => { loadOverview(); if (state.page !== "overview") showPage(state.page); });
$("#overview-refresh").addEventListener("click", loadOverview);
$("#activity-refresh").addEventListener("click", loadActivity);
$("#login-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#login-submit");
  const password = $("#login-password").value;
  button.disabled = true;
  button.textContent = "Signing in…";
  try {
    const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) });
    $("#login-password").value = "";
    $("#auth-overlay").classList.add("hidden");
    state.user = result.user;
    await loadOverview();
    toast("Welcome back");
  } catch (error) {
    $("#login-error").textContent = error.message || "Unable to sign in";
    $("#login-error").classList.remove("hidden");
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
});
$("#login-password").addEventListener("input", () => $("#login-error").classList.add("hidden"));
$("#date-chip").textContent = new Date().toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
$("#today-label").textContent = new Date().toLocaleDateString([], { weekday: "long" }).toUpperCase();
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
async function start() {
  try {
    const data = await api("/api/auth/me");
    state.user = data.user;
    if (data.user?.email) {
      $("#admin-email").textContent = data.user.email;
      $("#user-short").textContent = data.user.email.split("@")[0];
      $("#avatar").textContent = data.user.email.charAt(0).toUpperCase();
      $(".avatar.small").textContent = data.user.email.charAt(0).toUpperCase();
    }
    $("#auth-overlay").classList.add("hidden");
    await loadOverview();
  } catch (error) {
    if (!$("#auth-overlay").classList.contains("hidden")) return;
    showError(error);
  }
}
start();