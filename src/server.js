import express from "express";
import path from "node:path";
import { ROOT, loadCatalog, loadClients, getClient } from "./store.js";
import { crawlClient } from "./crawler.js";
import { chat, hasClaude } from "./chat.js";

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const CRAWL_HOUR = Number(process.env.CRAWL_HOUR ?? 3); // daily crawl hour (server local time)

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

// The widget runs on the client's own domain, so the chat API allows cross-origin calls.
app.use("/api/chat", (req, res, next) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "content-type");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Simple per-IP rate limit to protect API spend.
const hits = new Map();
function rateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < 60_000);
  if (arr.length >= 20) return res.status(429).json({ error: "יותר מדי הודעות, נסה שוב בעוד דקה" });
  arr.push(now);
  hits.set(key, arr);
  next();
}

app.post("/api/chat", rateLimit, async (req, res) => {
  const { client: clientId, messages } = req.body || {};
  const catalog = clientId && loadCatalog(clientId);
  if (!catalog) return res.status(404).json({ error: "unknown client or catalog not crawled yet" });
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "messages required" });
  const history = messages
    .slice(-12)
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  while (history.length && history[0].role !== "user") history.shift();
  if (!history.length || history.at(-1).role !== "user") return res.status(400).json({ error: "last message must be from user" });
  try {
    res.json(await chat(catalog, history));
  } catch (e) {
    console.error("chat error:", e?.status || "", e?.message || e);
    res.status(500).json({ error: "שגיאה זמנית, נסה שוב" });
  }
});

app.get("/api/client/:id", (req, res) => {
  const c = getClient(req.params.id);
  const cat = loadCatalog(req.params.id);
  if (!c) return res.status(404).json({ error: "not found" });
  res.set("Access-Control-Allow-Origin", "*");
  res.json({ id: c.id, name: c.name, host: new URL(c.baseUrl).hostname.replace(/^www\./, ""), ready: Boolean(cat), products: cat?.products?.length || 0, crawling: running.has(c.id), mode: hasClaude() ? "ai" : "demo" });
});

// ---- admin ----
function admin(req, res, next) {
  if (!ADMIN_TOKEN || req.get("x-admin-token") !== ADMIN_TOKEN) return res.status(401).json({ error: "unauthorized" });
  next();
}
app.post("/api/admin/crawl/:id", admin, async (req, res) => {
  try {
    res.json(await crawlClient(req.params.id));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.get("/api/admin/status", admin, (req, res) => {
  res.json(
    loadClients().map((c) => {
      const cat = loadCatalog(c.id);
      return {
        id: c.id,
        name: c.name,
        lastCrawl: cat?.lastCrawl || null,
        products: cat?.products.filter((p) => p.available !== false).length || 0,
        infoPages: cat?.infoPages.length || 0,
        recentChanges: cat?.recentChanges.slice(0, 20) || [],
      };
    })
  );
});

// ---- static ----
app.get("/widget.js", (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Cache-Control", "public, max-age=300");
  res.sendFile(path.join(ROOT, "public", "widget.js"));
});
// Local-only test on a real site: a Tampermonkey script that shows the bubble only in your own browser.
app.get("/shopbot-test.user.js", (req, res) => {
  const origin = `${req.protocol}://${req.get("host")}`;
  res.type("application/javascript").send(`// ==UserScript==
// @name         ShopBot – בדיקה על אתר אמיתי (רק בדפדפן שלי)
// @namespace    shopbot-test
// @version      1.0
// @description  מציג את בועת הצ'אט על האתר שנבחר לבדיקה, רק אצלך. לא משנה את האתר עצמו.
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(async () => {
  const API = ${JSON.stringify(origin)};
  try {
    const c = await (await fetch(API + "/api/client/site")).json();
    if (!c.host || !location.hostname.replace(/^www\\./, "").endsWith(c.host)) return;
    const s = document.createElement("script");
    s.src = API + "/widget.js"; s.dataset.client = "site"; s.defer = true;
    document.body.appendChild(s);
  } catch (e) {}
})();
`);
});
app.use("/demo-store", express.static(path.join(ROOT, "demo-store"), { extensions: ["html"] }));
app.get("/", (req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

// ---- daily crawl scheduler ----
const running = new Set();
async function crawlSafe(id) {
  if (running.has(id)) return;
  running.add(id);
  try {
    await crawlClient(id);
  } catch (e) {
    console.error(`crawl ${id} failed:`, e.message);
  } finally {
    running.delete(id);
  }
}
let lastRunDay = null;
setInterval(() => {
  const now = new Date();
  const day = now.toDateString();
  if (now.getHours() === CRAWL_HOUR && lastRunDay !== day) {
    lastRunDay = day;
    for (const c of loadClients()) crawlSafe(c.id);
  }
}, 60_000).unref();

app.listen(PORT, () => {
  console.log(`ShopBot on http://localhost:${PORT}  (mode: ${hasClaude() ? "Claude AI" : "demo, no API key"})`);
  // First run: crawl clients that have no catalog yet.
  setTimeout(() => {
    for (const c of loadClients()) if (!loadCatalog(c.id)) crawlSafe(c.id);
  }, 500);
});
