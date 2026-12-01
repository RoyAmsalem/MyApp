// "נוי" – the shopping assistant UI: launcher, proactive teaser, chat panel
// with streaming answers, product carousels, comparison tables, a guided
// "help me choose" wizard, order tracking, human handoff, quick replies,
// voice in/out, photo search and feedback.
import { PRODUCTS, STORE, CATEGORIES } from "./catalog.js";
import { productArt } from "./art.js";
import * as T from "./tools.js";
import { askAI, offline, WIZARD, wizardResult, aiState, getSample } from "./brain.js";
import { orb, money } from "./store.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const short = (p) => p.name.split(" – ")[0];
const ls = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem("noy:" + k) || "null"); sessionStorage.setItem("noy:" + k, JSON.stringify(v)); } catch (e) { return null; } };

let history = ls("history") || []; // [{role, content, ui?}]
let busy = false;
let ctl = null;
let speakOn = ls("speak") ?? false;
let tts = null, dict = null, canImages = false;
let ctxProduct = null; // product chip shown above composer
let pendingImage = null;
let teaserTimer = null;

const el = {};
function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// ---------------- markdown-lite with safe links ----------------
function rich(text) {
  let s = esc(text);
  s = s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  // [label](#p-slug) internal links, and bare https links
  s = s.replace(/\[([^\]]+)\]\((#[a-z0-9-]+)\)/gi, '<a href="$2" class="in">$1</a>');
  s = s.replace(/(^|\s)(https:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  // Product names mentioned in text become links to their page.
  for (const p of PRODUCTS) {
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
    const c = h(`<div class="n-card${idx === 0 && ps.length > 1 ? " top" : ""}" role="listitem">
      <a href="#p-${p.slug}" class="n-img"><img src="${productArt(p)}" alt="">${sale ? `<span>-${sale}%</span>` : ""}</a>
      <a href="#p-${p.slug}" class="n-name">${esc(short(p))}</a>
      <div class="n-meta"><span class="n-star">★ ${p.rating}</span>${p.online ? `<span class="ok">במלאי</span>` : `<span class="warn">באיסוף</span>`}</div>
      <div class="n-price"><b>${money(p.price)}</b>${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}</div>
      <div class="n-acts"><button class="n-btn pri" data-n="add" data-id="${p.id}">לסל</button><button class="n-btn" data-n="more" data-id="${p.id}" aria-label="שאלו על ${esc(short(p))}">שאלה</button><button class="n-btn" data-n="cmp" data-id="${p.id}" aria-label="הוספה להשוואה">⇄</button></div>
    </div>`);
    node.appendChild(c);
  });
  return node;
}
function compareBlock(ids) {
  const c = T.compare(ids);
  if (c.products.length < 2) return null;
  const rows = Object.entries(c.specs).filter(([, v]) => new Set(v).size > 1).slice(0, 7);
  const node = h(`<div class="n-cmp"><div class="n-cmp-scroll"><table><thead><tr><th></th>${c.products.map((p) => `<th><a href="#p-${T.byId(p.id).slug}">${esc(short(T.byId(p.id)))}</a></th>`).join("")}</tr></thead><tbody>
    <tr><th>מחיר</th>${c.products.map((p) => `<td class="${p.price === Math.min(...c.products.map((x) => x.price)) ? "win" : ""}"><b>${money(p.price)}</b></td>`).join("")}</tr>
    <tr><th>דירוג</th>${c.products.map((p) => `<td class="${p.rating === Math.max(...c.products.map((x) => x.rating)) ? "win" : ""}">★ ${p.rating}</td>`).join("")}</tr>
    <tr><th>אחריות</th>${c.products.map((p) => `<td>${esc(p.warranty)}</td>`).join("")}</tr>
    ${c.products.some((p) => p.energy_cost_year) ? `<tr><th>חשמל/שנה</th>${c.products.map((p) => `<td>${p.energy_cost_year ? money(p.energy_cost_year) : "—"}</td>`).join("")}</tr>` : ""}
    ${rows.map(([k, v]) => `<tr><th>${esc(k)}</th>${v.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}
  </tbody></table></div><button class="n-link" data-n="full-compare" data-ids="${ids.join(",")}">להשוואה המלאה ←</button></div>`);
  return node;
}
function orderBlock(o) {
  return h(`<div class="n-order"><div class="n-order-h"><b>הזמנה ${esc(o.order)}</b><span>${esc(o.items)}</span></div><ol>${o.steps.map((s, i) => `<li class="${i < o.current ? "done" : i === o.current ? "now" : ""}">${esc(s)}</li>`).join("")}</ol><p>⏱️ ${esc(o.eta)}</p></div>`);
}
function humanBlock() {
  const sum = history.filter((m) => m.role === "user").slice(-4).map((m) => "• " + m.content).join("\n");
  const node = h(`<div class="n-human"><b>מעבירה לנציג אנושי</b><p>שעות פעילות: א'-ה' 8:00–20:00, ו' 8:00–13:00</p>
    <div class="n-human-acts"><span>וואטסאפ: <b dir="ltr">${STORE.whatsapp}</b></span><span>טלפון: <b dir="ltr">${STORE.phone}</b></span></div>
    <details><summary>הסיכום שהנציג יקבל</summary><pre></pre></details>
    <button class="n-btn pri" data-n="copy" data-text="">העתקת הסיכום</button></div>`);
  const text = `פנייה מהצ'אט באתר ${STORE.name}\n${sum}\nעמוד: ${location.hash || "ראשי"}`;
  node.querySelector("pre").textContent = text;
  node.querySelector("[data-n=copy]").dataset.text = text;
  window.Store.track("handoff");
  return node;
}
function linkBlock(b) { return h(`<a class="n-linkcard" href="${esc(b.href)}">📄 ${esc(b.label)} ←</a>`); }

function wizardBlock(state = { step: "start", answers: {} }) {
  const node = h(`<div class="n-wiz" aria-live="polite"></div>`);
  const draw = () => {
    node.innerHTML = "";
    let q, opts;
    if (state.step === "start") ({ q, options: opts } = WIZARD.start);
    else {
      const steps = WIZARD[state.cat];
      const i = Number(state.step);
      if (i >= steps.length) {
        const ps = wizardResult(state.cat, state.answers);
        node.appendChild(h(`<div class="n-wiz-done">✨ ההתאמות הכי טובות בשבילכם:</div>`));
        const cards = productCards(ps.map((p) => p.id));
        if (cards) node.appendChild(cards); else node.appendChild(h(`<p>לא מצאתי התאמה בתקציב הזה. נסו תקציב גבוה יותר.</p>`));
        window.Store.track("recommend", { ids: ps.map((p) => p.id), via: "wizard" });
        const again = h(`<button class="n-link">להתחיל מחדש</button>`);
        again.onclick = () => { state.step = "start"; state.answers = {}; draw(); };
        node.appendChild(again);
        return;
      }
      ({ q, options: opts } = steps[i]);
    }
    const total = state.cat ? WIZARD[state.cat].length : 3;
    const idx = state.step === "start" ? 0 : Number(state.step) + 1;
    node.appendChild(h(`<div class="n-wiz-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total + 1}" aria-valuenow="${idx}"><i style="--p:${((idx + 0.5) / (total + 1)) * 100}%"></i></div>`));
    node.appendChild(h(`<div class="n-wiz-q">${esc(q)}</div>`));
    const row = h(`<div class="n-chips"></div>`);
    opts.forEach(([label, val]) => {
      const b = h(`<button class="n-chip">${esc(label)}</button>`);
      b.onclick = () => {
        if (state.step === "start") { state.cat = val; state.step = 0; }
        else { state.answers[WIZARD[state.cat][state.step].key] = val; state.step = Number(state.step) + 1; }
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

function quickChips(list) {
  const row = h(`<div class="n-chips n-quick"></div>`);
  list.forEach((q) => {
    const b = h(`<button class="n-chip"></button>`);
    b.textContent = q;
    b.onclick = () => { row.remove(); send(q); };
    row.appendChild(b);
  });
  return row;
}

// ---------------- messages ----------------
function addUser(text, img) {
  const m = h(`<div class="n-msg u"><div class="n-bubble"></div></div>`);
  m.firstChild.textContent = text;
  if (img) m.firstChild.prepend(h(`<img class="n-upimg" src="${img}" alt="תמונה שצורפה">`));
  el.log.appendChild(m);
  scrollDown();
}
function addBot(ans, { restore } = {}) {
  const m = h(`<div class="n-msg b">${orb("sm")}<div class="n-col"><div class="n-bubble"></div></div></div>`);
  const col = m.querySelector(".n-col");
  m.querySelector(".n-bubble").innerHTML = rich(ans.text || "");
  if (!ans.text) m.querySelector(".n-bubble").remove();
  if (ans.compare) { const b = compareBlock(ans.compare); if (b) col.appendChild(b); }
  if (ans.products?.length) { const b = productCards(ans.products); if (b) col.appendChild(b); }
  for (const b of ans.blocks || []) {
    if (b.type === "wizard") col.appendChild(wizardBlock());
    else if (b.type === "order") col.appendChild(orderBlock(b.order));
    else if (b.type === "human") col.appendChild(humanBlock());
    else if (b.type === "link") col.appendChild(linkBlock(b));
  }
  if (!restore) {
    const fb = h(`<div class="n-fb"><button data-n="fb" data-v="up" aria-label="תשובה טובה">👍</button><button data-n="fb" data-v="down" aria-label="תשובה לא טובה">👎</button>${tts ? `<button data-n="speak" aria-label="הקראה">🔊</button>` : ""}<button data-n="copyans" aria-label="העתקה">⧉</button>${ans.source === "demo" ? `<span class="n-src" title="Claude לא זמין כרגע; התשובה מחיפוש בקטלוג">מצב חיפוש</span>` : ""}</div>`);
    fb.dataset.text = ans.text || "";
    col.appendChild(fb);
  }
  el.log.appendChild(m);
  if (ans.quick?.length && !restore) el.log.appendChild(quickChips(ans.quick));
  scrollDown();
  return m;
}
function scrollDown() { requestAnimationFrame(() => (el.log.scrollTop = el.log.scrollHeight)); }

function typing() {
  const t = h(`<div class="n-msg b n-typing">${orb("sm")}<div class="n-bubble"><span class="dots"><i></i><i></i><i></i></span><small>${aiState === "off" ? "מחפשת בקטלוג…" : "נוי חושבת…"}</small></div></div>`);
  el.log.appendChild(t);
  scrollDown();
  return t;
}

// ---------------- send ----------------
async function send(text, { image } = {}) {
  text = (text || "").trim();
  if ((!text && !image) || busy) return;
  hideTeaser();
  open();
  el.log.querySelectorAll(".n-quick").forEach((q) => q.remove());
  el.welcome.hidden = true;
  const ctx = window.Store.context();
  if (ctxProduct && !ctx.product_id) ctx.product_id = ctxProduct;
  const label = text || "מה זה? מצאי לי מוצר מתאים";
  addUser(label, image?.url);
  history.push({ role: "user", content: (ctxProduct ? `(לגבי המוצר ${T.byId(ctxProduct)?.name}) ` : "") + label });
  window.Store.track("chat_q", { q: label, product: ctx.product_id });
  busy = true;
  setBusy(true);
  const tip = typing();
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
  if (!ans) ans = image ? { text: "זיהוי תמונות עובד כשנוי מחוברת ל-Claude. בינתיים, כתבו לי מה המכשיר ואמצא תחליף 🙂", products: [], quick: ["מכונת כביסה", "מקרר", "מזגן"], blocks: [], source: "demo" } : offline(history, ctx);
  if (ans.cancelled && !ans.text) ans.text = "עצרתי. במה עוד אפשר לעזור?";
  history.push({ role: "assistant", content: ans.text + (ans.products?.length ? `\n(הוצגו: ${ans.products.map((id) => T.byId(id)?.name).join(", ")})` : ""), ui: { products: ans.products, compare: ans.compare, blocks: (ans.blocks || []).filter((b) => b.type !== "wizard" && b.type !== "human") } });
  history = history.slice(-30);
  ls("history", history);
  if (ans.products?.length) window.Store.track("recommend", { ids: ans.products });
  addBot(ans);
  updateStatus();
  if (speakOn && tts && ans.text) speak(ans.text);
  busy = false;
  setBusy(false);
  ctl = null;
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
  const clean = text.replace(/https?:\/\/\S+/g, "").replace(/[*_#⇄]/g, "").replace(/₪/g, " שקלים").slice(0, 1800);
  tts.speak(clean, { language: "he" }).catch(() => {}).finally(() => el.root.classList.remove("speaking"));
}

// ---------------- panel ----------------
function open() {
  if (!el.panel.hidden) return;
  el.panel.hidden = false;
  el.launcher.setAttribute("aria-expanded", "true");
  el.launcher.classList.add("hide");
  hideTeaser();
  updateContextChip();
  updateCartBar();
  window.Store.track("chat_open");
  setTimeout(() => el.input.focus(), 50);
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
  history = [];
  ls("history", history);
  el.log.innerHTML = "";
  el.welcome.hidden = false;
  el.log.appendChild(el.welcome);
}

function updateStatus() {
  el.status.textContent = aiState === "on" ? "AI · עונה בעברית, عربي, Русский, English" : aiState === "off" ? "מצב חיפוש · בלי AI כרגע" : "עונה תוך שניות";
}
function updateContextChip() {
  const c = window.Store.context();
  ctxProduct = c.product_id;
  const p = ctxProduct && T.byId(ctxProduct);
  el.ctx.hidden = !p;
  if (p) {
    el.ctx.innerHTML = `<img src="${productArt(p)}" alt=""><span>שואלים על: <b>${esc(short(p))}</b></span><button data-n="ctx-x" aria-label="שאלה כללית">×</button>`;
  }
  // Welcome tiles adapt to the page.
  const tints = [["#14b8a6", "#6366f1"], ["#6366f1", "#ec4899"], ["#f59e0b", "#ec4899"], ["#14b8a6", "#f59e0b"], ["#6366f1", "#14b8a6"], ["#ec4899", "#6366f1"]];
  el.tiles.innerHTML = tilesFor(c).map(([icon, label, q], i) => `<button class="n-tile" data-n="ask" data-q="${esc(q)}" style="--c1:${tints[i][0]};--c2:${tints[i][1]}"><span class="ti">${icon}</span>${esc(label)}</button>`).join("");
}
function tilesFor(c) {
  if (c.page === "product") return [["📏", "האם זה מתאים לי?", "האם המוצר הזה מתאים לי? מה כדאי לבדוק?"], ["⚡", "כמה עולה בחשמל?", "כמה המוצר הזה עולה בחשמל בשנה?"], ["🚚", "מתי יגיע?", "מתי זה יגיע אליי?"], ["⇄", "השוואה לחלופה", "השווי לחלופה הכי קרובה"], ["🎁", "יש מבצע?", "יש מבצע חבילה על המוצר?"], ["🧑‍💼", "נציג אנושי", "אני רוצה לדבר עם נציג"]];
  return [["🧭", "עזרו לי לבחור", "עזרו לי לבחור"], ["❄️", "איזה מזגן מתאים?", "איזה מזגן מתאים לחדר שלי?"], ["⇄", "השוואת דגמים", "אני מתלבט בין דגמים, תשווי לי"], ["🔥", "מבצעים עכשיו", "מה המבצעים הכי שווים עכשיו?"], ["📦", "איפה ההזמנה שלי?", "איפה ההזמנה שלי?"], ["🧑‍💼", "נציג אנושי", "אני רוצה לדבר עם נציג"]];
}
function updateCartBar() {
  const c = window.Store.cartSummary();
  el.cartbar.hidden = !c.count;
  if (c.count) {
    const pct = Math.min(100, (c.total / STORE.freeShippingFrom) * 100);
    el.cartbar.innerHTML = `<button data-n="open-cart">🛒 ${c.count} בסל · ${money(c.total)}</button><span>${c.left_for_free_shipping > 0 ? `עוד ${money(c.left_for_free_shipping)} למשלוח חינם` : "משלוח חינם ✓"}</span><i style="--w:${pct}%"></i>`;
  }
}

// ---------------- proactive teaser ----------------
function scheduleTeaser() {
  clearTimeout(teaserTimer);
  hideTeaser();
  if (!el.panel.hidden || ls("teased-" + location.hash)) return;
  const c = window.Store.context();
  const p = c.product_id && T.byId(c.product_id);
  const msg = p
    ? p.category === "ac" ? ["מתלבטים אם המזגן מספיק חזק לחדר?", `איזה גודל חדר מתאים ל${short(p)}?`]
    : p.category === "washers" || p.category === "fridges" ? ["רוצים לבדוק שזה נכנס בנישה?", "האם זה נכנס לנישה שלי?"]
    : p.category === "tv" ? ["לא בטוחים איזה גודל מסך?", "איזה גודל מסך מתאים למרחק שלי?"]
    : ["יש שאלה על המוצר? אני כאן", "ספרי לי עוד על המוצר"]
    : c.page === "category" ? [`צריכים עזרה לבחור ${c.category}?`, `עזרי לי לבחור ${c.category}`]
    : c.cart.count && c.cart.left_for_free_shipping > 0 && c.cart.left_for_free_shipping < 600 ? [`עוד ${money(c.cart.left_for_free_shipping)} ויש משלוח חינם 🎁`, "מה כדאי להוסיף כדי לקבל משלוח חינם?"]
    : ["היי! מחפשים משהו? אשמח לעזור 👋", "עזרו לי לבחור"];
  teaserTimer = setTimeout(() => {
    if (!el.panel.hidden) return;
    el.teaser.querySelector(".t-text").textContent = msg[0];
    el.teaser.querySelector(".t-cta").textContent = msg[1] + " ←";
    el.launcher.classList.add("peek");
    el.teaser.dataset.q = msg[1];
    el.teaser.hidden = false;
    el.launcher.classList.add("ping");
    ls("teased-" + location.hash, true);
    window.Store.track("teaser", { page: c.page });
  }, p ? 9000 : 14000);
}
function hideTeaser() { if (el.teaser) el.teaser.hidden = true; el.launcher?.classList.remove("ping", "peek"); }

// ---------------- events ----------------
function onPanelClick(e) {
  const b = e.target.closest("[data-n]");
  const a = e.target.closest("a[href^='#']");
  if (a && !b) { // internal links: navigate and keep the chat open on desktop, close on phones
    if (window.innerWidth < 640) close();
    return;
  }
  if (!b) return;
  const n = b.dataset.n, id = b.dataset.id;
  if (n === "add") { window.Store.addToCart(id, { source: "chat" }); b.textContent = "✓ בסל"; b.classList.add("done"); b.disabled = true; updateCartBar(); burst(b); mood("happy", 1600); }
  else if (n === "more") { const p = T.byId(id); send(`ספרי לי עוד על ${short(p)} – למה הוא מתאים ומה החסרונות?`); }
  else if (n === "cmp") { window.Store.compareAdd(id); b.textContent = "✓"; const cmp = window.Store.context().compare; if (cmp.length >= 2) window.Store.toast(`${cmp.length} מוצרים בהשוואה`, { action: "להשוואה", onAction: () => window.Store.go("compare") }); }
  else if (n === "full-compare") { b.dataset.ids.split(",").forEach((x) => window.Store.compareAdd(x)); window.Store.go("compare"); if (window.innerWidth < 640) close(); }
  else if (n === "ask") send(b.dataset.q);
  else if (n === "fb") { b.parentElement.querySelectorAll("[data-n=fb]").forEach((x) => x.classList.toggle("on", x === b)); window.Store.track("feedback", { v: b.dataset.v }); if (b.dataset.v === "down") el.log.appendChild(quickChips(["תציעי משהו אחר", "לדבר עם נציג"])); scrollDown(); }
  else if (n === "speak") { if (tts) speak(b.parentElement.dataset.text || ""); }
  else if (n === "copyans" || n === "copy") { const t = b.dataset.text || b.parentElement.dataset.text || ""; navigator.clipboard?.writeText(t).then(() => window.Store.toast("הועתק"), () => window.Store.toast("לא הצלחתי להעתיק")); }
  else if (n === "open-cart") window.Store.openCart();
  else if (n === "ctx-x") { ctxProduct = null; el.ctx.hidden = true; }
}

function onKey(e) {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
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
  if (s) {
    try { const lim = await s.limits?.(); canImages = !!lim?.images; } catch (e) { canImages = false; }
  }
  el.voice.hidden = !tts;
  el.voice.setAttribute("aria-pressed", String(speakOn));
  el.mic.hidden = !dict;
  el.cam.hidden = !canImages;
  updateStatus();
}

function setupMic() {
  let base = "";
  let offs = [];
  el.mic.onclick = () => {
    if (el.mic.classList.contains("on")) { dict.stop().catch(() => {}); return; }
    tts?.stop?.();
    base = el.input.value ? el.input.value + " " : "";
    offs.forEach((f) => f()); offs = [];
    offs.push(dict.onPartial(({ text }) => { el.input.value = base + text; autosize(); }));
    offs.push(dict.onFinal(({ text }) => { base += text + " "; el.input.value = base; autosize(); }));
    offs.push(dict.onState(({ state }) => {
      el.mic.classList.toggle("on", state === "listening" || state === "starting");
      el.root.classList.toggle("listening", state === "listening" || state === "starting");
      if (state === "idle") { offs.forEach((f) => f()); offs = []; if (el.input.value.trim()) submit(); }
    }));
    dict.start({ language: "he" }).catch((err) => { el.mic.classList.remove("on"); if (err?.code === "not_granted") el.mic.hidden = true; });
  };
}

export function mount() {
  const root = h(`<div id="noy" dir="rtl">
    <div class="n-teaser" hidden role="status"><button class="t-x" aria-label="סגירת ההודעה">×</button><button class="t-body"><span class="t-who">נוי · עוזרת קניות AI</span><span class="t-text"></span><span class="t-cta"></span></button></div>
    <button class="n-launch" aria-expanded="false" aria-controls="noy-panel" aria-label="פתיחת צ'אט עם נוי, עוזרת הקניות"><span class="n-launch-l"><b>צריכים עזרה?</b><small>נוי, עוזרת קניות AI</small></span><span class="n-halo"></span>${orb()}<i class="n-dot"></i></button>
    <section id="noy-panel" class="n-panel" hidden role="dialog" aria-label="צ'אט עם נוי, עוזרת הקניות">
      <header class="n-head">
        ${orb()}<div class="n-head-t"><b>נוי · עוזרת קניות</b><small class="n-status">עונה תוך שניות</small></div>
        <button class="n-ic" data-x="voice" aria-pressed="false" aria-label="הקראת תשובות בקול" hidden>🔊</button>
        <button class="n-ic" data-x="new" aria-label="שיחה חדשה" title="שיחה חדשה">↻</button>
        <button class="n-ic" data-x="expand" aria-label="הגדלה" title="הגדלה">⤢</button>
        <button class="n-ic" data-x="close" aria-label="סגירה">×</button>
      </header>
      <div class="n-cartbar" hidden></div>
      <div class="n-log" aria-live="polite">
        <div class="n-welcome">
          <div class="n-hero">${orb()}<h3>היי, אני נוי</h3><p>אני מכירה כל מוצר ב${esc(STORE.name)}: מידות, מלאי, מחירים, אחריות ומשלוחים. שאלו אותי כל דבר.</p><div class="n-langs"><span>עברית</span><span>العربية</span><span>Русский</span><span>English</span></div></div>
          <div class="n-tiles"></div>
          <p class="n-disclaimer">נוי היא עוזרת AI. המחירים והמלאי נלקחים מהקטלוג; לפני רכישה כדאי לוודא בדף המוצר.</p>
        </div>
      </div>
      <div class="n-ctx" hidden></div>
      <div class="n-thumb" hidden></div>
      <form class="n-compose">
        <button type="button" class="n-ic2 n-cam" aria-label="חיפוש לפי תמונה" title="צלמו מכשיר או מדבקת דגם" hidden>📷</button>
        <input type="file" accept="image/*" capture="environment" hidden>
        <textarea rows="1" placeholder="שאלו את נוי כל דבר…" aria-label="הודעה לנוי" maxlength="600"></textarea>
        <button type="button" class="n-ic2 n-mic" aria-label="דיבור במקום הקלדה" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/></svg></button>
        <button type="submit" class="n-send" aria-label="שליחה"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z" transform="scale(-1 1) translate(-24 0)"/></svg></button>
        <button type="button" class="n-stop" aria-label="עצירה" hidden>■</button>
      </form>
      <div class="n-foot">Enter לשליחה · Shift+Enter לשורה חדשה · Esc לסגירה</div>
    </section>
  </div>`);
  document.body.appendChild(root);
  Object.assign(el, {
    root, panel: root.querySelector(".n-panel"), launcher: root.querySelector(".n-launch"), teaser: root.querySelector(".n-teaser"), log: root.querySelector(".n-log"), welcome: root.querySelector(".n-welcome"), tiles: root.querySelector(".n-tiles"), input: root.querySelector("textarea"), send: root.querySelector(".n-send"), stop: root.querySelector(".n-stop"), mic: root.querySelector(".n-mic"), cam: root.querySelector(".n-cam"), file: root.querySelector("input[type=file]"), thumb: root.querySelector(".n-thumb"), ctx: root.querySelector(".n-ctx"), cartbar: root.querySelector(".n-cartbar"), status: root.querySelector(".n-status"), voice: root.querySelector("[data-x=voice]"),
  });
  el.launcher.onclick = open;
  el.teaser.querySelector(".t-body").onclick = () => send(el.teaser.dataset.q);
  el.teaser.querySelector(".t-x").onclick = hideTeaser;
  root.querySelector("[data-x=close]").onclick = close;
  root.querySelector("[data-x=new]").onclick = reset;
  root.querySelector("[data-x=expand]").onclick = () => el.panel.classList.toggle("wide");
  el.voice.onclick = () => { speakOn = !speakOn; ls("speak", speakOn); el.voice.setAttribute("aria-pressed", String(speakOn)); el.voice.textContent = speakOn ? "🔊" : "🔈"; if (!speakOn) tts?.stop?.(); else window.Store.toast("נוי תקריא את התשובות בקול"); };
  el.voice.textContent = speakOn ? "🔊" : "🔈";
  el.panel.addEventListener("click", onPanelClick);
  el.panel.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  el.input.addEventListener("keydown", onKey);
  el.input.addEventListener("input", autosize);
  root.querySelector(".n-compose").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  el.stop.onclick = () => ctl?.abort();
  el.cam.onclick = () => el.file.click();
  el.file.onchange = () => {
    const f = el.file.files?.[0];
    el.file.value = "";
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { window.Store.toast("התמונה גדולה מדי (עד 8MB)"); return; }
    const url = URL.createObjectURL(f);
    pendingImage = { blob: f, url };
    el.thumb.innerHTML = `<img src="${url}" alt=""><span>תמונה מצורפת · נוי תזהה את המכשיר ותמצא תחליף</span><button type="button" aria-label="הסרה">×</button>`;
    el.thumb.querySelector("button").onclick = clearImage;
    el.thumb.hidden = false;
    el.input.focus();
  };
  setupMic();
  setupCapabilities();
  // Rotating hint under "צריכים עזרה?"
  const hints = ["נוי, עוזרת קניות AI", "איזה מזגן מתאים לי?", "משווה דגמים בשבילכם", "בודקת אם זה נכנס לנישה", "אפשר גם לדבר איתי 🎙️"];
  let hi = 0;
  const sub = el.launcher.querySelector("small");
  setInterval(() => { if (!el.panel.hidden || document.hidden) return; hi = (hi + 1) % hints.length; sub.textContent = hints[hi]; sub.classList.remove("swap"); void sub.offsetWidth; sub.classList.add("swap"); }, 3200);
  // Eyes follow the pointer.
  let raf = 0;
  window.addEventListener("pointermove", (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = el.launcher.getBoundingClientRect();
      const ref = el.panel.hidden ? r : el.panel.getBoundingClientRect();
      const cx = ref.left + ref.width / 2, cy = ref.top + 40;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 400)), dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 400));
      el.root.style.setProperty("--ex", (dx * 3).toFixed(1) + "px");
      el.root.style.setProperty("--ey", (dy * 2.5).toFixed(1) + "px");
    });
  }, { passive: true });
  updateContextChip();

  // restore previous conversation in this tab
  if (history.length) {
    el.welcome.hidden = true;
    for (const m of history) {
      if (m.role === "user") addUser(m.content.replace(/^\(לגבי המוצר [^)]*\) /, ""));
      else addBot({ text: m.content.replace(/\n\(הוצגו: [^)]*\)$/, ""), ...(m.ui || {}) }, { restore: true });
    }
  }
  window.addEventListener("store:route", () => { updateContextChip(); scheduleTeaser(); });
  window.addEventListener("store:cart", updateCartBar);
  scheduleTeaser();
  window.Assistant = { ask: (q) => { open(); send(q); }, open };
}
