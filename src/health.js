// Daily health check ("bug scanner"): for every business, is the bot really working?
// Results go to the owner dashboard; problems are also written to the event log.
import * as db from "./db.js";
import { listBusinesses, loadCatalog, hostOf } from "./store.js";
import { listEvents, logEvent } from "./convs.js";
import { searchProducts } from "./search.js";
import { hasClaude } from "./chat.js";

const H = 36e5;
async function fetchPage(url) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try { const r = await fetch(url, { signal: ctrl.signal, headers: { "user-agent": "Mozilla/5.0 (compatible; ShopBot-Health/1.0)" } }); return { ok: r.ok, status: r.status, html: r.ok ? await r.text() : "" }; }
  catch (e) { return { ok: false, status: 0, error: e.name === "AbortError" ? "timeout" : e.message }; }
  finally { clearTimeout(t); }
}

export async function checkBusiness(b, { publicUrl = "" } = {}) {
  const checks = [];
  const add = (key, label, level, detail) => checks.push({ key, label, level, detail }); // level: ok | warn | error
  if (b.status !== "active") { add("status", "סטטוס", "warn", "העסק מושהה: הבוט לא מוצג ללקוחות"); }

  // 1. catalog
  const cat = loadCatalog(b.id);
  const live = cat?.products?.filter((p) => p.available !== false) || [];
  if (!cat) add("catalog", "קטלוג", "error", "האתר עוד לא נסרק");
  else {
    const age = (Date.now() - new Date(cat.lastCrawl).getTime()) / H;
    add("catalog", "קטלוג", live.length === 0 ? "error" : age > 50 ? "warn" : "ok", `${live.length} מוצרים, ${cat.infoPages?.length || 0} דפי מידע. נסרק לפני ${Math.round(age)} שעות`);
    const removed = cat.recentChanges?.filter((c) => c.type === "removed" && Date.now() - new Date(cat.lastCrawl).getTime() < 26 * H).length || 0;
    if (cat.products.length > 10 && removed > cat.products.length * 0.3) add("catalog-drop", "ירידה חדה במוצרים", "warn", `${removed} מוצרים נעלמו בסריקה האחרונה. אולי האתר שינה מבנה`);
  }
  // 1b. the data the bot needs to answer: prices and images
  if (live.length) {
    const noPrice = live.filter((p) => p.price == null).length, noImg = live.filter((p) => !p.image || !/^(https:\/\/|data:image\/)/.test(p.image)).length;
    const pct = (n) => Math.round((100 * n) / live.length);
    add("prices", "מחירים", pct(noPrice) > 50 ? "error" : pct(noPrice) > 15 ? "warn" : "ok", noPrice ? `ל-${noPrice} מוצרים (${pct(noPrice)}%) אין מחיר: הבוט לא יוכל לענות על מחיר` : "לכל המוצרים יש מחיר");
    add("images", "תמונות", pct(noImg) > 50 ? "warn" : "ok", noImg ? `ל-${noImg} מוצרים (${pct(noImg)}%) אין תמונה תקינה` : "לכל המוצרים יש תמונה");
  }
  // 2. search actually finds things
  if (live.length) {
    const sample = live[Math.floor(Math.random() * live.length)];
    const q = sample.name.split(/\s+/).slice(0, 3).join(" ");
    const r = searchProducts(cat, { query: q, limit: 5 });
    add("search", "חיפוש מוצרים", r.items.some((p) => p.id === sample.id) ? "ok" : "warn", `חיפוש "${q}" ${r.items.some((p) => p.id === sample.id) ? "מצא את המוצר" : "לא מצא את המוצר"}`);
  }
  // 3. the store's site is up and the bot is installed on it
  if (b.url && !/localhost|127\.0\.0\.1/.test(b.url)) {
    const page = await fetchPage(b.url);
    if (!page.ok) add("site", "האתר של העסק", "error", `לא נטען (${page.status || page.error})`);
    else {
      add("site", "האתר של העסק", "ok", "נטען תקין");
      const tagged = /widget\.js/.test(page.html) && page.html.includes(`data-client="${b.id}"`);
      const seen = b.lastSeen && Date.now() - new Date(b.lastSeen.at).getTime() < 48 * H;
      if (b.testMode) add("installed", "הבוט מותקן באתר", "info", seen ? `מצב בדיקה: נטען דרך סקריפט הבדיקה (לאחרונה ${b.lastSeen.host})` : "מצב בדיקה: עדיין לא מותקן באתר (זה בסדר)");
      else add("installed", "הבוט מותקן באתר", tagged || seen ? "ok" : "warn", tagged ? "שורת הקוד נמצאה בדף הבית" : seen ? `הבוט נטען אצל לקוחות (לאחרונה ב-${b.lastSeen.host})` : "לא נמצאה שורת הקוד ולא נראו טעינות ב-48 השעות האחרונות");
    }
  }
  // 4. chat errors in the last day
  const errs = (await listEvents({ where: { biz: b.id, level: "error" }, since: new Date(Date.now() - 24 * H).toISOString(), limit: 100 })).filter((e) => e.kind === "chat");
  add("chat", "שיחות", errs.length >= 5 ? "error" : errs.length ? "warn" : "ok", errs.length ? `${errs.length} שגיאות ב-24 השעות האחרונות` : "בלי שגיאות ב-24 השעות האחרונות");
  // 5. hand-off configured sensibly
  if (b.handoff?.enabled && !b.handoff.liveChat && !Object.values(b.handoff.contact || {}).some(Boolean)) add("handoff", "מעבר לנציג", "warn", "המעבר לנציג פעיל אבל אין צ'אט חי ואין פרטי קשר");
  if (!b.portal?.passHash && !b.testMode) add("portal", "כניסה לפורטל", "warn", "לעסק עוד אין סיסמה לפורטל");
  if (b.layout?.moved) add("layout", "מיקום הבוט באתר", "info", b.layout.note || "הבוט הוזז אוטומטית כדי לא להסתיר כפתורים אחרים");

  const level = checks.some((c) => c.level === "error") ? "error" : checks.some((c) => c.level === "warn") ? "warn" : "ok";
  return { biz: b.id, at: new Date().toISOString(), level, checks };
}

export async function runHealth(opts = {}) {
  const platform = [];
  platform.push({ key: "ai", label: "מפתח Claude", level: hasClaude() ? "ok" : "error", detail: hasClaude() ? "מוגדר" : "חסר ANTHROPIC_API_KEY: הבוט עונה במצב בסיסי בלי AI" });
  try { await db.ping(); platform.push({ key: "db", label: "מסד נתונים", level: db.durable() ? "ok" : "warn", detail: db.durable() ? "Postgres מחובר" : "אחסון זמני בקבצים: שיחות והגדרות יימחקו בהפעלה מחדש של השרת. צריך DATABASE_URL" }); }
  catch (e) { platform.push({ key: "db", label: "מסד נתונים", level: "error", detail: e.message }); }
  const results = [];
  for (const b of listBusinesses()) {
    try { results.push(await checkBusiness(b, opts)); }
    catch (e) { results.push({ biz: b.id, at: new Date().toISOString(), level: "error", checks: [{ key: "run", label: "בדיקה", level: "error", detail: e.message }] }); }
  }
  const report = { id: "latest", at: new Date().toISOString(), platform, results };
  await db.put("health", "latest", report);
  await db.put("health", "r_" + report.at.slice(0, 10), report);
  for (const r of results) for (const c of r.checks) if (c.level === "error") await logEvent("error", "health", `${c.label}: ${c.detail}`, r.biz);
  return report;
}
export const latestHealth = () => db.get("health", "latest");
