// ShopBot server. Three separate surfaces:
//   1. Customer: the chat bubble on the store's own site (/widget.js + /api/chat). Nothing else is visible.
//   2. Business portal (/portal): each store logs in to its own system: conversations, hand-offs (optional), bot settings, install.
//   3. Owner console (/admin): you. All businesses, health, daily bug scan, every conversation, events, usage.
import dns from "node:dns";
import net from "node:net";
import express from "express";
// Render has no outbound IPv6: resolve hosts (Neon, Anthropic) to IPv4 first, or connections fail with ENETUNREACH.
dns.setDefaultResultOrder("ipv4first");
// Node tries each address with a 250ms timeout ("happy eyeballs"); while a crawl keeps the CPU busy that
// drops DB/API connects. One address at a time, with the normal connect timeout.
net.setDefaultAutoSelectFamily(false);
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import * as S from "./store.js";
import * as C from "./convs.js";
import * as db from "./db.js";
import { crawlClient, CRAWLER_VERSION } from "./crawler.js";
import { chat, hasClaude } from "./chat.js";
import { runHealth, latestHealth, checkBusiness } from "./health.js";
import { execFileSync } from "node:child_process";
import { Worker } from "node:worker_threads";

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const OWNER_PASSWORD = process.env.ADMIN_PASSWORD || process.env.ADMIN_TOKEN || "";
const SECRET = process.env.SESSION_SECRET || process.env.ADMIN_TOKEN || crypto.randomBytes(32).toString("hex");
const DAILY_HOUR = Number(process.env.CRAWL_HOUR ?? 3);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb" }));
app.use((req, res, next) => { res.set("X-Content-Type-Options", "nosniff"); res.set("Referrer-Policy", "strict-origin-when-cross-origin"); next(); });

// ---------------- helpers ----------------
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const hitsBy = new Map();
const limiter = (name, max, ms = 60_000) => (req, res, next) => {
  const key = name + ":" + req.ip, t = Date.now();
  const arr = (hitsBy.get(key) || []).filter((x) => t - x < ms);
  if (arr.length >= max) return res.status(429).json({ error: "יותר מדי בקשות, נסו שוב בעוד דקה" });
  arr.push(t); hitsBy.set(key, arr); next();
};
setInterval(() => { const t = Date.now(); for (const [k, v] of hitsBy) if (!v.some((x) => t - x < 3_600_000)) hitsBy.delete(k); }, 600_000).unref();
const cors = (methods) => (req, res, next) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "content-type");
  res.set("Access-Control-Allow-Methods", methods);
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
};
const bizView = (b) => { const { portal, ...rest } = b; return { ...rest, hasPassword: Boolean(portal?.passHash) }; };
const convSummary = (c) => {
  const firstUser = c.messages.find((m) => m.role === "user");
  const last = c.messages.at(-1);
  return { id: c.id, biz: c.biz, started: c.started, updated: c.updated, status: c.status, page: c.page, handoff: c.handoff || null, rating: c.rating || null, errors: c.errors || 0, products: c.products || 0, count: c.messages.filter((m) => m.role === "user").length, first: firstUser?.text?.slice(0, 140) || "", last: last ? { role: last.role, text: String(last.text || "").slice(0, 140) } : null };
};

// ---------------- sessions (signed cookie) ----------------
const sign = (v) => crypto.createHmac("sha256", SECRET).update(v).digest("base64url");
function setSession(res, req, data) {
  const v = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + 14 * 864e5 })).toString("base64url");
  res.cookie("sb_s", v + "." + sign(v), { httpOnly: true, sameSite: "lax", secure: req.secure, maxAge: 14 * 864e5, path: "/" });
}
function session(req) {
  const raw = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith("sb_s="))?.slice(5);
  if (!raw) return null;
  const [v, sig] = raw.split(".");
  if (!v || !sig || sig.length !== sign(v).length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(v)))) return null;
  try { const s = JSON.parse(Buffer.from(v, "base64url").toString()); return s.exp > Date.now() ? s : null; } catch { return null; }
}
const isOwner = (req) => session(req)?.role === "owner" || (OWNER_PASSWORD && req.get("x-admin-token") === OWNER_PASSWORD);
const owner = (req, res, next) => (isOwner(req) ? next() : res.status(401).json({ error: "צריך להתחבר" }));
// The portal: a business sees only itself. The owner can open any business's portal (?biz=).
function portalBiz(req, res, next) {
  const s = session(req);
  const id = s?.role === "biz" ? s.biz : isOwner(req) ? req.query.biz : null;
  const b = id && S.getBusiness(id);
  if (!b) return res.status(401).json({ error: "צריך להתחבר" });
  if (s?.role === "biz" && s.pv !== (b.portal?.passHash || "").slice(-8)) return res.status(401).json({ error: "הסיסמה שונתה, צריך להתחבר מחדש" });
  req.biz = b; req.asOwner = isOwner(req); next();
}

app.post("/api/login", limiter("login", 8), wrap(async (req, res) => {
  const { role, password, biz } = req.body || {};
  if (role === "owner") {
    if (!OWNER_PASSWORD) return res.status(503).json({ error: "לא הוגדרה סיסמת מנהל בשרת (ADMIN_PASSWORD)" });
    const a = Buffer.from(String(password || "")), b = Buffer.from(OWNER_PASSWORD);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { await C.logEvent("warn", "auth", "ניסיון כניסה שגוי לקונסולת המנהל"); return res.status(401).json({ error: "סיסמה שגויה" }); }
    setSession(res, req, { role: "owner" }); return res.json({ ok: true });
  }
  const b = S.getBusiness(String(biz || "").trim().toLowerCase());
  if (!b || !S.checkPassword(password || "", b.portal?.passHash)) return res.status(401).json({ error: "מזהה עסק או סיסמה שגויים" });
  setSession(res, req, { role: "biz", biz: b.id, pv: b.portal.passHash.slice(-8) });
  res.json({ ok: true, biz: b.id });
}));
app.post("/api/logout", (req, res) => { res.clearCookie("sb_s", { path: "/" }); res.json({ ok: true }); });
app.get("/api/me", (req, res) => { const s = session(req); res.json(s ? { role: s.role, biz: s.biz || null } : { role: null }); });

// ======================= 1. CUSTOMER (public) =======================
app.get("/widget.js", (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Cache-Control", "public, max-age=300");
  res.sendFile(path.join(S.ROOT, "public", "widget.js"));
});

app.use("/api/client", cors("GET, OPTIONS"));
app.get("/api/client/:id", wrap(async (req, res) => {
  const b = S.getBusiness(req.params.id);
  if (!b) return res.status(404).json({ error: "not found" });
  // remember where the widget runs (installed check), at most every 10 minutes
  const from = S.hostOf(req.get("origin") || req.get("referer") || "");
  if (from && !/^(localhost|127\.)/.test(from) && (!b.lastSeen || Date.now() - new Date(b.lastSeen.at).getTime() > 600_000)) { b.lastSeen = { at: new Date().toISOString(), host: from }; S.saveBusiness(b).catch(() => {}); }
  res.json({ ...S.publicConfig(b), mode: hasClaude() ? "ai" : "demo" });
}));

// the widget reports where it placed itself (so the portal/console can show "moved away from the accessibility button")
app.use("/api/layout", cors("POST, OPTIONS"));
app.post("/api/layout/:id", limiter("layout", 6), wrap(async (req, res) => {
  const b = S.getBusiness(req.params.id); if (!b) return res.status(404).json({ error: "not found" });
  const l = req.body || {};
  const layout = { at: new Date().toISOString(), side: l.side === "right" ? "right" : "left", bottom: Math.min(400, Math.max(0, Number(l.bottom) || 20)), moved: !!l.moved, obstacles: [].concat(l.obstacles || []).slice(0, 6).map((x) => String(x).slice(0, 60)), host: S.hostOf(req.get("origin") || "") };
  layout.note = layout.moved ? `הבוט הוצב ב${layout.side === "left" ? "שמאל" : "ימין"}${layout.bottom > 30 ? `, ${layout.bottom}px מלמטה` : ""}, כדי לא להסתיר: ${layout.obstacles.join(", ") || "כפתור אחר"}` : "";
  b.layout = layout; await S.saveBusiness(b); res.json({ ok: true });
}));

app.use("/api/chat", cors("POST, OPTIONS"));
// The product the customer is viewing, as read by the widget from the page. It comes from the browser,
// so it is size-limited, must belong to the business's own site, and is treated as page data, not instructions.
function cleanPageProduct(pp, b) {
  if (!pp || typeof pp !== "object" || !pp.name) return null;
  const str = (v, n) => (v == null ? null : String(v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) || null);
  let url;
  try { url = new URL(String(pp.url)); } catch { return null; }
  const host = (h) => h.replace(/^www\./, "");
  try { if (host(url.host) !== host(new URL(b.baseUrl || b.url).host)) return null; } catch { return null; }
  const price = Number(String(pp.price ?? "").replace(/[^\d.]/g, ""));
  const specs = {};
  for (const [k, v] of Object.entries(pp.specs && typeof pp.specs === "object" ? pp.specs : {}).slice(0, 30)) specs[str(k, 60)] = str(v, 120);
  let image = null;
  try { const u = new URL(String(pp.image)); if (u.protocol === "https:") image = u.href; } catch {}
  return {
    id: "page:" + url.origin + url.pathname + url.search, url: url.href, name: str(pp.name, 200), sku: str(pp.sku, 60), brand: str(pp.brand, 80),
    category: null, description: [str(pp.description, 1200), str(pp.pageText, 3000) && `טקסט מעמוד המוצר: ${str(pp.pageText, 3000)}`].filter(Boolean).join("\n\n"), image, price: Number.isFinite(price) && price > 0 ? price : null,
    currency: str(pp.currency, 5) || "ILS", availability: str(pp.availability, 30), specs, available: true,
  };
}

app.post("/api/chat", limiter("chat", 20), wrap(async (req, res) => {
  const { client, conv: convId, text, page, pageProduct } = req.body || {};
  const b = S.getBusiness(client);
  if (!b || b.status !== "active") return res.status(404).json({ error: "הבוט לא פעיל באתר הזה" });
  const msg = String(text || "").trim().slice(0, 2000);
  if (!msg) return res.status(400).json({ error: "empty" });
  const conv = await C.openConv(b.id, convId, { page });
  const n = await C.addMsg(conv, { role: "user", text: msg });
  // a human has (or will) take this chat: the bot stays quiet
  if (conv.status === "waiting" || conv.status === "agent") return res.json({ conv: conv.id, status: conv.status, n, text: null, products: [] });
  const viewing = cleanPageProduct(pageProduct, b);
  // A store that blocks our crawler has no catalog: the bot can still help with the product on screen.
  const catalog = S.loadCatalog(b.id) || (viewing ? { name: b.name, products: [], infoPages: [], lastCrawl: null } : null);
  if (!catalog) return res.json({ conv: conv.id, status: conv.status, n, text: "אני עוד לומדת את האתר 🙂 נסו שוב בעוד כמה דקות.", products: [] });
  const history = conv.messages.filter((m) => (m.role === "user" || m.role === "assistant" || m.role === "agent") && m.text).slice(-14)
    .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));
  while (history.length && history[0].role !== "user") history.shift();
  // merge consecutive same-role turns (API requires alternation)
  const merged = []; for (const h of history) { if (merged.at(-1)?.role === h.role) merged.at(-1).content += "\n" + h.content; else merged.push({ ...h }); }
  const t0 = Date.now();
  try {
    const r = await chat(catalog, merged, b, { viewing });
    if (r.usage) { conv.usage.input += r.usage.input || 0; conv.usage.output += r.usage.output || 0; }
    const n2 = await C.addMsg(conv, { role: "assistant", text: r.text, products: r.products, ms: Date.now() - t0 });
    if (r.handoff && b.handoff?.enabled) await C.requestHuman(conv, r.handoff.reason);
    res.json({ conv: conv.id, status: conv.status, n: n2, text: r.text, products: r.products, mode: r.mode });
  } catch (e) {
    conv.errors = (conv.errors || 0) + 1; await C.save(conv);
    await C.logEvent("error", "chat", `${e?.status || ""} ${e?.message || e}`.trim(), b.id, { conv: conv.id });
    res.status(500).json({ conv: conv.id, error: "שגיאה זמנית, נסו שוב" });
  }
}));

// the widget polls this while a human handles the chat
app.use("/api/conv", cors("GET, POST, OPTIONS"));
app.get("/api/conv/:id", wrap(async (req, res) => {
  const c = await C.getConv(req.params.id);
  if (!c) return res.status(404).json({ error: "not found" });
  const since = Math.max(0, Number(req.query.since) || 0);
  res.json({ status: c.status, n: c.messages.length, messages: c.messages.slice(since).map((m, i) => ({ i: since + i, role: m.role, text: m.text, products: m.products || [] })).filter((m) => m.role !== "user") });
}));
app.post("/api/conv/:id/rate", limiter("rate", 10), wrap(async (req, res) => {
  const c = await C.getConv(req.params.id);
  if (!c) return res.status(404).json({ error: "not found" });
  c.rating = req.body?.rating === "down" ? "down" : "up"; await C.save(c); res.json({ ok: true });
}));

// ======================= 2. BUSINESS PORTAL =======================
app.get("/api/portal/overview", portalBiz, wrap(async (req, res) => {
  const b = req.biz, cat = S.loadCatalog(b.id);
  const convs = await C.listConvs({ biz: b.id }, 1000);
  const health = await latestHealth();
  res.json({
    biz: bizView(b), asOwner: req.asOwner, publicUrl: PUBLIC_URL, mode: hasClaude() ? "ai" : "demo",
    catalog: cat ? { lastCrawl: cat.lastCrawl, products: cat.products.filter((p) => p.available !== false).length, infoPages: cat.infoPages.length, changes: cat.recentChanges.slice(0, 15) } : null,
    crawling: running.has(b.id),
    stats: C.stats(convs), top: C.topQuestions(convs),
    recent: convs.slice(0, 8).map(convSummary),
    health: health?.results?.find((r) => r.biz === b.id) || null,
  });
}));
app.get("/api/portal/convs", portalBiz, wrap(async (req, res) => {
  let list = (await C.listConvs({ biz: req.biz.id }, 500)).map(convSummary);
  if (req.query.status) list = list.filter((c) => (req.query.status === "handoff" ? c.handoff : c.status === req.query.status));
  if (req.query.q) { const q = String(req.query.q); list = list.filter((c) => c.first.includes(q) || c.last?.text.includes(q)); }
  res.json(list);
}));
const ownConv = async (req, res) => { const c = await C.getConv(req.params.id); if (!c || c.biz !== req.biz.id) { res.status(404).json({ error: "not found" }); return null; } return c; };
app.get("/api/portal/convs/:id", portalBiz, wrap(async (req, res) => { const c = await ownConv(req, res); if (c) res.json(c); }));
app.post("/api/portal/convs/:id/:action", portalBiz, wrap(async (req, res) => {
  const c = await ownConv(req, res); if (!c) return;
  const who = String(req.body?.agent || "נציג").slice(0, 40);
  const a = req.params.action;
  if (a === "take") { c.status = "agent"; c.agent = who; await C.addMsg(c, { role: "system", text: `${who} הצטרף/ה לשיחה` }); }
  else if (a === "reply") { const t = String(req.body?.text || "").trim().slice(0, 2000); if (!t) return res.status(400).json({ error: "empty" }); if (c.status !== "agent") { c.status = "agent"; c.agent = who; } await C.addMsg(c, { role: "agent", text: t, agent: who }); }
  else if (a === "bot") { c.status = "bot"; await C.addMsg(c, { role: "system", text: "השיחה חזרה לבוט" }); }
  else if (a === "close") { c.status = "closed"; await C.addMsg(c, { role: "system", text: "השיחה נסגרה" }); }
  else return res.status(400).json({ error: "unknown action" });
  res.json(c);
}));
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]));
function applySettings(b, body) {
  if (body.bot) {
    const bot = pick(body.bot, ["name", "color", "position", "greeting", "tone", "extraInfo"]);
    for (const k in bot) bot[k] = String(bot[k]).slice(0, k === "extraInfo" ? 4000 : 300);
    if (bot.color && !/^#[0-9a-f]{6}$/i.test(bot.color)) delete bot.color;
    if (bot.position && !["auto", "left", "right"].includes(bot.position)) delete bot.position;
    if (bot.position) b.bot.positionSet = true;
    Object.assign(b.bot, bot);
  }
  if (body.handoff) {
    if (body.handoff.enabled !== undefined) b.handoff.enabled = !!body.handoff.enabled;
    if (body.handoff.liveChat !== undefined) b.handoff.liveChat = !!body.handoff.liveChat;
    if (body.handoff.contact) for (const k of ["phone", "whatsapp", "email", "hours"]) if (body.handoff.contact[k] !== undefined) b.handoff.contact[k] = String(body.handoff.contact[k]).slice(0, 120);
  }
}
app.put("/api/portal/settings", portalBiz, wrap(async (req, res) => { applySettings(req.biz, req.body || {}); await S.saveBusiness(req.biz); res.json(bizView(req.biz)); }));
app.post("/api/portal/crawl", portalBiz, limiter("crawl", 3, 600_000), (req, res) => { crawlSafe(req.biz.id); res.json({ started: true }); });

// ======================= 3. OWNER CONSOLE =======================
app.use("/api/admin", owner);
app.get("/api/admin/overview", wrap(async (req, res) => {
  const all = await C.listConvs(null, 3000);
  const health = await latestHealth();
  const events = await C.listEvents({ limit: 30 });
  const businesses = S.listBusinesses().map((b) => {
    const convs = all.filter((c) => c.biz === b.id); const cat = S.loadCatalog(b.id);
    return { ...bizView(b), stats: C.stats(convs), products: cat?.products.filter((p) => p.available !== false).length || 0, lastCrawl: cat?.lastCrawl || null, crawling: running.has(b.id), health: health?.results?.find((r) => r.biz === b.id)?.level || null };
  });
  res.json({ publicUrl: PUBLIC_URL, mode: hasClaude() ? "ai" : "demo", storage: db.backend(), totals: C.stats(all), businesses, health: health ? { at: health.at, platform: health.platform } : null, events });
}));
app.post("/api/admin/businesses", wrap(async (req, res) => {
  const { name, url, platform, plan } = req.body || {};
  let u; try { u = new URL(String(url)); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { return res.status(400).json({ error: "כתובת אתר לא תקינה" }); }
  if (!String(name || "").trim()) return res.status(400).json({ error: "חסר שם עסק" });
  let id = S.slug(req.body.id || u.hostname); while (S.getBusiness(id)) id += "-" + crypto.randomBytes(1).toString("hex");
  const b = S.newBusiness({ id, name: String(name).trim().slice(0, 80), url: u.href, platform: String(platform || "custom").slice(0, 30), plan: String(plan || "trial").slice(0, 30) });
  const password = S.newPassword(); b.portal.passHash = S.hashPassword(password);
  await S.saveBusiness(b);
  await C.logEvent("info", "business", `עסק חדש: ${b.name}`, b.id);
  crawlSafe(b.id);
  res.json({ biz: bizView(b), password });
}));
app.get("/api/admin/businesses/:id", wrap(async (req, res) => {
  const b = S.getBusiness(req.params.id); if (!b) return res.status(404).json({ error: "not found" });
  const convs = await C.listConvs({ biz: b.id }, 1000); const cat = S.loadCatalog(b.id); const h = await latestHealth();
  res.json({ biz: bizView(b), stats: C.stats(convs), top: C.topQuestions(convs), convs: convs.slice(0, 50).map(convSummary), crawling: running.has(b.id),
    catalog: cat ? { lastCrawl: cat.lastCrawl, pagesFetched: cat.pagesFetched, products: cat.products.filter((p) => p.available !== false).length, infoPages: cat.infoPages.length, changes: cat.recentChanges.slice(0, 20) } : null,
    health: h?.results?.find((r) => r.biz === b.id) || null, events: await C.listEvents({ where: { biz: b.id }, limit: 40 }) });
}));
app.put("/api/admin/businesses/:id", wrap(async (req, res) => {
  const b = S.getBusiness(req.params.id); if (!b) return res.status(404).json({ error: "not found" });
  const body = req.body || {};
  if (body.name) b.name = String(body.name).slice(0, 80);
  if (body.url) { try { b.url = new URL(body.url).href; } catch { return res.status(400).json({ error: "כתובת לא תקינה" }); } }
  if (["active", "paused"].includes(body.status)) b.status = body.status;
  if (body.plan) b.plan = String(body.plan).slice(0, 30);
  if (body.platform) b.platform = String(body.platform).slice(0, 30);
  if (body.testMode !== undefined) b.testMode = body.testMode === true || body.testMode === "on" || body.testMode === "true";
  if (body.maxPages) b.maxPages = Math.min(20000, Math.max(10, Number(body.maxPages) || 1500));
  applySettings(b, body);
  await S.saveBusiness(b); res.json(bizView(b));
}));
app.post("/api/admin/businesses/:id/password", wrap(async (req, res) => {
  const b = S.getBusiness(req.params.id); if (!b) return res.status(404).json({ error: "not found" });
  const password = S.newPassword(); b.portal.passHash = S.hashPassword(password); await S.saveBusiness(b);
  res.json({ password });
}));
app.post("/api/admin/businesses/:id/crawl", (req, res) => { if (!S.getBusiness(req.params.id)) return res.status(404).json({ error: "not found" }); crawlSafe(req.params.id); res.json({ started: true }); });
app.post("/api/admin/businesses/:id/check", wrap(async (req, res) => { const b = S.getBusiness(req.params.id); if (!b) return res.status(404).json({ error: "not found" }); res.json(await checkBusiness(b)); }));
app.delete("/api/admin/businesses/:id", wrap(async (req, res) => { await S.deleteBusiness(req.params.id); await C.logEvent("warn", "business", `עסק נמחק: ${req.params.id}`); res.json({ ok: true }); }));
app.get("/api/admin/convs", wrap(async (req, res) => {
  let list = (await C.listConvs(req.query.biz ? { biz: String(req.query.biz) } : null, 1000)).map(convSummary);
  if (req.query.status) list = list.filter((c) => (req.query.status === "handoff" ? c.handoff : req.query.status === "errors" ? c.errors : req.query.status === "down" ? c.rating === "down" : c.status === req.query.status));
  if (req.query.q) { const q = String(req.query.q); list = list.filter((c) => c.first.includes(q) || c.last?.text.includes(q)); }
  res.json(list.slice(0, 300));
}));
app.get("/api/admin/convs/:id", wrap(async (req, res) => { const c = await C.getConv(req.params.id); c ? res.json(c) : res.status(404).json({ error: "not found" }); }));
app.get("/api/admin/events", wrap(async (req, res) => res.json(await C.listEvents({ where: req.query.level ? { level: String(req.query.level) } : null, limit: 300 }))));
app.get("/api/admin/health", wrap(async (req, res) => res.json(await latestHealth())));
app.post("/api/admin/health/run", limiter("health", 4), wrap(async (req, res) => res.json(await runHealth())));
app.get("/api/admin/mem", (req, res) => {
  const mb = (n) => Math.round(n / 1048576);
  const m = process.memoryUsage();
  let cg = null; try { cg = mb(Number(fs.readFileSync("/sys/fs/cgroup/memory.current", "utf8"))); } catch {}
  res.json({ rss: mb(m.rss), heapUsed: mb(m.heapUsed), external: mb(m.external), arrayBuffers: mb(m.arrayBuffers), container: cg, uptimeMin: Math.round(process.uptime() / 60), crawling: [...running] });
});
// Diagnostics: what does THIS server get back from a store page? (sites may block datacenter IPs or bot agents)
app.get("/api/admin/debug-fetch", wrap(async (req, res) => {
  const url = String(req.query.url || "");
  if (!/^https?:\/\//.test(url)) return res.status(400).json({ error: "url must be http(s)" });
  const agents = { browser: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 ShopBot/1.0", bot: "Mozilla/5.0 (compatible; ShopBot/1.0; +https://example.com/bot)", chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" };
  const out = {};
  for (const [k, ua] of Object.entries(agents)) {
    try {
      const r = await fetch(url, { headers: { "user-agent": ua, "accept-language": "he,en;q=0.8", accept: "text/html,application/xhtml+xml" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
      const t = await r.text();
      out[k] = { status: r.status, type: r.headers.get("content-type"), server: r.headers.get("server"), final: r.url, len: t.length, ldProduct: /"@type"\s*:\s*"Product"/.test(t), anchors: (t.match(/<a\s[^>]*href=/gi) || []).length, title: (t.match(/<title>([^<]{0,80})/i) || [])[1]?.trim(), head: t.replace(/\s+/g, " ").slice(0, 300) };
    } catch (e) { out[k] = { error: String(e.message || e) }; }
  }
  res.json(out);
}));
// legacy
app.post("/api/admin/crawl/:id", (req, res) => { crawlSafe(req.params.id); res.json({ started: true }); });

// ---------------- pages ----------------
const page = (f) => (req, res) => { res.set("Cache-Control", "no-store"); res.sendFile(path.join(S.ROOT, "public", f)); };
app.get("/admin", page("admin.html"));
app.get("/portal", page("portal.html"));
app.get("/ui.css", (req, res) => res.sendFile(path.join(S.ROOT, "public", "ui.css")));
app.get("/ui.js", (req, res) => res.sendFile(path.join(S.ROOT, "public", "ui.js")));
app.get("/", page("index.html"));
app.get("/demo", (req, res) => res.redirect("/demo-store/"));
app.use("/demo-store", express.static(path.join(S.ROOT, "demo-store"), { extensions: ["html"] }));

// Local-only test on a real site: a Tampermonkey script that shows the bubble on that business's site, only in your browser.
// A page on our own domain that shows the bot with a business's catalog: for sales demos ("try it on
// your products") and for stores whose security policy (CSP) blocks outside scripts until they allow us.
app.get("/try/:biz", (req, res) => {
  const b = S.getBusiness(req.params.biz);
  if (!b || b.status !== "active") return res.status(404).send("not found");
  const h = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const cat = S.loadCatalog(b.id);
  const count = cat?.products?.filter((p) => p.available !== false).length || 0;
  res.type("html").send(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${h(b.name)} · עוזרת קניות</title>
<style>body{font-family:system-ui,Arial,sans-serif;margin:0;background:#f6f7fb;color:#111}main{max-width:640px;margin:0 auto;padding:48px 20px}h1{font-size:28px;margin:0 0 8px}p{line-height:1.6;color:#444}.card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:20px;margin-top:20px}a{color:#4f46e5}</style></head>
<body><main><h1>${h(b.name)}: עוזרת הקניות</h1>
<p>זו תצוגה של הבוט עם הקטלוג של <a href="${h(b.url)}" target="_blank" rel="noopener">${h(new URL(b.url).hostname)}</a>${count ? ` (${count} מוצרים)` : ""}. לחצו על העיגול בפינה ושאלו כל שאלה על המוצרים, המחירים או המשלוחים.</p>
<div class="card"><b>דוגמאות לשאלות</b><p>מה כדאי לי לקנות עד 1,000 ₪?<br>יש לכם משהו לחדר עבודה קטן?<br>מה ההבדל בין שני הדגמים האלה?</p></div></main>
<script src="/widget.js" data-client="${h(b.id)}" defer></script></body></html>`);
});
app.get(["/test/:biz.user.js", "/shopbot-test.user.js"], (req, res) => {
  const id = req.params.biz || "site";
  res.type("application/javascript").send(`// ==UserScript==
// @name         ShopBot – בדיקה על ${id} (רק בדפדפן שלי)
// @namespace    shopbot-test-${id}
// @version      1.1
// @description  מציג את הבוט על האתר של העסק, רק אצלך. לא משנה את האתר עצמו.
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(async () => {
  const API = ${JSON.stringify(PUBLIC_URL)};
  try {
    const c = await (await fetch(API + "/api/client/${encodeURIComponent(id)}")).json();
    if (!c.host || !location.hostname.replace(/^www\\./, "").endsWith(c.host)) return;
    const s = document.createElement("script");
    s.src = API + "/widget.js"; s.dataset.client = ${JSON.stringify(id)}; s.defer = true;
    document.body.appendChild(s);
  } catch (e) {}
})();
`);
});

app.use((err, req, res, next) => { console.error(err); C.logEvent("error", "server", `${req.method} ${req.path}: ${err.message}`).catch(() => {}); res.status(500).json({ error: "שגיאת שרת" }); });

// ---------------- crawling + daily jobs ----------------
const running = new Set();
// The crawl runs in a worker thread; the catalog it builds is saved here (keeps the store's cache in sync).
function crawlInWorker(id) {
  const client = S.getClient(id);
  if (!client) return Promise.reject(new Error(`Unknown client: ${id}`));
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./crawl-worker.js", import.meta.url), { workerData: { clientId: id, client, prev: S.loadCatalog(id) || null }, resourceLimits: { maxOldGenerationSizeMb: 200 } });
    let result = null, failure = null, saving = Promise.resolve();
    w.on("message", (msg) => {
      if (msg.type === "log") console.log(msg.m);
      else if (msg.type === "catalog") saving = S.saveCatalog(msg.catalog);
      else if (msg.type === "done") result = msg.r;
      else if (msg.type === "error") failure = new Error(msg.message);
    });
    w.on("error", (e) => { failure = failure || e; });
    w.on("exit", async (code) => {
      await saving.catch((e) => { failure = failure || e; });
      if (failure) reject(failure);
      else if (result) resolve(result);
      else reject(new Error(`crawl worker exited (${code})`));
    });
  });
}
async function crawlSafe(id) {
  if (running.has(id)) return;
  running.add(id);
  try { const r = await crawlInWorker(id); await C.logEvent("info", "crawl", `נסרק: ${r.products} מוצרים, ${r.infoPages} דפי מידע, ${r.changes.length} שינויים`, id); }
  catch (e) { await C.logEvent("error", "crawl", e.message, id); }
  finally { running.delete(id); }
}
let lastRunDay = null;
setInterval(async () => {
  const now = new Date(), day = now.toDateString();
  if (now.getHours() !== DAILY_HOUR || lastRunDay === day) return;
  lastRunDay = day;
  for (const b of S.listBusinesses()) if (b.status === "active") await crawlSafe(b.id);
  await runHealth().catch((e) => C.logEvent("error", "health", e.message));
}, 60_000).unref();

// The demo store lives on this server; its pages must point at our public address.
function prepareDemo() {
  const base = PUBLIC_URL + "/demo-store/";
  const b = S.getBusiness("demo");
  if (!b || b.url === base) return;
  try { execFileSync(process.execPath, [path.join(S.ROOT, "scripts", "build-demo-store.js"), base], { stdio: "ignore" }); b.url = base; S.saveBusiness(b); } catch (e) { console.error("demo store build failed", e.message); }
}

await S.boot();
prepareDemo();
app.listen(PORT, () => {
  console.log(`ShopBot on ${PUBLIC_URL}  (AI: ${hasClaude() ? "Claude" : "off, demo mode"}, storage: ${db.backend()})`);
  if (!OWNER_PASSWORD) console.warn("ADMIN_PASSWORD is not set: the owner console is locked");
  setTimeout(async () => {
    // crawl what's missing, what an older crawler produced, and the demo store
    for (const b of S.listBusinesses()) { const c = S.loadCatalog(b.id); if (!c || c.partial || b.id === "demo" || (c.crawlerVersion || 1) < CRAWLER_VERSION) await crawlSafe(b.id); }
    runHealth().catch(() => {}); // fresh status after every start (and after re-crawls)
  }, 1500);
});
