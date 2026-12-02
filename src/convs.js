// Conversations, hand-offs to a human, and the event log (errors / warnings) used by the dashboards.
import crypto from "node:crypto";
import * as db from "./db.js";

const live = new Map(); // id -> conversation, the open ones stay in memory
const now = () => new Date().toISOString();
export const newId = (p) => p + "_" + crypto.randomBytes(6).toString("hex");

// status: bot (the bot answers) | waiting (asked for a human, nobody took it yet) | agent (a human answers) | closed
export async function getConv(id) {
  if (!id || typeof id !== "string" || id.length > 40) return null;
  if (live.has(id)) return live.get(id);
  const c = await db.get("convs", id);
  if (c) live.set(id, c);
  return c;
}

export async function openConv(biz, id, meta = {}) {
  const c = id && (await getConv(id));
  if (c && c.biz === biz) return c;
  const conv = { id: newId("c"), biz, started: now(), updated: now(), status: "bot", page: String(meta.page || "").slice(0, 300), lang: meta.lang || "he", messages: [], usage: { input: 0, output: 0 }, errors: 0, products: 0 };
  live.set(conv.id, conv);
  return conv;
}

export async function addMsg(conv, msg) {
  conv.messages.push({ at: now(), ...msg });
  if (conv.messages.length > 400) conv.messages.splice(0, conv.messages.length - 400);
  conv.updated = now();
  if (msg.products?.length) conv.products += msg.products.length;
  await save(conv);
  return conv.messages.length;
}

export async function save(conv) {
  live.set(conv.id, conv);
  if (live.size > 2000) for (const k of [...live.keys()].slice(0, 500)) live.delete(k);
  await db.put("convs", conv.id, conv);
}

export async function requestHuman(conv, reason) {
  if (conv.status === "waiting" || conv.status === "agent") return;
  conv.status = "waiting";
  conv.handoff = { at: now(), reason: String(reason || "").slice(0, 300) };
  await addMsg(conv, { role: "system", text: "הבקשה הועברה לצוות. נציג/ה יצטרף/תצטרף לשיחה כאן" });
}

export const listConvs = (where, limit = 200) => db.list("convs", { where, limit });

// ---- events ----
export async function logEvent(level, kind, msg, biz = null, extra = {}) {
  const e = { id: newId("e"), at: now(), level, kind, biz, msg: String(msg).slice(0, 500), ...extra };
  if (level !== "info") console[level === "error" ? "error" : "warn"](`[${kind}]${biz ? ` ${biz}` : ""} ${e.msg}`);
  try { await db.put("events", e.id, e); } catch (err) { console.error("event log failed", err.message); }
  return e;
}
export const listEvents = (opts) => db.list("events", opts);

// ---- numbers for dashboards ----
export function stats(convs) {
  const day = Date.now() - 864e5, week = Date.now() - 7 * 864e5;
  const s = { total: convs.length, today: 0, week: 0, handoffs: 0, waiting: 0, agent: 0, withProducts: 0, messages: 0, errors: 0, tokens: 0 };
  for (const c of convs) {
    const t = new Date(c.started).getTime();
    if (t > day) s.today++;
    if (t > week) s.week++;
    if (c.handoff) s.handoffs++;
    if (c.status === "waiting") s.waiting++;
    if (c.status === "agent") s.agent++;
    if (c.products) s.withProducts++;
    s.messages += c.messages.filter((m) => m.role === "user").length;
    s.errors += c.errors || 0;
    s.tokens += (c.usage?.input || 0) + (c.usage?.output || 0);
  }
  s.selfServe = s.total ? Math.round(100 * (1 - s.handoffs / s.total)) : null; // % solved without a human
  return s;
}

// What customers asked about (simple word counts of first questions), for insights.
export function topQuestions(convs, n = 12) {
  const stop = new Set("של את על עם יש לי זה מה אני אם או גם כמה איך למה מתי היי שלום תודה רוצה אפשר לא כן הוא היא זה של".split(" "));
  const counts = new Map();
  for (const c of convs) {
    const first = c.messages.find((m) => m.role === "user")?.text || "";
    for (const w of first.replace(/[^֐-׿a-z0-9 ]/gi, " ").split(/\s+/)) {
      if (w.length < 3 || stop.has(w)) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, n).map(([word, count]) => ({ word, count }));
}
