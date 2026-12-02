// "נוי" – the shopping assistant UI: launcher, proactive teaser, chat panel
// with streaming answers, product carousels, comparison tables, a guided
// wizard, order tracking, live human handoff (an agent can take over from
// the inbox), quick replies, 4 interface languages, voice in/out, photo
// search and feedback.
import { STORE } from "./catalog.js";
import { productArt } from "./art.js";
import * as T from "./tools.js";
import { askAI, offline, WIZARD, wizardResult, aiState, getSample } from "./brain.js";
import { orb, money } from "./store.js";
import { strings, LANGS, productQuestions, translateOffline, WIZ_T } from "./i18n.js";
import * as Live from "./live.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const short = (p) => p.name.split(" – ")[0];
const ls = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem("noy:" + k) || "null"); sessionStorage.setItem("noy:" + k, JSON.stringify(v)); } catch (e) { return null; } };

let lang = ls("lang") || "he";
let L = strings(lang);
let history = ls("history") || []; // [{role, content, ui?}]
let convId = ls("conv") || Live.newId();
ls("conv", convId);
let conv = { status: "bot" }; // live status from the inbox
let busy = false;
let ctl = null;
let speakOn = ls("speak") ?? false;
let tts = null, dict = null, canImages = false;
let ctxProduct = null;
let pendingImage = null;
let teaserTimer = null;
let misses = 0, downs = 0; // escalation counters
let waitTimer = null;
const seenAgentMsgs = new Set(ls("seenAgent") || []);

const el = {};
function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// ---------------- markdown-lite with safe links ----------------
function rich(text) {
  let s = esc(text);
  s = s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  s = s.replace(/\[([^\]]+)\]\((#[a-z0-9-]+)\)/gi, '<a href="$2" class="in">$1</a>');
  s = s.replace(/(^|\s)(https:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  for (const p of T.allProducts()) {
    const n = esc(short(p));
    if (n.length > 8 && s.includes(n) && !s.includes(`>${n}<`)) s = s.replace(n, `<a href="#p-${p.slug}" class="in">${n}</a>`);
  }
  return s.replace(/\n/g, "<br>");
}

// ---------------- building blocks ----------------
function productCards(ids) {
  const ps = ids.map(T.byId).filter(Boolean);
  if (!ps.length) return null;
  const node = h(`<div class="n-cards" role="list"></div>`);
  ps.forEach((p, idx) => {
    const sale = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    node.appendChild(h(`<div class="n-card${idx === 0 && ps.length > 1 ? " top" : ""}" role="listitem" data-top="${esc(L.top)}">
      <a href="#p-${p.slug}" class="n-img"><img src="${productArt(p)}" alt="">${sale ? `<span>-${sale}%</span>` : ""}</a>
      <a href="#p-${p.slug}" class="n-name">${esc(short(p))}</a>
      <div class="n-meta"><span class="n-star">★ ${p.rating}</span>${p.online ? `<span class="ok">${esc(L.inStock)}</span>` : `<span class="warn">${esc(L.pickup)}</span>`}</div>
      <div class="n-price"><b>${money(p.price)}</b>${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}</div>
      <div class="n-acts"><button class="n-btn pri" data-n="add" data-id="${p.id}">${esc(L.add)}</button><button class="n-btn" data-n="more" data-id="${p.id}">${esc(L.ask)}</button><button class="n-btn" data-n="cmp" data-id="${p.id}" aria-label="השוואה">⇄</button></div>
    </div>`));
  });
  return node;
}
function compareBlock(ids) {
  const c = T.compare(ids);
  if (c.products.length < 2) return null;
  const rows = Object.entries(c.specs).filter(([, v]) => new Set(v).size > 1).slice(0, 7);
  const minP = Math.min(...c.products.map((x) => x.price)), maxR = Math.max(...c.products.map((x) => x.rating));
  return h(`<div class="n-cmp"><div class="n-cmp-scroll"><table><thead><tr><th></th>${c.products.map((p) => `<th><a href="#p-${T.byId(p.id).slug}">${esc(short(T.byId(p.id)))}</a></th>`).join("")}</tr></thead><tbody>
    <tr><th>${esc(L.price)}</th>${c.products.map((p) => `<td class="${p.price === minP ? "win" : ""}"><b>${money(p.price)}</b></td>`).join("")}</tr>
    <tr><th>${esc(L.rating)}</th>${c.products.map((p) => `<td class="${p.rating === maxR ? "win" : ""}">★ ${p.rating}</td>`).join("")}</tr>
    <tr><th>${esc(L.warranty)}</th>${c.products.map((p) => `<td>${esc(p.warranty)}</td>`).join("")}</tr>
    ${c.products.some((p) => p.energy_cost_year) ? `<tr><th>${esc(L.energy)}</th>${c.products.map((p) => `<td>${p.energy_cost_year ? money(p.energy_cost_year) : "—"}</td>`).join("")}</tr>` : ""}
    ${rows.map(([k, v]) => `<tr><th>${esc(k)}</th>${v.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}
  </tbody></table></div><button class="n-link" data-n="full-compare" data-ids="${ids.join(",")}">${esc(L.fullCompare)}</button></div>`);
}
function orderBlock(o) {
  return h(`<div class="n-order"><div class="n-order-h"><b>${esc(L.order)} ${esc(o.order)}</b><span>${esc(o.items)}</span></div><ol>${o.steps.map((s, i) => `<li class="${i < o.current ? "done" : i === o.current ? "now" : ""}">${esc(s)}</li>`).join("")}</ol><p>⏱️ ${esc(o.eta)}</p></div>`);
}
function summaryText() {
  const c = window.Store.context();
  const qs = history.filter((m) => m.role === "user").slice(-5).map((m) => "• " + m.content.replace(/^\(לגבי המוצר [^)]*\) /, ""));
  return `פנייה מהצ'אט באתר ${STORE.name}\n${qs.join("\n")}\nעמוד: ${c.product_name || c.page}${c.cart.count ? `\nבסל: ${c.cart.count} מוצרים, ${money(c.cart.total)}` : ""}`;
}
function humanBlock(reason) {
  const node = h(`<div class="n-human"><b>${esc(L.humanTitle)}</b><p class="n-wait"><span class="dots"><i></i><i></i><i></i></span> ${esc(L.humanWait)}</p><p>${esc(L.humanHours)}</p>
    <details><summary>${esc(L.humanSummary)}</summary><pre></pre></details>
    <div class="n-human-acts" hidden><span>${esc(L.noAgent)}</span><span>וואטסאפ: <b dir="ltr">${STORE.whatsapp}</b> · טלפון: <b dir="ltr">${STORE.phone}</b></span></div>
    <button class="n-btn" data-n="copy">${esc(L.copy)}</button></div>`);
  const text = summaryText();
  node.querySelector("pre").textContent = text;
  node.querySelector("[data-n=copy]").dataset.text = text;
  escalate(reason || "הלקוח ביקש נציג", node);
  return node;
}
function linkBlock(b) { return h(`<a class="n-linkcard" href="${esc(b.href)}">📄 ${esc(b.label)} ←</a>`); }
function systemLine(text) {
  const n = h(`<div class="n-sys"><span></span></div>`);
  n.firstChild.textContent = text;
  el.log.appendChild(n);
  scrollDown();
}

function wizardBlock(state = { step: "start", answers: {} }) {
  const node = h(`<div class="n-wiz" aria-live="polite"></div>`);
  const tq = (q) => WIZ_T[lang]?.[q] || q;
  const draw = () => {
    node.innerHTML = "";
    let q, opts;
    if (state.step === "start") ({ q, options: opts } = WIZARD.start);
    else {
      const steps = WIZARD[state.cat];
      const i = Number(state.step);
      if (i >= steps.length) {
        const ps = wizardResult(state.cat, state.answers);
        node.appendChild(h(`<div class="n-wiz-done">${esc(L.wizDone)}</div>`));
        const cards = productCards(ps.map((p) => p.id));
        node.appendChild(cards || h(`<p>${esc(L.wizNone)}</p>`));
        window.Store.track("recommend", { ids: ps.map((p) => p.id), via: "wizard" });
        Live.addMsg(convId, { role: "bot", text: "תוצאות האשף: " + ps.map((p) => short(p)).join(", "), products: ps.map((p) => p.id) });
        const again = h(`<button class="n-link">${esc(L.restart)}</button>`);
        again.onclick = () => { state.step = "start"; state.answers = {}; draw(); };
        node.appendChild(again);
        return;
      }
      ({ q, options: opts } = steps[i]);
    }
    const total = state.cat ? WIZARD[state.cat].length : 3;
    const idx = state.step === "start" ? 0 : Number(state.step) + 1;
    node.appendChild(h(`<div class="n-wiz-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total + 1}" aria-valuenow="${idx}"><i style="--p:${((idx + 0.5) / (total + 1)) * 100}%"></i></div>`));
    node.appendChild(h(`<div class="n-wiz-q">${esc(tq(q))}</div>`));
    const row = h(`<div class="n-chips"></div>`);
    opts.forEach(([label, val]) => {
      const b = h(`<button class="n-chip">${esc(label)}</button>`);
      b.onclick = () => {
        if (state.step === "start") { state.cat = val; state.step = 0; } else { state.answers[WIZARD[state.cat][state.step].key] = val; state.step = Number(state.step) + 1; }
        draw();
        scrollDown();
      };
      row.appendChild(b);
    });
    node.appendChild(row);
  };
  draw();
  return node;
}

// list items: string, or [label, query]
function quickChips(list) {
  const row = h(`<div class="n-chips n-quick"></div>`);
  list.forEach((item) => {
    const [label, q] = Array.isArray(item) ? item : [item, item];
    const b = h(`<button class="n-chip"></button>`);
    b.textContent = label;
    b.onclick = () => { row.remove(); send(label, { q }); };
    row.appendChild(b);
  });
  return row;
}

// ---------------- messages ----------------
function addUser(text, img) {
  const m = h(`<div class="n-msg u"><div class="n-bubble"></div></div>`);
  m.firstChild.textContent = text;
  if (img) m.firstChild.prepend(h(`<img class="n-upimg" src="${img}" alt="">`));
  el.log.appendChild(m);
  scrollDown();
}
function addBot(ans, { restore, agent } = {}) {
  const m = h(`<div class="n-msg b${agent ? " ag" : ""}">${agent ? `<span class="n-agav" aria-hidden="true">${esc((agent || "נ")[0])}</span>` : orb("sm")}<div class="n-col">${agent ? `<span class="n-agname">${esc(agent)}</span>` : ""}<div class="n-bubble"></div></div></div>`);
  const col = m.querySelector(".n-col");
  m.querySelector(".n-bubble").innerHTML = rich(ans.text || "");
  if (!ans.text) m.querySelector(".n-bubble").remove();
  if (ans.compare) { const b = compareBlock(ans.compare); if (b) col.appendChild(b); }
  if (ans.products?.length) { const b = productCards(ans.products); if (b) col.appendChild(b); }
  for (const b of ans.blocks || []) {
    if (b.type === "wizard") col.appendChild(wizardBlock());
    else if (b.type === "order") col.appendChild(orderBlock(b.order));
    else if (b.type === "human" && !restore) col.appendChild(humanBlock(b.reason));
    else if (b.type === "link") col.appendChild(linkBlock(b));
  }
  if (!restore && !agent) {
    const fb = h(`<div class="n-fb"><button data-n="fb" data-v="up" aria-label="תשובה טובה">👍</button><button data-n="fb" data-v="down" aria-label="תשובה לא טובה">👎</button>${tts ? `<button data-n="speak" aria-label="הקראה">🔊</button>` : ""}<button data-n="copyans" aria-label="העתקה">⧉</button>${ans.source === "demo" ? `<span class="n-src">${esc(L.searchMode)}</span>` : ""}</div>`);
    fb.dataset.text = ans.text || "";
    col.appendChild(fb);
  }
  el.log.appendChild(m);
  if (ans.quick?.length && !restore) el.log.appendChild(quickChips(ans.quick));
  scrollDown();
  return m;
}
function scrollDown() { requestAnimationFrame(() => (el.log.scrollTop = el.log.scrollHeight)); }
function typing(text) {
  const t = h(`<div class="n-msg b n-typing">${orb("sm")}<div class="n-bubble"><span class="dots"><i></i><i></i><i></i></span><small>${esc(text)}</small></div></div>`);
  el.log.appendChild(t);
  scrollDown();
  return t;
}

// ---------------- send ----------------
async function send(text, { image, q } = {}) {
  text = (text || "").trim();
  if ((!text && !image) || busy) return;
  hideTeaser();
  open();
  el.log.querySelectorAll(".n-quick").forEach((x) => x.remove());
  el.welcome.hidden = true;
  el.pq.hidden = true;
  const ctx = window.Store.context();
  if (ctxProduct && !ctx.product_id) ctx.product_id = ctxProduct;
  ctx.language = LANGS[lang].label;
  const label = text || "📷";
  addUser(label, image?.url);
  const prefix = ctxProduct ? `(לגבי המוצר ${T.byId(ctxProduct)?.name}) ` : "";
  history.push({ role: "user", content: prefix + label });
  ls("history", history);
  window.Store.track("chat_q", { q: label, product: ctx.product_id, lang });
  Live.saveConv(convId, { lang, page: ctx.page, product: ctx.product_name || null, cart: ctx.cart, lastText: label, lastRole: "user", customer: "גולש " + convId.slice(-4).toUpperCase() });
  Live.addMsg(convId, { role: "user", text: label });

  // A human agent owns the conversation: the bot stays quiet.
  if (conv.status === "agent") { return; }

  // Escalation signals: anger, haggling on a big cart.
  const big = ctx.cart.total > 8000 && /הנחה|מחיר טוב|להתמקח|discount|скидк|خصم/i.test(text);
  const angry = /תלונה|גרוע|נמאס|כועס|זלזול|מאוכזב|complain|terrible|жалоб|شكوى/i.test(text);
  if (big || angry) {
    const ans = { text: big ? "על סל בגודל כזה נציג יכול לבדוק לכם הצעת מחיר מיוחדת. מעבירה עכשיו 🙌" : "אני מצטערת על החוויה. מעבירה אתכם מיד לנציג שיטפל בזה אישית.", products: [], quick: [], blocks: [{ type: "human", reason: big ? "בקשת הנחה על סל גדול" : "לקוח מתוסכל" }], source: "demo" };
    finishAnswer(ans);
    return;
  }

  busy = true;
  setBusy(true);
  const tip = typing(aiState === "off" ? L.searching : L.thinking);
  let streamEl = null;
  ctl = new AbortController();
  let ans = await askAI(history, ctx, {
    signal: ctl.signal,
    images: image ? [image.blob] : undefined,
    onText: (partial) => {
      if (!partial) return;
      if (!streamEl) { tip.remove(); streamEl = h(`<div class="n-msg b n-stream">${orb("sm")}<div class="n-bubble"></div></div>`); el.log.appendChild(streamEl); }
      streamEl.querySelector(".n-bubble").innerHTML = rich(partial);
      scrollDown();
    },
  });
  tip.remove();
  streamEl?.remove();
  if (!ans) {
    if (image) ans = { text: L.imgOnlyAI, products: [], quick: [], blocks: [], source: "demo" };
    else {
      const brainHistory = q && q !== text ? [...history.slice(0, -1), { role: "user", content: prefix + q }] : history;
      ans = offline(brainHistory, ctx);
      if (lang !== "he") { ans.text = translateOffline(ans.text, lang); ans.quick = []; }
    }
  }
  if (ans.cancelled && !ans.text) ans.text = L.stopped;
  // two misses in a row -> offer a human
  misses = !ans.products?.length && !ans.compare && !(ans.blocks || []).length && /לא מצאתי|אין לי מידע|couldn't|не нашла|لم أجد/.test(ans.text) ? misses + 1 : 0;
  if (misses >= 2) { ans.blocks = [...(ans.blocks || []), { type: "human", reason: "הבוט לא מצא תשובה פעמיים" }]; misses = 0; }
  finishAnswer(ans);
  busy = false;
  setBusy(false);
  ctl = null;
  drawPQ();
}
function finishAnswer(ans) {
  history.push({ role: "assistant", content: ans.text + (ans.products?.length ? `\n(הוצגו: ${ans.products.map((id) => T.byId(id)?.name).join(", ")})` : ""), ui: { products: ans.products, compare: ans.compare, blocks: (ans.blocks || []).filter((b) => b.type !== "wizard" && b.type !== "human") } });
  history = history.slice(-30);
  ls("history", history);
  if (ans.products?.length) window.Store.track("recommend", { ids: ans.products });
  Live.addMsg(convId, { role: "bot", text: ans.text || "", products: ans.products || [] });
  Live.saveConv(convId, { lastText: ans.text?.slice(0, 140) || "", lastRole: "bot", source: ans.source });
  addBot(ans);
  updateStatus();
  if (speakOn && tts && ans.text) speak(ans.text);
}
function mood(m, ms) {
  el.root.classList.remove("thinking", "speaking", "listening", "happy");
  if (m) el.root.classList.add(m);
  if (ms) setTimeout(() => el.root.classList.remove(m), ms);
}
function burst(from) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = from.getBoundingClientRect();
  const colors = ["#14b8a6", "#6366f1", "#ec4899", "#f59e0b"];
  for (let i = 0; i < 14; i++) {
    const d = document.createElement("i");
    d.className = "n-burst";
    const a = (Math.PI * 2 * i) / 14;
    d.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % 4]};--dx:${Math.cos(a) * (40 + Math.random() * 30)}px;--dy:${Math.sin(a) * (40 + Math.random() * 30) - 20}px`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
}
function setBusy(b) {
  mood(b ? "thinking" : null);
  el.send.hidden = b;
  el.stop.hidden = !b;
  el.input.setAttribute("aria-busy", String(b));
}
function speak(text) {
  if (!tts) return;
  mood("speaking");
  const clean = text.replace(/https?:\/\/\S+/g, "").replace(/[*_#⇄]/g, "").replace(/₪/g, lang === "he" ? " שקלים" : " ₪").slice(0, 1800);
  tts.speak(clean, { language: lang }).catch(() => {}).finally(() => el.root.classList.remove("speaking"));
}

// ---------------- live handoff ----------------
async function escalate(reason, node) {
  window.Store.track("handoff", { reason });
  const ok = await Live.saveConv(convId, { status: "waiting", reason, summary: summaryText(), waitingSince: Date.now() });
  clearTimeout(waitTimer);
  // No agent within 90s (or no live inbox at all) -> show WhatsApp / phone.
  waitTimer = setTimeout(() => {
    if (conv.status === "agent") return;
    node?.querySelector(".n-wait")?.remove();
    const acts = node?.querySelector(".n-human-acts");
    if (acts) acts.hidden = false;
  }, ok ? 90000 : 1500);
}
function onConv(c) {
  if (!c) return;
  const prev = conv.status;
  conv = c;
  if (c.status === "agent" && prev !== "agent") {
    clearTimeout(waitTimer);
    el.log.querySelectorAll(".n-wait").forEach((n) => n.remove());
    systemLine(L.agentJoined(c.agent || "נציג/ה"));
    mood("happy", 1500);
  } else if (prev === "agent" && c.status !== "agent") {
    systemLine(L.agentLeft);
  }
  el.agentTyping.hidden = !(c.status === "agent" && c.agentTyping && Date.now() - c.agentTyping < 8000);
  if (!el.agentTyping.hidden) el.agentTyping.textContent = L.agentTyping;
  updateStatus();
}
function onMsgs(msgs) {
  for (const m of msgs) {
    if (m.role !== "agent" || seenAgentMsgs.has(m.id)) continue;
    seenAgentMsgs.add(m.id);
    ls("seenAgent", [...seenAgentMsgs].slice(-200));
    open();
    el.welcome.hidden = true;
    addBot({ text: m.text, products: m.products || [] }, { agent: m.agent || conv.agent || "נציג/ה" });
    history.push({ role: "assistant", content: `[נציג] ${m.text}` });
    ls("history", history);
    if (el.panel.hidden) el.launcher.classList.add("ping");
  }
}

// ---------------- panel ----------------
function open() {
  if (!el.panel.hidden) return;
  el.panel.hidden = false;
  el.launcher.setAttribute("aria-expanded", "true");
  el.launcher.classList.add("hide");
  hideTeaser();
  updateContext();
  updateCartBar();
  window.Store.track("chat_open");
  setTimeout(() => el.input.focus({ preventScroll: true }), 60);
}
function close() {
  el.panel.hidden = true;
  el.launcher.setAttribute("aria-expanded", "false");
  el.launcher.classList.remove("hide");
  tts?.stop?.();
  el.launcher.focus();
}
function reset() {
  ctl?.abort();
  if (conv.status === "waiting" || conv.status === "agent") Live.saveConv(convId, { status: "closed" });
  history = [];
  ls("history", history);
  convId = Live.newId();
  ls("conv", convId);
  conv = { status: "bot" };
  subscribeLive();
  el.log.innerHTML = "";
  el.welcome.hidden = false;
  el.log.appendChild(el.welcome);
  updateContext();
  updateStatus();
}
let unsubs = [];
async function subscribeLive() {
  unsubs.forEach((u) => u());
  unsubs = [await Live.watchConv(convId, onConv), await Live.watchMsgs(convId, onMsgs)];
}

function updateStatus() {
  el.status.textContent = conv.status === "agent" ? L.statusAgent : aiState === "on" ? L.statusAI : aiState === "off" ? L.statusOff : L.statusIdle;
  el.root.classList.toggle("with-agent", conv.status === "agent");
}
function updateContext() {
  const c = window.Store.context();
  ctxProduct = c.product_id;
  const p = ctxProduct && T.byId(ctxProduct);
  // welcome: product card + product questions on product pages
  if (p) {
    el.wprod.hidden = false;
    el.wprod.innerHTML = `<span class="n-wp-l">${esc(L.talkingAbout)}</span><a href="#p-${p.slug}" class="n-wp-card"><img src="${productArt(p)}" alt=""><span><b>${esc(short(p))}</b><small>${money(p.price)}${p.oldPrice ? ` · <s>${money(p.oldPrice)}</s>` : ""} · ★ ${p.rating}</small></span></a><span class="n-wp-l">${esc(L.askAbout)}</span>`;
    const row = h(`<div class="n-chips n-wp-q"></div>`);
    productQuestions(p.category, lang).forEach(([label, q]) => { const b = h(`<button class="n-chip"></button>`); b.textContent = label; b.onclick = () => send(label, { q }); row.appendChild(b); });
    el.wprod.appendChild(row);
    el.tiles.hidden = true;
  } else {
    el.wprod.hidden = true;
    el.tiles.hidden = false;
  }
  const tints = [["#14b8a6", "#6366f1"], ["#6366f1", "#ec4899"], ["#f59e0b", "#ec4899"], ["#14b8a6", "#f59e0b"], ["#6366f1", "#14b8a6"], ["#ec4899", "#6366f1"]];
  const heTiles = strings("he").tiles;
  el.tiles.innerHTML = L.tiles.map(([icon, label], i) => `<button class="n-tile" data-n="ask" data-label="${esc(label)}" data-q="${esc(heTiles[i][2])}" style="--c1:${tints[i][0]};--c2:${tints[i][1]}"><span class="ti">${icon}</span>${esc(label)}</button>`).join("");
  // strip above the composer when a conversation is already running
  el.ctx.hidden = !p;
  if (p) el.ctx.innerHTML = `<img src="${productArt(p)}" alt=""><span>${esc(L.talkingAbout)}: <b>${esc(short(p))}</b></span><button data-n="ctx-x" aria-label="שאלה כללית">×</button>`;
  drawPQ();
}
// Product questions above the composer while a conversation runs on a product page.
function drawPQ() {
  const p = ctxProduct && T.byId(ctxProduct);
  el.pq.innerHTML = "";
  el.pq.hidden = !p || !history.length || busy;
  if (el.pq.hidden) return;
  productQuestions(p.category, lang).forEach(([label, q]) => { const b = h(`<button class="n-chip"></button>`); b.textContent = label; b.onclick = () => send(label, { q }); el.pq.appendChild(b); });
}
function updateCartBar() {
  const c = window.Store.cartSummary();
  el.cartbar.hidden = !c.count;
  if (c.count) {
    const pct = Math.min(100, (c.total / STORE.freeShippingFrom) * 100);
    el.cartbar.innerHTML = `<button data-n="open-cart">${esc(L.cartBar(c.count, money(c.total)))}</button><span>${esc(c.left_for_free_shipping > 0 ? L.freeShipLeft(money(c.left_for_free_shipping)) : L.freeShipOk)}</span><i style="--w:${pct}%"></i>`;
  }
}

// ---------------- language ----------------
function applyLang() {
  L = strings(lang);
  const dir = LANGS[lang].dir;
  el.root.setAttribute("dir", dir);
  el.root.setAttribute("lang", lang);
  el.launcher.querySelector("b").textContent = L.launchTitle;
  el.launcher.querySelector("small").textContent = L.launchSub;
  el.head.textContent = L.headTitle;
  el.hello.textContent = L.hello;
  el.helloSub.textContent = L.helloSub;
  el.disclaimer.textContent = L.disclaimer;
  el.input.placeholder = L.placeholder;
  el.foot.textContent = L.foot;
  el.teaser.querySelector(".t-who").textContent = L.teaserWho;
  el.root.querySelector("[data-x=new]").setAttribute("aria-label", L.newChat);
  el.root.querySelector("[data-x=expand]").setAttribute("aria-label", L.expand);
  el.root.querySelector("[data-x=close]").setAttribute("aria-label", L.close);
  el.root.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  updateContext();
  updateStatus();
  updateCartBar();
}
function setLang(l) {
  if (!LANGS[l] || l === lang) return;
  lang = l;
  ls("lang", lang);
  applyLang();
  window.Store.track("lang", { lang });
  Live.saveConv(convId, { lang });
}

// ---------------- proactive teaser ----------------
function scheduleTeaser() {
  clearTimeout(teaserTimer);
  hideTeaser();
  if (!el.panel.hidden || ls("teased-" + location.hash) || document.body.classList.contains("app-mode")) return;
  const c = window.Store.context();
  const p = c.product_id && T.byId(c.product_id);
  const he = lang === "he";
  const msg = !he ? [L.hints[1], L.tiles[0][1]]
    : p ? (p.category === "ac" ? ["מתלבטים אם המזגן מספיק חזק לחדר?", `איזה גודל חדר מתאים ל${short(p)}?`] : p.category === "washers" || p.category === "fridges" ? ["רוצים לבדוק שזה נכנס בנישה?", "האם זה נכנס לנישה שלי?"] : p.category === "tv" ? ["לא בטוחים איזה גודל מסך?", "איזה גודל מסך מתאים למרחק שלי?"] : ["יש שאלה על המוצר? אני כאן", "ספרי לי עוד על המוצר"])
    : c.page === "category" ? [`צריכים עזרה לבחור ${c.category}?`, `עזרי לי לבחור ${c.category}`]
    : c.cart.count && c.cart.left_for_free_shipping > 0 && c.cart.left_for_free_shipping < 600 ? [`עוד ${money(c.cart.left_for_free_shipping)} ויש משלוח חינם 🎁`, "מה כדאי להוסיף כדי לקבל משלוח חינם?"]
    : ["היי! מחפשים משהו? אשמח לעזור 👋", "עזרו לי לבחור"];
  teaserTimer = setTimeout(() => {
    if (!el.panel.hidden) return;
    el.teaser.querySelector(".t-text").textContent = msg[0];
    el.teaser.querySelector(".t-cta").textContent = msg[1] + (LANGS[lang].dir === "rtl" ? " ←" : " →");
    el.teaser.dataset.q = msg[1];
    el.teaser.hidden = false;
    el.launcher.classList.add("ping", "peek");
    ls("teased-" + location.hash, true);
    window.Store.track("teaser", { page: c.page });
  }, p ? 9000 : 14000);
}
function hideTeaser() { if (el.teaser) el.teaser.hidden = true; el.launcher?.classList.remove("ping", "peek"); }

// ---------------- events ----------------
function onPanelClick(e) {
  const b = e.target.closest("[data-n]");
  const a = e.target.closest("a[href^='#']");
  if (a && !b) { if (window.innerWidth < 640) close(); return; }
  if (!b) return;
  const n = b.dataset.n, id = b.dataset.id;
  if (n === "add") { window.Store.addToCart(id, { source: "chat" }); b.textContent = L.inCart; b.classList.add("done"); b.disabled = true; updateCartBar(); burst(b); mood("happy", 1600); Live.addMsg(convId, { role: "event", text: "הוסיף/ה לסל: " + short(T.byId(id)) }); }
  else if (n === "more") { const p = T.byId(id); send(`${L.ask}: ${short(p)}`, { q: `ספרי לי עוד על ${short(p)} – למה הוא מתאים ומה החסרונות?` }); }
  else if (n === "cmp") { window.Store.compareAdd(id); b.textContent = "✓"; const cmp = window.Store.context().compare; if (cmp.length >= 2) window.Store.toast(`${cmp.length} ⇄`, { action: "⇄", onAction: () => window.Store.go("compare") }); }
  else if (n === "full-compare") { b.dataset.ids.split(",").forEach((x) => window.Store.compareAdd(x)); window.Store.go("compare"); if (window.innerWidth < 640) close(); }
  else if (n === "ask") send(b.dataset.label || b.dataset.q, { q: b.dataset.q });
  else if (n === "fb") {
    b.parentElement.querySelectorAll("[data-n=fb]").forEach((x) => x.classList.toggle("on", x === b));
    window.Store.track("feedback", { v: b.dataset.v });
    Live.addMsg(convId, { role: "event", text: b.dataset.v === "up" ? "👍 משוב חיובי" : "👎 משוב שלילי" });
    if (b.dataset.v === "down") {
      downs++;
      if (downs >= 2) { downs = 0; const node = humanBlock("שני משובים שליליים"); const wrap = h(`<div class="n-msg b">${orb("sm")}<div class="n-col"></div></div>`); wrap.lastChild.appendChild(node); el.log.appendChild(wrap); }
      else el.log.appendChild(quickChips(lang === "he" ? L.fbMore : L.fbMore.map((x, i) => [x, strings("he").fbMore[i]])));
      scrollDown();
    }
  }
  else if (n === "speak") { if (tts) speak(b.parentElement.dataset.text || ""); }
  else if (n === "copyans" || n === "copy") { const t = b.dataset.text || b.parentElement.dataset.text || ""; navigator.clipboard?.writeText(t).then(() => window.Store.toast(L.copied), () => window.Store.toast("✗")); }
  else if (n === "open-cart") window.Store.openCart();
  else if (n === "ctx-x") { ctxProduct = null; el.ctx.hidden = true; el.pq.hidden = true; }
}
function submit() {
  const v = el.input.value;
  const img = pendingImage;
  el.input.value = "";
  autosize();
  clearImage();
  send(v, { image: img });
}
function autosize() { el.input.style.height = "auto"; el.input.style.height = Math.min(120, el.input.scrollHeight) + "px"; }
function clearImage() { pendingImage = null; el.thumb.hidden = true; el.thumb.innerHTML = ""; }

async function setupCapabilities() {
  if (!window.claude?.use) { updateStatus(); return; }
  const [t, d, s] = await Promise.all([window.claude.use("tts").catch(() => null), window.claude.use("dictation").catch(() => null), getSample()]);
  tts = t; dict = d;
  if (s) { try { const lim = await s.limits?.(); canImages = !!lim?.images; } catch (e) { canImages = false; } }
  el.voice.hidden = !tts;
  el.voice.setAttribute("aria-pressed", String(speakOn));
  el.mic.hidden = !dict;
  el.cam.hidden = !canImages;
  updateStatus();
}
function setupMic() {
  let base = "", offs = [];
  el.mic.onclick = () => {
    if (el.mic.classList.contains("on")) { dict.stop().catch(() => {}); return; }
    tts?.stop?.();
    base = el.input.value ? el.input.value + " " : "";
    offs.forEach((f) => f()); offs = [];
    offs.push(dict.onPartial(({ text }) => { el.input.value = base + text; autosize(); }));
    offs.push(dict.onFinal(({ text }) => { base += text + " "; el.input.value = base; autosize(); }));
    offs.push(dict.onState(({ state }) => {
      const on = state === "listening" || state === "starting";
      el.mic.classList.toggle("on", on);
      el.root.classList.toggle("listening", on);
      if (state === "idle") { offs.forEach((f) => f()); offs = []; if (el.input.value.trim()) submit(); }
    }));
    dict.start({ language: lang }).catch((err) => { el.mic.classList.remove("on"); el.root.classList.remove("listening"); if (err?.code === "not_granted") el.mic.hidden = true; });
  };
}

export function mount() {
  const root = h(`<div id="noy" dir="rtl">
    <div class="n-teaser" hidden role="status"><button class="t-x" aria-label="סגירת ההודעה">×</button><button class="t-body"><span class="t-who"></span><span class="t-text"></span><span class="t-cta"></span></button></div>
    <button class="n-launch" aria-expanded="false" aria-controls="noy-panel" aria-label="פתיחת צ'אט עם נוי"><span class="n-launch-l"><b></b><small></small></span><span class="n-halo"></span>${orb()}<i class="n-dot"></i></button>
    <section id="noy-panel" class="n-panel" hidden role="dialog" aria-label="צ'אט עם נוי">
      <header class="n-head">
        ${orb()}<div class="n-head-t"><b class="n-head-name"></b><small class="n-status"></small></div>
        <button class="n-ic" data-x="lang" aria-label="שפה" aria-expanded="false">🌐</button>
        <button class="n-ic" data-x="voice" aria-pressed="false" aria-label="הקראת תשובות" hidden>🔊</button>
        <button class="n-ic" data-x="new">↻</button>
        <button class="n-ic n-hide-m" data-x="expand">⤢</button>
        <button class="n-ic" data-x="close">×</button>
      </header>
      <div class="n-langbar" hidden>${Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" aria-pressed="false" lang="${k}">${v.label}</button>`).join("")}</div>
      <div class="n-cartbar" hidden></div>
      <div class="n-log" aria-live="polite">
        <div class="n-welcome">
          <div class="n-hero">${orb()}<h3 class="n-hello"></h3><p class="n-hello-sub"></p><div class="n-langs">${Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" aria-pressed="false" lang="${k}">${v.label}</button>`).join("")}</div></div>
          <div class="n-wprod" hidden></div>
          <div class="n-tiles"></div>
          <p class="n-disclaimer"></p>
        </div>
      </div>
      <div class="n-agtyping" hidden></div>
      <div class="n-pq n-chips" hidden></div>
      <div class="n-ctx" hidden></div>
      <div class="n-thumb" hidden></div>
      <form class="n-compose">
        <button type="button" class="n-ic2 n-cam" aria-label="חיפוש לפי תמונה" hidden>📷</button>
        <input type="file" accept="image/*" capture="environment" hidden>
        <textarea rows="1" aria-label="הודעה" maxlength="600"></textarea>
        <button type="button" class="n-ic2 n-mic" aria-label="דיבור" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/></svg></button>
        <button type="submit" class="n-send" aria-label="שליחה"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg></button>
        <button type="button" class="n-stop" aria-label="עצירה" hidden>■</button>
      </form>
      <div class="n-foot"></div>
    </section>
  </div>`);
  document.body.appendChild(root);
  Object.assign(el, {
    root, panel: root.querySelector(".n-panel"), launcher: root.querySelector(".n-launch"), teaser: root.querySelector(".n-teaser"), log: root.querySelector(".n-log"), welcome: root.querySelector(".n-welcome"), tiles: root.querySelector(".n-tiles"), wprod: root.querySelector(".n-wprod"), input: root.querySelector("textarea"), send: root.querySelector(".n-send"), stop: root.querySelector(".n-stop"), mic: root.querySelector(".n-mic"), cam: root.querySelector(".n-cam"), file: root.querySelector("input[type=file]"), thumb: root.querySelector(".n-thumb"), ctx: root.querySelector(".n-ctx"), pq: root.querySelector(".n-pq"), cartbar: root.querySelector(".n-cartbar"), status: root.querySelector(".n-status"), voice: root.querySelector("[data-x=voice]"), head: root.querySelector(".n-head-name"), hello: root.querySelector(".n-hello"), helloSub: root.querySelector(".n-hello-sub"), disclaimer: root.querySelector(".n-disclaimer"), foot: root.querySelector(".n-foot"), langbar: root.querySelector(".n-langbar"), agentTyping: root.querySelector(".n-agtyping"),
  });
  el.launcher.onclick = open;
  el.teaser.querySelector(".t-body").onclick = () => send(el.teaser.dataset.q);
  el.teaser.querySelector(".t-x").onclick = hideTeaser;
  root.querySelector("[data-x=close]").onclick = close;
  root.querySelector("[data-x=new]").onclick = reset;
  root.querySelector("[data-x=expand]").onclick = () => el.panel.classList.toggle("wide");
  root.querySelector("[data-x=lang]").onclick = (e) => { el.langbar.hidden = !el.langbar.hidden; e.currentTarget.setAttribute("aria-expanded", String(!el.langbar.hidden)); };
  root.addEventListener("click", (e) => { const b = e.target.closest("[data-lang]"); if (b) { setLang(b.dataset.lang); el.langbar.hidden = true; } });
  el.voice.onclick = () => { speakOn = !speakOn; ls("speak", speakOn); el.voice.setAttribute("aria-pressed", String(speakOn)); el.voice.textContent = speakOn ? "🔊" : "🔈"; if (!speakOn) tts?.stop?.(); else window.Store.toast(L.voiceOn); };
  el.voice.textContent = speakOn ? "🔊" : "🔈";
  el.panel.addEventListener("click", onPanelClick);
  el.panel.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  el.input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  el.input.addEventListener("input", autosize);
  root.querySelector(".n-compose").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  el.stop.onclick = () => ctl?.abort();
  el.cam.onclick = () => el.file.click();
  el.file.onchange = () => {
    const f = el.file.files?.[0];
    el.file.value = "";
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { window.Store.toast("עד 8MB"); return; }
    const url = URL.createObjectURL(f);
    pendingImage = { blob: f, url };
    el.thumb.innerHTML = `<img src="${url}" alt=""><span>${esc(L.attach)}</span><button type="button" aria-label="הסרה">×</button>`;
    el.thumb.querySelector("button").onclick = clearImage;
    el.thumb.hidden = false;
    el.input.focus();
  };
  setupMic();
  setupCapabilities();
  applyLang();

  if (history.length) {
    el.welcome.hidden = true;
    for (const m of history) {
      if (m.role === "user") addUser(m.content.replace(/^\(לגבי המוצר [^)]*\) /, ""));
      else if (m.content.startsWith("[נציג] ")) addBot({ text: m.content.slice(7) }, { restore: true, agent: "נציג/ה" });
      else addBot({ text: m.content.replace(/\n\(הוצגו: [^)]*\)$/, ""), ...(m.ui || {}) }, { restore: true });
    }
    updateContext();
  }
  subscribeLive();

  let hi = 0;
  const sub = el.launcher.querySelector("small");
  setInterval(() => { if (!el.panel.hidden || document.hidden) return; hi = (hi + 1) % L.hints.length; sub.textContent = L.hints[hi]; sub.classList.remove("swap"); void sub.offsetWidth; sub.classList.add("swap"); }, 3200);
  let raf = 0;
  window.addEventListener("pointermove", (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const ref = (el.panel.hidden ? el.launcher : el.panel).getBoundingClientRect();
      const cx = ref.left + ref.width / 2, cy = ref.top + 40;
      el.root.style.setProperty("--ex", (Math.max(-1, Math.min(1, (e.clientX - cx) / 400)) * 3).toFixed(1) + "px");
      el.root.style.setProperty("--ey", (Math.max(-1, Math.min(1, (e.clientY - cy) / 400)) * 2.5).toFixed(1) + "px");
    });
  }, { passive: true });
  window.addEventListener("store:route", () => { updateContext(); scheduleTeaser(); });
  window.addEventListener("store:cart", () => { updateCartBar(); Live.saveConv(convId, { cart: window.Store.cartSummary() }); });
  scheduleTeaser();
  window.Assistant = { ask: (q) => { open(); send(q, { q }); }, open };
}
