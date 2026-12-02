// Two back-office screens inside the demo:
//  #inbox   – the agent inbox: every live conversation, alerts when a shopper
//             asks for a human, take over / hand back / close, reply with
//             text, canned answers or product cards.
//  #console – the platform owner's console: connected businesses, their
//             numbers, install code per site type, crawl status, Noy's
//             settings and handoff routing, and an "add business" flow.
import { PRODUCTS, STORE } from "./catalog.js";
import { productArt } from "./art.js";
import * as T from "./tools.js";
import * as Live from "./live.js";
import { registerView, money, orb } from "./store.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem("ops:" + k) || "null"); localStorage.setItem("ops:" + k, JSON.stringify(v)); } catch (e) { return null; } };
const FLAG = { he: "🇮🇱", ar: "🇦🇪", ru: "🇷🇺", en: "🇬🇧" };
const STATUS = { waiting: ["ממתין לנציג", "st-wait"], agent: ["אצל נציג", "st-agent"], bot: ["נוי עונה", "st-bot"], closed: ["סגור", "st-closed"] };

let convs = [];
let convsReady = false;
let dbState = "loading"; // loading | ok | none
const listeners = new Set();
let knownWaiting = new Set();
let audioCtx = null;

// ---------- global conversation feed + alerts ----------
async function startFeed() {
  await Live.watchConvs((list) => {
    convs = list;
    convsReady = true;
    dbState = "ok";
    const waiting = list.filter((c) => c.status === "waiting");
    for (const c of waiting) if (!knownWaiting.has(c.id) && knownWaiting.size + 1 > 0 && convsReady) alertNew(c);
    knownWaiting = new Set(waiting.map((c) => c.id));
    updateBadge(waiting.length);
    listeners.forEach((fn) => fn());
  }, () => { dbState = "none"; listeners.forEach((fn) => fn()); });
}
function alertNew(c) {
  if (!document.body.dataset.feedPrimed) return; // skip the first snapshot
  window.Store.toast(`🔔 ${c.customer || "גולש"} מבקש נציג: ${c.reason || ""}`, { action: "לתיבה", onAction: () => window.Store.go("inbox-" + c.id) });
  beep();
  flashTitle();
}
function beep() {
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.type = "sine";
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.5);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.5);
  } catch (e) { /* sound is optional */ }
}
let titleTimer = null;
function flashTitle() {
  const base = document.title.replace(/^\(\d+\) /, "");
  let on = false, n = 0;
  clearInterval(titleTimer);
  titleTimer = setInterval(() => { on = !on; document.title = on ? "🔔 פנייה חדשה" : base; if (++n > 8) { clearInterval(titleTimer); document.title = base; } }, 700);
}
function updateBadge(n) {
  const b = $("#mode-inbox-badge");
  if (b) { b.textContent = n; b.hidden = !n; }
}

// ---------- shared bits ----------
const agentName = () => LS("agent") || "דנה מצוות וולטה";
const summaryOf = (c) => c.summary || "";
function shell(active, body) {
  return `<div class="ops"><div class="ops-head"><div class="ops-brand">${orb()}<div><b>Noy Console</b><small>${active === "inbox" ? "תיבת נציגים" : "ניהול עסקים"}</small></div></div>
  <nav class="ops-tabs"><a href="#console" class="${active === "console" ? "on" : ""}">📊 עסקים</a><a href="#inbox" class="${active === "inbox" ? "on" : ""}">🎧 תיבת נציגים <span class="cnt" id="ops-wait"></span></a><a href="#guide" class="${active === "guide" ? "on" : ""}">📘 איך זה עובד</a></nav></div>${body}</div>`;
}
function noDb() {
  return `<div class="ops-empty"><h2>החיבור לנתונים החיים לא זמין כאן</h2><p>תיבת הנציגים והקונסולה שומרות נתונים בזמן אמת דרך Claude. פתחו את הקישור של הדף מתוך claude.ai (ולא מקובץ מקומי) כדי לראות שיחות חיות.</p></div>`;
}

// ================= INBOX =================
let inboxUnsub = null, msgUnsub = null, filter = "all", openId = null, typingTimer = 0;
function renderInbox(main, param) {
  openId = param || openId;
  main.innerHTML = shell("inbox", `<div class="inbox"><aside class="ib-list"><div class="ib-top"><label class="ib-me">שם הנציג/ה <input id="ib-agent" value="${esc(agentName())}"></label>
    <div class="ib-filters" role="tablist">${[["all", "הכול"], ["waiting", "ממתינים"], ["agent", "אצל נציג"], ["bot", "נוי עונה"], ["closed", "סגורים"]].map(([k, l]) => `<button role="tab" data-f="${k}" aria-selected="${filter === k}">${l}</button>`).join("")}</div></div>
    <div class="ib-items" id="ib-items"></div></aside>
    <section class="ib-chat" id="ib-chat"></section><aside class="ib-ctx" id="ib-ctx"></aside></div>`);
  $("#ib-agent").addEventListener("change", (e) => LS("agent", e.target.value.trim() || "נציג/ה"));
  main.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; main.querySelectorAll("[data-f]").forEach((x) => x.setAttribute("aria-selected", x === b)); drawList(); }));
  const redraw = () => { drawList(); drawChatHeader(); };
  listeners.add(redraw);
  inboxCleanup = () => listeners.delete(redraw);
  drawList();
  openConv(openId);
}
let inboxCleanup = () => {};
function drawList() {
  const box = $("#ib-items");
  if (!box) return;
  const w = convs.filter((c) => c.status === "waiting").length;
  const wc = $("#ops-wait"); if (wc) { wc.textContent = w || ""; wc.hidden = !w; }
  if (dbState === "none") { box.innerHTML = noDb(); return; }
  if (!convsReady) { box.innerHTML = `<p class="muted pad">טוען שיחות…</p>`; return; }
  const order = { waiting: 0, agent: 1, bot: 2, closed: 3 };
  const list = convs.filter((c) => filter === "all" || c.status === filter).sort((a, b) => order[a.status] - order[b.status] || b.updatedAt - a.updatedAt);
  box.innerHTML = list.length ? list.map((c) => `<button class="ib-item ${c.id === openId ? "on" : ""} ${c.status === "waiting" ? "hot" : ""}" data-open="${c.id}">
    <span class="ib-row"><b>${esc(c.customer || "גולש")}</b> ${FLAG[c.lang] || ""}<span class="pill ${STATUS[c.status]?.[1]}">${STATUS[c.status]?.[0] || c.status}</span></span>
    <span class="ib-last">${esc(c.lastRole === "user" ? "" : "נוי: ")}${esc((c.lastText || "").slice(0, 70))}</span>
    <span class="ib-meta">${Live.ago(c.updatedAt)}${c.cart?.count ? ` · 🛒 ${money(c.cart.total)}` : ""}${c.status === "waiting" ? ` · ממתין ${Math.round((Date.now() - (c.waitingSince || c.updatedAt)) / 1000)} שנ'` : ""}</span></button>`).join("")
    : `<div class="ops-empty sm"><p>אין שיחות ${filter === "all" ? "עדיין" : "בסינון הזה"}.</p><p class="muted">פתחו את החנות בטאב אחר או בטלפון, דברו עם נוי ובקשו "נציג". השיחה תופיע כאן בזמן אמת.</p><a class="btn ghost sm" href="#" target="_blank" rel="noopener">פתיחת החנות בטאב חדש</a></div>`;
  box.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => { history.replaceState(null, "", "#inbox-" + b.dataset.open); openConv(b.dataset.open); drawList(); }));
}
async function openConv(id) {
  openId = id;
  msgUnsub?.();
  const chat = $("#ib-chat");
  if (!chat) return;
  if (!id) { chat.innerHTML = `<div class="ops-empty"><div class="big-orb">${orb()}</div><h2>בחרו שיחה</h2><p class="muted">שיחות שממתינות לנציג מופיעות למעלה באדום, עם צליל והתראה.</p></div>`; $("#ib-ctx").innerHTML = ""; return; }
  chat.innerHTML = `<header class="ib-chead" id="ib-chead"></header><div class="ib-msgs" id="ib-msgs"></div>
    <div class="ib-canned">${["שלום! כאן ${name} מצוות וולטה בית, אשמח לעזור 🙂", "בודק/ת במלאי ומיד חוזר/ת אליך", "יש לי הצעה: 5% הנחת מועדון על ההזמנה", "אפשר לתאם התקנה כבר השבוע", "תודה רבה ויום נעים!"].map((t) => `<button class="chip" data-canned="${esc(t)}">${esc(t.replace("${name}", agentName().split(" ")[0]))}</button>`).join("")}</div>
    <form class="ib-compose" id="ib-compose"><input id="ib-prod" list="ib-prods" placeholder="📦 שליחת מוצר…" aria-label="שליחת כרטיס מוצר"><datalist id="ib-prods">${PRODUCTS.map((p) => `<option value="${esc(p.name)}">`).join("")}</datalist><textarea id="ib-text" rows="1" placeholder="כתבו ללקוח…" aria-label="תשובה ללקוח"></textarea><button class="btn primary" type="submit">שליחה</button></form>`;
  drawChatHeader();
  msgUnsub = await Live.watchMsgs(id, (msgs) => {
    const box = $("#ib-msgs");
    if (!box) return;
    box.innerHTML = msgs.map((m) => {
      if (m.role === "event") return `<div class="ib-ev">${esc(m.text)} · ${new Date(m.t).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}</div>`;
      const who = m.role === "user" ? "לקוח" : m.role === "agent" ? (m.agent || "נציג/ה") : "נוי (AI)";
      const prods = (m.products || []).map(T.byId).filter(Boolean);
      return `<div class="ib-m ${m.role}"><small>${esc(who)} · ${new Date(m.t).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}</small><p>${esc(m.text)}</p>${prods.length ? `<div class="ib-prods">${prods.map((p) => `<a href="#p-${p.slug}" target="_blank" rel="noopener"><img src="${productArt(p)}" alt="">${esc(p.name.split(" – ")[0])} · ${money(p.price)}</a>`).join("")}</div>` : ""}</div>`;
    }).join("");
    box.scrollTop = box.scrollHeight;
  });
  const form = $("#ib-compose");
  form.addEventListener("submit", (e) => { e.preventDefault(); sendAgent(); });
  $("#ib-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendAgent(); } });
  $("#ib-text").addEventListener("input", () => { if (Date.now() - typingTimer > 4000) { typingTimer = Date.now(); Live.saveConv(id, { agentTyping: Date.now() }); } });
  chat.querySelectorAll("[data-canned]").forEach((b) => b.addEventListener("click", () => { $("#ib-text").value = b.dataset.canned.replace("${name}", agentName().split(" ")[0]); $("#ib-text").focus(); }));
}
function drawChatHeader() {
  const c = convs.find((x) => x.id === openId);
  const head = $("#ib-chead"), ctx = $("#ib-ctx");
  if (!head || !c) return;
  const st = STATUS[c.status] || ["", ""];
  head.innerHTML = `<div><b>${esc(c.customer || "גולש")}</b> ${FLAG[c.lang] || ""} <span class="pill ${st[1]}">${st[0]}</span>${c.agent && c.status === "agent" ? ` <small class="muted">· ${esc(c.agent)}</small>` : ""}</div>
    <div class="ib-actions">${c.status !== "agent" ? `<button class="btn primary sm" data-a="take">✋ השתלטות על השיחה</button>` : `<button class="btn ghost sm" data-a="bot">🤖 החזרה לנוי</button>`}${c.status !== "closed" ? `<button class="btn ghost sm" data-a="close">✓ סגירת פנייה</button>` : ""}</div>`;
  head.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => act(b.dataset.a)));
  const p = c.product && PRODUCTS.find((x) => x.name === c.product);
  ctx.innerHTML = `<h3>הקשר הלקוח</h3>
    ${c.reason ? `<div class="ctx-box hot"><b>סיבת ההעברה</b><span>${esc(c.reason)}</span></div>` : ""}
    <div class="ctx-box"><b>עמוד נוכחי</b><span>${esc(c.page || "—")}</span>${p ? `<a class="ctx-prod" href="#p-${p.slug}" target="_blank" rel="noopener"><img src="${productArt(p)}" alt="">${esc(p.name.split(" – ")[0])}<small>${money(p.price)}</small></a>` : ""}</div>
    <div class="ctx-box"><b>סל קניות</b><span>${c.cart?.count ? `${c.cart.count} מוצרים · ${money(c.cart.total)}` : "ריק"}</span></div>
    <div class="ctx-box"><b>שפה</b><span>${FLAG[c.lang] || ""} ${esc({ he: "עברית", ar: "ערבית", ru: "רוסית", en: "אנגלית" }[c.lang] || "עברית")}</span></div>
    ${summaryOf(c) ? `<div class="ctx-box"><b>סיכום מנוי</b><pre>${esc(summaryOf(c))}</pre></div>` : ""}
    <p class="muted small">ברגע שנציג משתלט, נוי מפסיקה לענות והלקוח רואה "${esc(agentName())} הצטרף/ה לשיחה". "החזרה לנוי" מחזירה את השיחה לבוט.</p>`;
}
async function act(a) {
  const id = openId;
  if (a === "take") { await Live.saveConv(id, { status: "agent", agent: agentName(), takenAt: Date.now() }); await Live.addMsg(id, { role: "event", text: `${agentName()} השתלט/ה על השיחה` }); }
  if (a === "bot") { await Live.saveConv(id, { status: "bot", agentTyping: 0 }); await Live.addMsg(id, { role: "event", text: "השיחה הוחזרה לנוי" }); }
  if (a === "close") { await Live.saveConv(id, { status: "closed", closedAt: Date.now() }); await Live.addMsg(id, { role: "event", text: "הפנייה נסגרה" }); }
}
async function sendAgent() {
  const id = openId;
  const ta = $("#ib-text"), pi = $("#ib-prod");
  const text = ta.value.trim();
  const prod = pi.value.trim() && PRODUCTS.find((p) => p.name === pi.value.trim());
  if (!text && !prod) return;
  const c = convs.find((x) => x.id === id);
  if (c && c.status !== "agent") await act("take");
  await Live.addMsg(id, { role: "agent", agent: agentName(), text: text || `הנה המוצר שדיברנו עליו: ${prod.name.split(" – ")[0]}`, products: prod ? [prod.id] : [] });
  await Live.saveConv(id, { lastText: text || prod.name, lastRole: "agent", agentTyping: 0 });
  ta.value = ""; pi.value = "";
  ta.focus();
}

// ================= CONSOLE =================
let bizList = [], bizReady = false, bizState = "loading", bizUnsub = null;
const PLATFORMS = {
  shopify: { name: "Shopify", steps: ["בניהול החנות: Online Store › Themes › ⋯ › Edit code", "פותחים את theme.liquid", "מדביקים את שורת הקוד לפני </body> ושומרים", "בגרסת המוצר: התקנת אפליקציית Noy מחנות האפליקציות, בלי קוד"] },
  woo: { name: "WordPress / WooCommerce", steps: ["מתקינים תוסף כמו WPCode (Insert Headers and Footers)", "Code Snippets › Add snippet › Footer", "מדביקים את שורת הקוד ושומרים", "בגרסת המוצר: תוסף Noy ייעודי עם התחברות בלחיצה"] },
  wix: { name: "Wix", steps: ["Settings › Custom Code › + Add Custom Code", "מדביקים את שורת הקוד, בוחרים All pages ו-Body - end", "שומרים ומפרסמים את האתר"] },
  magento: { name: "Magento / Adobe Commerce", steps: ["Content › Design › Configuration › עריכת ה-Theme", "HTML Head › Scripts and Style Sheets (או Footer › Miscellaneous HTML)", "מדביקים את שורת הקוד ושומרים, ומנקים Cache"] },
  gtm: { name: "Google Tag Manager", steps: ["Tags › New › Custom HTML", "מדביקים את שורת הקוד", "Trigger: All Pages › Save › Submit", "הדרך הכי קלה כשלאתר כבר יש GTM, בלי לגעת בקוד האתר"] },
  custom: { name: "אתר מותאם אישית", steps: ["שולחים למפתח של האתר את שורת הקוד", "הוא מדביק אותה לפני </body> בתבנית הראשית", "זה הכול: הבועה מופיעה בכל העמודים"] },
};
const embed = (b) => `<script src="https://noy.example.com/widget.js" data-client="${b.id}" data-color="${b.color || "#6366f1"}" defer></script>`;
function bizMetrics(b) {
  if (b.id === "volta-live") {
    const day = Date.now() - 864e5 * 30;
    const mine = convs.filter((c) => c.createdAt > day);
    return { convs: mine.length, handoffs: mine.filter((c) => c.status === "waiting" || c.status === "agent" || c.takenAt).length, waiting: mine.filter((c) => c.status === "waiting").length, conversion: null, revenue: null, aiCost: Math.round(mine.length * 0.35), csat: null, live: true };
  }
  return { ...(b.stats30 || {}), waiting: 0 };
}
function renderConsole(main) {
  main.innerHTML = shell("console", `<div class="con"><div id="con-body"></div></div>`);
  const draw = () => drawConsole();
  listeners.add(draw);
  consoleCleanup = () => listeners.delete(draw);
  if (!bizUnsub) Live.watchBusinesses((l) => { bizList = l; bizReady = true; bizState = "ok"; listeners.forEach((f) => f()); }, () => { bizState = "none"; listeners.forEach((f) => f()); }).then((u) => (bizUnsub = u));
  draw();
}
let consoleCleanup = () => {};
function allBiz() {
  const live = { id: "volta-live", name: "וולטה בית (דמו חי)", url: "החנות שבדף הזה", platform: "custom", plan: "Pro", status: "active", color: "#6366f1", live: true, crawl: { schedule: "כל לילה ב-03:00", lastRun: Date.now() - 3600e3 * 5, pages: 96, products: PRODUCTS.length, errors: 0 }, botName: "נוי", languages: ["he", "ar", "ru", "en"], handoff: { whatsapp: STORE.whatsapp, email: "service@volta.example", hours: "א'-ה' 8:00–20:00", triggers: ["בקשה מפורשת", "2 משובים שליליים", "2 תשובות בלי תוצאה", "לקוח מתוסכל", "בקשת הנחה על סל מעל ₪8,000"] } };
  return [live, ...bizList.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))];
}
function drawConsole() {
  const body = $("#con-body");
  if (!body) return;
  const wc = $("#ops-wait"); const w = convs.filter((c) => c.status === "waiting").length; if (wc) { wc.textContent = w || ""; wc.hidden = !w; }
  const list = allBiz();
  const ms = list.map((b) => bizMetrics(b));
  const sum = (k) => ms.reduce((s, m) => s + (Number(m[k]) || 0), 0);
  const kpi = (l, v, s) => `<div class="kpi"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
  body.innerHTML = `<div class="con-head"><div><h1>העסקים שלי</h1><p class="muted">כל אתר שמחובר לנוי: שיחות, מכירות, העברות לנציג וסטטוס סריקה.</p></div><button class="btn primary" data-c="add">+ חיבור עסק חדש</button></div>
    <div class="kpis">${kpi("עסקים מחוברים", list.filter((b) => b.status === "active").length + " / " + list.length, "פעילים / סה\"כ")}${kpi("שיחות ב-30 יום", sum("convs").toLocaleString("he-IL"), "כולל הדמו החי")}${kpi("הכנסות בהשפעת הצ'אט", money(sum("revenue")), "לפי נתוני העסקים")}${kpi("עלות AI משוערת", money(sum("aiCost")), "בערך 0.35 ₪ לשיחה")}</div>
    ${bizState === "none" ? `<div class="panel"><b>הנתונים החיים לא זמינים כאן.</b><span class="muted">פתחו את הדף מתוך claude.ai כדי לשמור עסקים ולראות שיחות חיות.</span></div>` : ""}
    <div class="tscroll"><table class="con-table"><thead><tr><th>עסק</th><th>פלטפורמה</th><th>סטטוס</th><th>שיחות (30 יום)</th><th>המרה</th><th>העברות לנציג</th><th>סריקה אחרונה</th><th></th></tr></thead><tbody>
    ${list.map((b, i) => { const m = ms[i]; return `<tr><td><span class="biz-dot" style="--c:${esc(b.color || "#6366f1")}"></span><b>${esc(b.name)}</b>${b.sample ? ` <span class="pill st-closed">דוגמה</span>` : ""}${b.live ? ` <span class="pill st-agent">חי</span>` : ""}<br><small class="muted">${esc(b.url || "")}</small></td><td>${esc(PLATFORMS[b.platform]?.name || b.platform || "—")}</td><td><span class="pill ${b.status === "active" ? "st-bot" : b.status === "setup" ? "st-wait" : "st-closed"}">${b.status === "active" ? "פעיל" : b.status === "setup" ? "בהתקנה" : "מושהה"}</span></td><td>${(m.convs ?? 0).toLocaleString("he-IL")}${m.waiting ? ` <span class="pill st-wait">${m.waiting} ממתינים</span>` : ""}</td><td>${m.conversion != null ? m.conversion + "%" : "—"}</td><td>${m.handoffs ?? 0}</td><td>${b.crawl?.lastRun ? Live.ago(b.crawl.lastRun) : "טרם נסרק"}</td><td><a class="btn ghost sm" href="#biz-${esc(b.id)}">ניהול</a></td></tr>`; }).join("")}
    </tbody></table></div>
    ${!bizReady && bizState === "loading" ? `<p class="muted">טוען עסקים…</p>` : ""}
    <div class="con-help panel"><b>איך מחברים עסק?</b><ol><li>"חיבור עסק חדש": שם, כתובת אתר וסוג הפלטפורמה.</li><li>מקבלים שורת קוד אחת והוראות מותאמות (Shopify, WordPress, Wix, GTM…).</li><li>הסורק אוסף את הקטלוג תוך כמה דקות, ונוי עולה לאוויר.</li><li>מגדירים לאן להקפיץ פניות לנציג: תיבת הנציגים, וואטסאפ או מייל.</li></ol><a href="#guide">למדריך המלא ←</a></div>`;
  body.querySelector("[data-c=add]").addEventListener("click", () => openAdd(body));
}
function openAdd(body) {
  const dlg = document.createElement("div");
  dlg.className = "modal";
  dlg.innerHTML = `<form class="modal-card" id="add-biz"><h2>חיבור עסק חדש</h2>
    <label>שם העסק<input id="ab-name" required placeholder="למשל: חשמל העמק"></label>
    <label>כתובת האתר<input id="ab-url" required inputmode="url" placeholder="https://www.example.co.il"></label>
    <label>על מה האתר בנוי?<select id="ab-plat">${Object.entries(PLATFORMS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
    <label>וואטסאפ להעברה לנציג<input id="ab-wa" inputmode="tel" placeholder="050-0000000"></label>
    <label>צבע המותג<input id="ab-color" type="color" value="#6366f1"></label>
    <div class="modal-acts"><button class="btn ghost" type="button" data-x>ביטול</button><button class="btn primary" type="submit">חיבור ויצירת קוד</button></div></form>`;
  document.body.appendChild(dlg);
  $("#ab-name").focus();
  dlg.querySelector("[data-x]").onclick = () => dlg.remove();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.remove(); });
  dlg.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#ab-name").value.trim(), url = $("#ab-url").value.trim();
    if (!name || !url) return;
    const id = "b" + Date.now().toString(36);
    const ok = await Live.saveBusiness(id, { name, url, platform: $("#ab-plat").value, color: $("#ab-color").value, plan: "Trial", status: "setup", botName: "נוי", languages: ["he"], handoff: { whatsapp: $("#ab-wa").value.trim(), email: "", hours: "א'-ה' 9:00–18:00", triggers: ["בקשה מפורשת", "2 משובים שליליים", "לקוח מתוסכל"] }, crawl: { schedule: "כל לילה ב-03:00", lastRun: 0, pages: 0, products: 0, errors: 0 }, stats30: { convs: 0, conversion: null, revenue: 0, handoffs: 0, aiCost: 0 } }, { create: true });
    dlg.remove();
    if (!ok) { window.Store.toast("השמירה לא זמינה כאן (פתחו מתוך claude.ai)"); return; }
    window.Store.toast("העסק נוסף ✓ הנה קוד ההתקנה");
    window.Store.go("biz-" + id);
  });
}

function renderBiz(main, id) {
  main.innerHTML = shell("console", `<div class="con" id="biz-body"></div>`);
  const draw = () => drawBiz(id);
  listeners.add(draw);
  consoleCleanup = () => listeners.delete(draw);
  if (!bizUnsub) Live.watchBusinesses((l) => { bizList = l; bizReady = true; bizState = "ok"; listeners.forEach((f) => f()); }, () => { bizState = "none"; listeners.forEach((f) => f()); }).then((u) => (bizUnsub = u));
  draw();
}
let bizTab = "overview";
function drawBiz(id) {
  const body = $("#biz-body");
  if (!body) return;
  const b = allBiz().find((x) => x.id === id);
  if (!b) { body.innerHTML = bizReady || bizState === "none" ? `<div class="ops-empty"><h2>העסק לא נמצא</h2><a class="btn ghost" href="#console">חזרה לרשימה</a></div>` : `<p class="muted">טוען…</p>`; return; }
  const m = bizMetrics(b);
  const pl = PLATFORMS[b.platform] || PLATFORMS.custom;
  const tabs = [["overview", "סקירה"], ["install", "התקנה"], ["crawl", "סריקה"], ["bot", "הגדרות נוי"], ["handoff", "העברה לנציג"], ["billing", "חיוב"]];
  const kpi = (l, v, s = "") => `<div class="kpi"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
  const panes = {
    overview: `<div class="kpis">${kpi("שיחות (30 יום)", (m.convs ?? 0).toLocaleString("he-IL"), m.live ? "נתונים חיים מהדמו" : "")}${kpi("המרה משיחה", m.conversion != null ? m.conversion + "%" : "—", "מתוך שיחות")}${kpi("הכנסות מהצ'אט", m.revenue != null ? money(m.revenue) : "—", "שיוך 7 ימים")}${kpi("העברות לנציג", m.handoffs ?? 0, m.waiting ? `${m.waiting} ממתינים עכשיו` : "")}</div>
      ${b.unanswered?.length ? `<div class="panel"><h3>ביקוש שלא נענה</h3><ul>${b.unanswered.map((u) => `<li>${esc(u)}</li>`).join("")}</ul></div>` : ""}
      ${b.live ? `<div class="panel"><h3>שיחות אחרונות</h3>${convs.slice(0, 6).map((c) => `<a class="row-link" href="#inbox-${c.id}">${esc(c.customer || "גולש")} · <span class="pill ${STATUS[c.status]?.[1]}">${STATUS[c.status]?.[0]}</span> · ${esc((c.lastText || "").slice(0, 60))}</a>`).join("") || `<p class="muted">עוד אין שיחות. פתחו את החנות ודברו עם נוי.</p>`}</div>` : ""}`,
    install: `<div class="panel"><h3>שורת הקוד של ${esc(b.name)}</h3><div class="code"><code id="emb">${esc(embed(b))}</code><button class="btn primary sm" data-copy="#emb">העתקה</button></div>
      <h3>הוראות ל-${esc(pl.name)}</h3><ol>${pl.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      <div class="plat-pick">פלטפורמה אחרת? ${Object.entries(PLATFORMS).map(([k, v]) => `<button class="chip ${k === b.platform ? "on" : ""}" data-plat="${k}">${v.name}</button>`).join("")}</div>
      <button class="btn ghost" data-c="verify">🔍 בדיקת התקנה</button><p class="muted small" id="verify-out"></p></div>`,
    crawl: `<div class="panel"><h3>סריקת הקטלוג</h3><div class="kv"><span>תדירות</span><b>${esc(b.crawl?.schedule || "כל לילה")}</b><span>סריקה אחרונה</span><b>${b.crawl?.lastRun ? Live.ago(b.crawl.lastRun) : "טרם נסרק"}</b><span>עמודים</span><b>${b.crawl?.pages ?? 0}</b><span>מוצרים</span><b>${b.crawl?.products ?? 0}</b><span>שגיאות</span><b>${b.crawl?.errors ?? 0}</b></div>
      <p class="muted small">השרת שלנו (לא Claude) סורק את האתר: קודם sitemap.xml או קובץ מוצרים (product feed), אחר כך דפי מוצר ודפי מידע. מכבד robots.txt, מזדהה כ-NoyBot ועוצר אם האתר מאט.</p><button class="btn primary" data-c="crawl">▶ סריקה עכשיו</button><p class="muted small" id="crawl-out"></p></div>`,
    bot: `<form class="panel form-grid" data-form="bot"><h3>הגדרות נוי עבור ${esc(b.name)}</h3>
      <label>שם הבוט<input name="botName" value="${esc(b.botName || "נוי")}"></label>
      <label>צבע<input name="color" type="color" value="${esc(b.color || "#6366f1")}"></label>
      <fieldset><legend>שפות</legend>${[["he", "עברית"], ["ar", "ערבית"], ["ru", "רוסית"], ["en", "אנגלית"]].map(([k, l]) => `<label class="inline"><input type="checkbox" name="lang-${k}" ${(b.languages || ["he"]).includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</fieldset>
      <label>טון<select name="tone">${["חם ומקצועי", "קליל וצעיר", "רשמי"].map((t) => `<option ${b.tone === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="wide">הודעת פתיחה<input name="greeting" value="${esc(b.greeting || "היי! איך אפשר לעזור?")}"></label>
      <button class="btn primary" type="submit" ${b.live ? "disabled title=\"הדמו החי מוגדר בקוד\"" : ""}>שמירה</button></form>`,
    handoff: `<form class="panel form-grid" data-form="handoff"><h3>לאן מקפיצים פנייה לנציג?</h3>
      <label>וואטסאפ<input name="whatsapp" value="${esc(b.handoff?.whatsapp || "")}"></label>
      <label>מייל להתראות<input name="email" value="${esc(b.handoff?.email || "")}"></label>
      <label class="wide">שעות פעילות<input name="hours" value="${esc(b.handoff?.hours || "")}"></label>
      <fieldset class="wide"><legend>מתי להקפיץ לנציג</legend>${["בקשה מפורשת", "2 משובים שליליים", "2 תשובות בלי תוצאה", "לקוח מתוסכל", "בקשת הנחה על סל מעל ₪8,000"].map((t) => `<label class="inline"><input type="checkbox" name="tr-${esc(t)}" ${(b.handoff?.triggers || []).includes(t) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</fieldset>
      <p class="muted small wide">בשעות הפעילות: הפנייה קופצת בתיבת הנציגים (צליל + התראה), והנציג הראשון שלוחץ "השתלטות" מקבל אותה. אם אף נציג לא לקח תוך 90 שניות, או מחוץ לשעות: הלקוח מקבל וואטסאפ וטלפון, והסיכום נשלח למייל.</p>
      <button class="btn primary" type="submit" ${b.live ? "disabled" : ""}>שמירה</button><a class="btn ghost" href="#inbox">לתיבת הנציגים ←</a></form>`,
    billing: `<div class="panel"><h3>תוכנית: ${esc(b.plan || "Trial")}</h3><div class="kv"><span>שיחות החודש</span><b>${(m.convs ?? 0).toLocaleString("he-IL")}</b><span>עלות AI משוערת</span><b>${money(m.aiCost || 0)}</b><span>הצעת מחיר ללקוח</span><b>הקמה + מנוי חודשי + 1–3% מהמכירות מהצ'אט</b></div><p class="muted small">התשלום בפועל ייעשה דרך מערכת סליקה (למשל Stripe או סליקה ישראלית) שתחובר בשלב הבא.</p></div>`,
  };
  body.innerHTML = `<a class="back" href="#console">→ כל העסקים</a><div class="con-head"><div><h1><span class="biz-dot" style="--c:${esc(b.color || "#6366f1")}"></span> ${esc(b.name)}</h1><p class="muted">${esc(b.url || "")} · ${esc(pl.name)} · ${b.status === "active" ? "פעיל" : b.status === "setup" ? "בהתקנה" : "מושהה"}</p></div>
    <div class="con-acts">${b.live ? `<a class="btn ghost" href="#" target="_blank" rel="noopener">פתיחת האתר</a>` : `<button class="btn ghost" data-c="toggle">${b.status === "paused" ? "▶ הפעלה" : "⏸ השהיה"}</button>`}<a class="btn primary" href="#inbox">🎧 תיבת נציגים</a></div></div>
    <div class="tabs"><div role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${bizTab === k}" data-t="${k}">${l}</button>`).join("")}</div><div class="tabpanel">${panes[bizTab]}</div></div>`;
  body.querySelectorAll("[data-t]").forEach((x) => x.addEventListener("click", () => { bizTab = x.dataset.t; drawBiz(id); }));
  body.querySelectorAll("[data-copy]").forEach((x) => x.addEventListener("click", () => { const t = $(x.dataset.copy).textContent; navigator.clipboard?.writeText(t).then(() => window.Store.toast("הקוד הועתק"), () => window.Store.toast("סמנו את הקוד והעתיקו ידנית")); }));
  body.querySelectorAll("[data-plat]").forEach((x) => x.addEventListener("click", async () => { if (!b.live) await Live.saveBusiness(b.id, { platform: x.dataset.plat }); else { b.platform = x.dataset.plat; } drawBiz(id); }));
  body.querySelector("[data-c=verify]")?.addEventListener("click", (e) => { e.target.disabled = true; $("#verify-out").textContent = "בודק את האתר…"; setTimeout(() => { $("#verify-out").textContent = b.live ? "✅ נוי מותקנת ופעילה באתר." : "⏳ עוד לא זיהינו את הקוד באתר. בגרסה המלאה השרת בודק את דף הבית ומעדכן כאן אוטומטית."; e.target.disabled = false; }, 1200); });
  body.querySelector("[data-c=crawl]")?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    const out = $("#crawl-out");
    const steps = ["קורא sitemap.xml…", "נמצאו עמודי מוצר, מחלץ נתונים…", "מעדכן מחירים ומלאי…", "✅ הסריקה הסתיימה"];
    for (const s of steps) { out.textContent = s; await new Promise((r) => setTimeout(r, 700)); }
    if (!b.live) await Live.saveBusiness(b.id, { crawl: { ...(b.crawl || {}), lastRun: Date.now(), pages: b.crawl?.pages || 120, products: b.crawl?.products || 85 }, status: b.status === "setup" ? "active" : b.status });
    e.target.disabled = false;
  });
  body.querySelector("[data-c=toggle]")?.addEventListener("click", async () => { await Live.saveBusiness(b.id, { status: b.status === "paused" ? "active" : "paused" }); });
  body.querySelectorAll("form[data-form]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    let data;
    if (f.dataset.form === "bot") data = { botName: fd.get("botName"), color: fd.get("color"), tone: fd.get("tone"), greeting: fd.get("greeting"), languages: ["he", "ar", "ru", "en"].filter((k) => fd.get("lang-" + k)) };
    else data = { handoff: { whatsapp: fd.get("whatsapp"), email: fd.get("email"), hours: fd.get("hours"), triggers: [...fd.keys()].filter((k) => k.startsWith("tr-")).map((k) => k.slice(3)) } };
    const ok = await Live.saveBusiness(b.id, data);
    window.Store.toast(ok ? "נשמר ✓" : "השמירה לא זמינה כאן");
  }));
}

// ================= GUIDE (short in-app version; full report is a separate doc) =================
function renderGuide(main) {
  main.innerHTML = shell("guide", `<article class="con guide"><h1>איך Noy עובדת, בקצרה</h1>
    <div class="flow">${[["1", "מחברים עסק", "שם, אתר ופלטפורמה בקונסולה"], ["2", "שורת קוד אחת", "מודבקת באתר, או דרך Shopify / WordPress / Wix / GTM"], ["3", "סריקה", "השרת שלנו אוסף מוצרים, מחירים ומדיניות, ומתעדכן כל לילה"], ["4", "נוי עונה", "Claude מנסח, אבל כל מחיר ומפרט מגיעים מהקטלוג"], ["5", "הקפצה לנציג", "כשצריך: תיבת נציגים בזמן אמת, ואם אין מענה וואטסאפ"], ["6", "תובנות", "שיחות, מכירות, וביקוש שלא נענה לכל עסק"]].map(([n, t, d]) => `<div class="step"><i>${n}</i><b>${t}</b><span>${d}</span></div>`).join("")}</div>
    <h2>לנסות עכשיו</h2><ol><li>פתחו את <a href="#" target="_blank" rel="noopener">החנות</a> בטאב אחר (או בטלפון).</li><li>כתבו לנוי "אני רוצה נציג".</li><li>חזרו ל<a href="#inbox">תיבת הנציגים</a>: הפנייה קופצת עם צליל. לחצו "השתלטות" וכתבו ללקוח.</li><li>בטאב של החנות תראו את ההודעה שלכם מגיעה בזמן אמת.</li></ol></article>`);
}

export function mount() {
  registerView("inbox", (main, param) => { consoleCleanup(); renderInbox(main, param); }, () => { inboxCleanup(); msgUnsub?.(); });
  registerView("console", (main) => { inboxCleanup(); renderConsole(main); }, () => consoleCleanup());
  registerView("biz", (main, id) => { inboxCleanup(); renderBiz(main, id); }, () => consoleCleanup());
  registerView("guide", (main) => renderGuide(main));
  startFeed().then(() => setTimeout(() => (document.body.dataset.feedPrimed = "1"), 2500));
  document.addEventListener("pointerdown", () => { try { audioCtx ??= new AudioContext(); audioCtx.resume(); } catch (e) {} }, { once: true });
}
