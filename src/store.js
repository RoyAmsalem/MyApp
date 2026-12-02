// Businesses (the stores that bought the bot) and their crawled catalogs.
// Everything is kept in memory for fast chat answers and written through to the database.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import * as db from "./db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");

const businesses = new Map();
const catalogs = new Map();

export const DEFAULT_BOT = {
  name: "נוי",
  color: "#4f46e5",
  position: "auto", // auto: the widget picks the free corner (accessibility / WhatsApp buttons are common there)
  greeting: "היי! 👋 אני נוי, העוזרת הדיגיטלית של החנות. מה מחפשים היום?",
  tone: "חמה, קצרה ומקצועית",
  extraInfo: "", // anything the bot should know: hours, phone, branches, policies the site doesn't show
};
export const DEFAULT_HANDOFF = {
  enabled: false, // off by default: the whole point is that the bot answers
  liveChat: true, // a representative answers inside the chat from the business portal
  contact: { phone: "", whatsapp: "", email: "", hours: "" }, // shown when nobody answers / when live chat is off
};

export function newBusiness({ id, name, url, platform = "custom", plan = "trial", maxPages = 1500 }) {
  return {
    id, name, url, platform, plan, maxPages,
    status: "active", // active | paused
    createdAt: new Date().toISOString(),
    bot: { ...DEFAULT_BOT },
    handoff: structuredClone(DEFAULT_HANDOFF),
    portal: { passHash: "" },
    lastSeen: null, // last time the widget loaded on the live site
    testMode: false, // being tried on the site via the test script only: no "not installed" warnings
    layout: null, // where the widget placed itself on the site (reported by the widget)
  };
}

export const slug = (s) => String(s || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "biz-" + crypto.randomBytes(3).toString("hex");

export async function boot() {
  await db.init();
  for (const b of await db.list("businesses", { limit: 5000 })) businesses.set(b.id, b);
  // Seed: clients.json (legacy) and TEST_SITE_URL, only if missing.
  const seeds = JSON.parse(fs.readFileSync(path.join(ROOT, "clients.json"), "utf8"));
  if (process.env.TEST_SITE_URL) seeds.push({ testMode: true, id: "site", name: process.env.TEST_SITE_NAME || new URL(process.env.TEST_SITE_URL).hostname, baseUrl: process.env.TEST_SITE_URL, maxPages: Number(process.env.TEST_SITE_MAX_PAGES || 400) });
  for (const s of seeds) if (!businesses.has(s.id)) await saveBusiness({ ...newBusiness({ id: s.id, name: s.name, url: s.baseUrl, maxPages: s.maxPages }), testMode: !!s.testMode });
  for (const b of businesses.values()) { b.testMode ??= b.id === "site"; b.layout ??= null; if (b.bot.position === "left" && !b.bot.positionSet) b.bot.position = "auto"; } // migrate older records
  for (const b of businesses.values()) {
    const c = await db.get("catalogs", b.id);
    if (c) catalogs.set(b.id, c);
  }
}

export const listBusinesses = () => [...businesses.values()].sort((a, b) => a.name.localeCompare(b.name, "he"));
export const getBusiness = (id) => businesses.get(id) || null;
export async function saveBusiness(b) { businesses.set(b.id, b); await db.put("businesses", b.id, b); return b; }
export async function deleteBusiness(id) { businesses.delete(id); catalogs.delete(id); await db.del("businesses", id); await db.del("catalogs", id); }

// Legacy names used by the crawler.
export const getClient = (id) => { const b = getBusiness(id); return b && { id: b.id, name: b.name, baseUrl: b.url, maxPages: b.maxPages }; };
export const loadClients = () => listBusinesses().map((b) => getClient(b.id));
export const loadCatalog = (id) => catalogs.get(id) || null;
export async function saveCatalog(catalog) {
  catalogs.set(catalog.clientId, catalog);
  await db.put("catalogs", catalog.clientId, catalog);
}

// Public, safe view for the widget.
export function publicConfig(b) {
  const cat = loadCatalog(b.id);
  return {
    id: b.id, name: b.name, ready: Boolean(cat), active: b.status === "active",
    host: hostOf(b.url),
    bot: { name: b.bot.name, color: b.bot.color, position: b.bot.position, greeting: b.bot.greeting },
    handoff: { enabled: !!b.handoff.enabled },
  };
}
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

// ---- passwords (business portal) ----
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return salt.toString("hex") + ":" + crypto.scryptSync(String(pw), salt, 32).toString("hex");
}
export function checkPassword(pw, stored) {
  if (!stored) return false;
  const [s, h] = stored.split(":");
  const a = crypto.scryptSync(String(pw), Buffer.from(s, "hex"), 32);
  const b = Buffer.from(h, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const newPassword = () => crypto.randomBytes(9).toString("base64url");
