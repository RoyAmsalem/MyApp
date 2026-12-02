// The demo storefront: a small single-page shop (home, category, search,
// product, compare, cart, checkout, info pages, merchant insights).
// Exposes window.Store so the assistant can read context and act.
import { PRODUCTS, CATEGORIES, STORE, INFO_PAGES, BRANDS } from "./catalog.js";
import { productArt, COLOR_NAMES, COLOR_SWATCH } from "./art.js";
import * as T from "./tools.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const money = (n) => `₪${Number(n).toLocaleString("he-IL")}`;
const short = (p) => p.name.split(" – ")[0];
const stars = (r) => `<span class="stars" aria-label="דירוג ${r} מתוך 5"><span style="--r:${(r / 5) * 100}%"></span></span>`;
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem("volta:" + k) || "null"); localStorage.setItem("volta:" + k, JSON.stringify(v)); } catch (e) { return null; } };

const state = {
  cart: store("cart") || [],
  compare: store("compare") || [],
  wish: store("wish") || [],
  view: "home",
  param: null,
  search: "",
  filters: {},
  sort: "popular",
  color: {},
  events: store("events") || [],
};

// ---------------- analytics (merchant insights) ----------------
function track(type, data = {}) {
  state.events.push({ type, t: Date.now(), ...data });
  if (state.events.length > 400) state.events = state.events.slice(-400);
  store("events", state.events);
}

// ---------------- cart ----------------
function cartSummary() {
  const items = state.cart.map((c) => ({ ...c, p: T.byId(c.id) })).filter((c) => c.p);
  const total = items.reduce((s, c) => s + c.p.price * c.qty + (c.install ? c.p.installFee : 0), 0);
  return {
    count: items.reduce((s, c) => s + c.qty, 0),
    total,
    items: items.map((c) => ({ id: c.id, name: c.p.name, qty: c.qty, price: c.p.price, color: COLOR_NAMES[c.color] })),
    left_for_free_shipping: Math.max(0, STORE.freeShippingFrom - total),
  };
}
function saveCart() { store("cart", state.cart); renderBadges(); if (!$("#cart").hidden) renderCart(); window.dispatchEvent(new CustomEvent("store:cart")); }
function addToCart(id, { qty = 1, color, source = "store", silent } = {}) {
  const p = T.byId(id);
  if (!p) return;
  color = color && p.colors.includes(color) ? color : state.color[p.id] || p.colors[0];
  const line = state.cart.find((c) => c.id === p.id && c.color === color);
  if (line) line.qty += qty; else state.cart.push({ id: p.id, color, qty, install: p.installFee > 0 });
  saveCart();
  track("add_to_cart", { id: p.id, price: p.price, source });
  if (!silent) toast(`נוסף לסל: ${short(p)}`, { action: "לסל", onAction: openCart, img: productArt(p, "front", color) });
}

// ---------------- toasts ----------------
function toast(msg, { action, onAction, img } = {}) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `${img ? `<img src="${img}" alt="">` : ""}<span></span>${action ? `<button type="button">${esc(action)}</button>` : ""}`;
  el.querySelector("span").textContent = msg;
  if (action) el.querySelector("button").onclick = () => { onAction(); el.remove(); };
  box.appendChild(el);
  setTimeout(() => el.classList.add("out"), 3600);
  setTimeout(() => el.remove(), 4000);
}

// ---------------- routing ----------------
// Back-office screens (agent inbox, console) register here.
const EXTRA = {};
let leaveExtra = null;
export function registerView(name, render, leave) { EXTRA[name] = { render, leave }; }
function go(hash) {
  if (location.hash.slice(1) === hash) route(); else location.hash = hash;
}
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const [view, ...rest] = h.split("-");
  const param = rest.join("-");
  state.view = EXTRA[view] ? view : ["c", "p", "info"].includes(view) ? view : ["compare", "checkout", "search", "insights", "done", "wish", "deals"].includes(view) ? view : "home";
  state.param = param || null;
  closeCart();
  render();
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  window.dispatchEvent(new CustomEvent("store:route", { detail: context() }));
  track("page", { view: state.view, param: state.param });
}
function context() {
  const p = state.view === "p" ? T.byId(state.param) : null;
  const c = cartSummary();
  return {
    page: state.view === "p" ? "product" : state.view === "c" ? "category" : state.view,
    product_id: p?.id || null,
    product_name: p?.name || null,
    category: state.view === "c" ? T.catName(state.param) : p?.categoryName || null,
    cart: { count: c.count, total: c.total, left_for_free_shipping: c.left_for_free_shipping },
    compare: state.compare,
  };
}

// ---------------- product card ----------------
function card(p, { compact } = {}) {
  const sale = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const inCmp = state.compare.includes(p.id);
  const wished = state.wish.includes(p.id);
  return `<article class="pcard" data-id="${p.id}">
    <a class="pimg" href="#p-${p.slug}" aria-label="${esc(short(p))}"><img src="${productArt(p)}" alt="" loading="lazy" width="200" height="200">${sale ? `<span class="badge sale">-${sale}%</span>` : ""}${p.online === 0 ? `<span class="badge soft">באיסוף מסניף</span>` : ""}</a>
    <button class="wish ${wished ? "on" : ""}" data-act="wish" data-id="${p.id}" aria-pressed="${wished}" aria-label="שמירה למועדפים">♥</button>
    <div class="pbody">
      <span class="pbrand">${esc(p.brand)}</span>
      <a class="pname" href="#p-${p.slug}">${esc(short(p))}</a>
      <span class="prating">${stars(p.rating)} <small>${p.rating} (${p.reviews})</small></span>
      <div class="pprice"><b>${money(p.price)}</b>${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}</div>
      ${compact ? "" : `<small class="pinst">או 12 × ${money(Math.ceil(p.price / 12))} ללא ריבית</small>`}
      <div class="pacts">
        <button class="btn primary sm" data-act="add" data-id="${p.id}">הוספה לסל</button>
        ${compact ? "" : `<label class="cmp"><input type="checkbox" data-act="cmp" data-id="${p.id}" ${inCmp ? "checked" : ""}> השוואה</label>`}
      </div>
    </div>
  </article>`;
}
const grid = (ps, opts) => `<div class="grid">${ps.map((p) => card(p, opts)).join("")}</div>`;
const rail = (ps) => `<div class="rail" tabindex="0">${ps.map((p) => card(p, { compact: true })).join("")}</div>`;

// ---------------- views ----------------
function viewHome() {
  const deals = PRODUCTS.filter((p) => p.oldPrice).sort((a, b) => b.oldPrice - b.price - (a.oldPrice - a.price)).slice(0, 10);
  const best = [...PRODUCTS].sort((a, b) => b.reviews * b.rating - a.reviews * a.rating).slice(0, 10);
  const washer = T.byId("wm-nordika-9-2");
  return `
  <section class="hero">
    <div class="hero-text">
      <span class="eyebrow">מבצע כביסה · עד סוף החודש</span>
      <h1>מכונה + מייבש<br>ב-300 ₪ פחות</h1>
      <p>קונים מכונת כביסה ומייבש יחד ומקבלים הנחה, התקנה וחיבור בחינם ופינוי של המכונה הישנה.</p>
      <div class="hero-cta"><a class="btn primary" href="#c-washers">למכונות הכביסה</a><button class="btn ghost" data-act="ask" data-q="עזרו לי לבחור מכונת כביסה">לא בטוחים? נוי תעזור לבחור</button></div>
    </div>
    <div class="hero-art"><img src="${productArt(washer, "angle")}" alt=""><img class="h2" src="${productArt(T.byId("dr-nordika-9-1"), "front")}" alt=""></div>
  </section>
  <section class="usps">
    <div><b>משלוח חינם</b><span>מעל ${money(STORE.freeShippingFrom)}</span></div>
    <div><b>עד 36 תשלומים</b><span>12 ללא ריבית</span></div>
    <div><b>אחריות יבואן רשמי</b><span>על כל המוצרים</span></div>
    <div><b>איסוף היום</b><span>מ-5 סניפים</span></div>
  </section>
  <section><div class="sec-head"><h2>קטגוריות</h2></div>
    <div class="cats">${CATEGORIES.map((c) => { const p = PRODUCTS.find((x) => x.category === c.key && x.colors.length) || PRODUCTS.find((x) => x.category === c.key); return `<a class="cat" href="#c-${c.key}"><img src="${productArt(p)}" alt="" loading="lazy"><span>${esc(c.name)}</span></a>`; }).join("")}</div>
  </section>
  <section class="ai-band">
    <div><span class="eyebrow">חדש · עוזרת קניות חכמה</span><h2>שואלים בעברית, מקבלים תשובה מדויקת</h2>
    <p>איזה מזגן מתאים לחדר של 20 מ"ר? כמה המקרר הזה עולה בחשמל בשנה? המכונה נכנסת לנישה של 60 ס"מ? נוי בודקת בקטלוג ועונה בשניות, ואפשר גם לדבר איתה.</p></div>
    ${orb()}<div class="ai-chips">${["איזה מזגן לחדר של 20 מ\"ר?", "טלוויזיה למרחק 3 מטר", "מקרר עם מצב שבת עד 4,000", "מה ההבדל בין OLED ל-QLED?"].map((q) => `<button class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
  </section>
  <section><div class="sec-head"><h2>מבצעים חמים</h2><a href="#deals">לכל המבצעים</a></div>${rail(deals)}</section>
  <section><div class="sec-head"><h2>הכי נמכרים</h2></div>${rail(best)}</section>
  <section><div class="sec-head"><h2>המותגים שלנו</h2></div><div class="brands">${Object.keys(BRANDS).map((b) => `<button class="brand" data-act="brand" data-brand="${b}" style="--c:${BRANDS[b].accent}">${b}</button>`).join("")}</div></section>`;
}

function filtersFor(ps) {
  const brands = [...new Set(ps.map((p) => p.brand))];
  const f = state.filters;
  return `<aside class="filters" aria-label="סינון">
    <h3>סינון</h3>
    <fieldset><legend>מותג</legend>${brands.map((b) => `<label><input type="checkbox" data-filter="brand" value="${b}" ${f.brand?.includes(b) ? "checked" : ""}> ${b} <small>(${ps.filter((p) => p.brand === b).length})</small></label>`).join("")}</fieldset>
    <fieldset><legend>מחיר</legend><div class="range"><input id="fmin" type="number" inputmode="numeric" placeholder="מ-" value="${f.min ?? ""}" aria-label="מחיר מינימום"><input id="fmax" type="number" inputmode="numeric" placeholder="עד" value="${f.max ?? ""}" aria-label="מחיר מקסימום"></div></fieldset>
    <fieldset><legend>זמינות</legend><label><input type="checkbox" data-filter="stock" ${f.stock ? "checked" : ""}> במלאי לאספקה</label><label><input type="checkbox" data-filter="sale" ${f.sale ? "checked" : ""}> במבצע</label></fieldset>
    <button class="btn ghost sm" data-act="clear-filters">ניקוי סינון</button>
  </aside>`;
}
function applyFilters(ps) {
  const f = state.filters;
  let out = ps.filter((p) => (!f.brand?.length || f.brand.includes(p.brand)) && (f.min == null || p.price >= f.min) && (f.max == null || p.price <= f.max) && (!f.stock || p.online > 0) && (!f.sale || p.oldPrice));
  const s = state.sort;
  out = [...out].sort(s === "price_asc" ? (a, b) => a.price - b.price : s === "price_desc" ? (a, b) => b.price - a.price : s === "rating" ? (a, b) => b.rating - a.rating : (a, b) => b.reviews * b.rating - a.reviews * a.rating);
  return out;
}
function listing(title, ps, sub = "") {
  const shown = applyFilters(ps);
  return `<nav class="crumbs"><a href="#">ראשי</a> / <span>${esc(title)}</span></nav>
  <div class="list-head"><h1>${esc(title)}</h1><span class="muted">${shown.length} מוצרים</span>
  <label class="sort">מיון <select id="sort"><option value="popular">פופולרי</option><option value="price_asc">מחיר: מהנמוך</option><option value="price_desc">מחיר: מהגבוה</option><option value="rating">דירוג</option></select></label>
  <button class="btn ghost sm show-filters" data-act="toggle-filters">סינון</button></div>
  ${sub}
  <div class="listing">${filtersFor(ps)}<div>${shown.length ? grid(shown) : `<div class="empty"><p>אין מוצרים שמתאימים לסינון.</p><button class="btn ghost" data-act="clear-filters">ניקוי סינון</button></div>`}</div></div>`;
}
function viewCategory() {
  const c = CATEGORIES.find((x) => x.key === state.param);
  if (!c) return viewHome();
  const tips = { ac: ['איזה גודל מזגן לחדר של 15 מ"ר?', "מזגן שקט לחדר שינה"], washers: ["מכונה למשפחה של 5", "מכונה שנכנסת לעומק 45"], tv: ["איזה גודל למרחק 3 מטר?", "OLED או QLED?"], fridges: ["מקרר עם מצב שבת", "מקרר למשפחה של 6"] }[c.key] || [];
  const sub = `<div class="assist-strip"><span>מתלבטים? נוי עונה בשניות:</span>${tips.concat(["מה הכי משתלם כאן?"]).map((q) => `<button class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`;
  return listing(c.name, PRODUCTS.filter((p) => p.category === c.key), sub);
}
function viewSearch() {
  const r = T.search({ query: state.search, limit: 40 });
  if (!r.products.length) track("not_found", { q: state.search, where: "search" });
  return r.products.length ? listing(`תוצאות עבור "${state.search}"`, r.products) : `<div class="empty big"><h1>לא מצאנו "${esc(state.search)}"</h1><p>נסו מילה אחרת, או שאלו את נוי במילים שלכם.</p><button class="btn primary" data-act="ask" data-q="${esc(state.search)}">לשאול את נוי</button></div>`;
}

function viewProduct() {
  const p = T.byId(state.param);
  if (!p) return viewHome();
  const color = state.color[p.id] || p.colors[0];
  const sale = p.oldPrice ? p.oldPrice - p.price : 0;
  const d = T.deliveryEstimate(p.id);
  const e = p.energyKwh ? T.energyCost(p.id) : null;
  const b = T.bundleFor(p.id);
  const bp = b && T.byId(b.with_id);
  const related = PRODUCTS.filter((x) => x.category === p.category && x.id !== p.id).sort((a, c) => Math.abs(a.price - p.price) - Math.abs(c.price - p.price)).slice(0, 8);
  const branches = Object.entries(p.stock);
  return `<nav class="crumbs"><a href="#">ראשי</a> / <a href="#c-${p.category}">${esc(p.categoryName)}</a> / <span>${esc(short(p))}</span></nav>
  <div class="pdp">
    <div class="gallery">
      <div class="gmain"><img id="gmain" src="${productArt(p, "front", color)}" alt="${esc(short(p))}">${p.oldPrice ? `<span class="badge sale">חיסכון ${money(sale)}</span>` : ""}</div>
      <div class="gthumbs">${["front", "angle", "detail"].map((v, i) => `<button class="gthumb ${i ? "" : "on"}" data-act="view" data-v="${v}" aria-label="תמונה ${i + 1}"><img src="${productArt(p, v, color)}" alt=""></button>`).join("")}</div>
    </div>
    <div class="pinfo">
      <span class="pbrand">${esc(p.brand)} · מק"ט ${esc(p.sku)}</span>
      <h1>${esc(p.name)}</h1>
      <a class="prating" href="#reviews" data-act="tab" data-tab="reviews">${stars(p.rating)} ${p.rating} · ${p.reviews} ביקורות</a>
      <ul class="hl">${p.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
      <div class="pricebox">
        <div class="pp"><b>${money(p.price)}</b>${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}</div>
        <div class="muted">12 תשלומים של ${money(Math.ceil(p.price / 12))} ללא ריבית · עד 36 תשלומים · חברי מועדון: ${money(Math.round(p.price * 0.95))}</div>
      </div>
      ${p.colors.length > 1 ? `<div class="colors" role="radiogroup" aria-label="צבע"><span>צבע: <b>${COLOR_NAMES[color]}</b></span>${p.colors.map((c) => `<button role="radio" aria-checked="${c === color}" class="sw ${c === color ? "on" : ""}" data-act="color" data-c="${c}" style="--sw:${COLOR_SWATCH[c]}" aria-label="${COLOR_NAMES[c]}"></button>`).join("")}</div>` : ""}
      <div class="buy">
        <div class="qty"><button data-act="qty" data-d="-1" aria-label="פחות">−</button><input id="qty" type="number" min="1" value="1" aria-label="כמות"><button data-act="qty" data-d="1" aria-label="יותר">+</button></div>
        <button class="btn primary lg" data-act="add-pdp" data-id="${p.id}" ${p.online === 0 ? "disabled" : ""}>${p.online === 0 ? "אזל לאספקה" : "הוספה לסל"}</button>
        <button class="btn ghost lg" data-act="buy-now" data-id="${p.id}" ${p.online === 0 ? "disabled" : ""}>קנייה מהירה</button>
      </div>
      ${p.online === 0 ? `<button class="btn ghost" data-act="alert" data-id="${p.id}">🔔 עדכנו אותי כשחוזר למלאי</button>` : ""}
      <div class="facts">
        <div><b>🚚 אספקה</b><span>${p.online ? `צפוי להגיע ב${esc(d.estimated_delivery)} · משלוח ${esc(d.shipping)}` : "כרגע רק באיסוף מסניף"}</span></div>
        <div><b>🏬 איסוף היום</b><span>${d.pickup_today_at.length ? esc(d.pickup_today_at.slice(0, 2).join(", ")) : "לא זמין היום"}</span> <button class="link" data-act="branches">כל הסניפים</button></div>
        <div><b>🛡️ אחריות</b><span>${p.warrantyYears} שנים, יבואן רשמי${p.warrantyNote ? ` · ${esc(p.warrantyNote)}` : ""}</span></div>
        ${e ? `<div><b>⚡ עלות חשמל</b><span>כ-${money(e.cost_per_year)} בשנה (${p.energyKwh} קוט"ש)</span> <button class="link" data-act="ask" data-q="יש דגם חסכוני יותר בחשמל?">יש חסכוני יותר?</button></div>` : ""}
        ${p.installFee ? `<div><b>🔧 התקנה</b><span>${money(p.installFee)} על ידי מתקין מוסמך</span></div>` : ""}
      </div>
      <div class="branches" id="branches" hidden><table><tbody>${branches.map(([br, n]) => `<tr><td>${esc(br)}</td><td class="${n ? "ok" : "no"}">${n ? `במלאי (${n})` : "אזל"}</td></tr>`).join("")}</tbody></table></div>
      <div class="ask-box">
        ${orb()}
        <div><b>יש שאלה על המוצר?</b><span>נוי יודעת הכול עליו: מידות, התאמה, חשמל, אספקה.</span></div>
        <div class="ask-chips">${["נכנס לנישה שלי?", "מה ההבדל מהדגם הזול יותר?", "מתי יגיע אליי?"].map((q) => `<button class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      </div>
      <div class="pacts2"><label class="cmp"><input type="checkbox" data-act="cmp" data-id="${p.id}" ${state.compare.includes(p.id) ? "checked" : ""}> הוספה להשוואה</label><button class="link" data-act="wish" data-id="${p.id}">${state.wish.includes(p.id) ? "♥ במועדפים" : "♡ שמירה למועדפים"}</button><button class="link" data-act="share">שיתוף</button></div>
    </div>
  </div>
  ${bp ? `<section class="bundle"><h2>קונים יחד ומשלמים פחות</h2><div class="bundle-row">
    <a href="#p-${p.slug}"><img src="${productArt(p)}" alt=""><span>${esc(short(p))}</span></a><span class="plus">+</span>
    <a href="#p-${bp.slug}"><img src="${productArt(bp)}" alt=""><span>${esc(short(bp))}</span></a>
    <div class="bundle-sum"><s>${money(p.price + bp.price)}</s><b>${money(p.price + bp.price - b.discount)}</b>${b.discount ? `<span class="badge sale">חוסכים ${money(b.discount)}</span>` : ""}<button class="btn primary" data-act="bundle" data-a="${p.id}" data-b="${bp.id}">הוספת שניהם לסל</button></div></div></section>` : ""}
  <section class="tabs" id="tabs">
    <div role="tablist">${[["specs", "מפרט טכני"], ["warranty", "אחריות"], ["shipping", "משלוח והתקנה"], ["reviews", `ביקורות (${p.reviews})`], ["qa", "שאלות ותשובות"]].map(([k, l], i) => `<button role="tab" aria-selected="${i === 0}" data-act="tab" data-tab="${k}">${l}</button>`).join("")}</div>
    <div class="tabpanel" data-tab="specs"><table class="spec"><tbody>${Object.entries(p.specs).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}${p.dims ? `<tr><th>מידות (ר×ג×ע)</th><td>${p.dims.w}×${p.dims.h}×${p.dims.d} ס"מ</td></tr>` : ""}<tr><th>יבואן</th><td>${esc(p.importer)}</td></tr><tr><th>ארץ ייצור</th><td>${esc(p.origin)}</td></tr></tbody></table></div>
    <div class="tabpanel" data-tab="warranty" hidden><p>${p.warrantyYears} שנות אחריות יבואן רשמי מ${esc(p.importer)}${p.warrantyNote ? `, ${esc(p.warrantyNote)}` : ""}.</p><p>${esc(INFO_PAGES[0].text.split(". ").slice(-3).join(". "))}</p></div>
    <div class="tabpanel" data-tab="shipping" hidden><p>${esc(INFO_PAGES[1].text)}</p></div>
    <div class="tabpanel" data-tab="reviews" hidden><div class="rev-sum">${stars(p.rating)} <b>${p.rating}</b> מתוך 5 · ${p.reviews} ביקורות <small class="muted">(ביקורות לדוגמה בחנות דמו)</small></div>${p.reviewSamples.map((r) => `<div class="rev">${stars(r.stars)} <b>${esc(r.name)}</b> <small class="muted">לפני ${r.daysAgo} ימים · רכישה מאומתת</small><p>${esc(r.text)}</p></div>`).join("")}</div>
    <div class="tabpanel" data-tab="qa" hidden><p class="muted">יש שאלה? נוי עונה מיד, על סמך נתוני המוצר.</p><div class="ask-chips">${["כמה הוא שוקל?", "יש לו מצב שבת?", "כמה עולה התקנה?", "יש מבצע חבילה?"].map((q) => `<button class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>
  </section>
  <section><div class="sec-head"><h2>אולי יעניין אותך גם</h2></div>${rail(related)}</section>
  <div class="sticky-buy"><div><b>${money(p.price)}</b><small>${esc(short(p))}</small></div><button class="btn primary" data-act="add-pdp" data-id="${p.id}" ${p.online === 0 ? "disabled" : ""}>הוספה לסל</button></div>`;
}

function viewCompare() {
  const ps = state.compare.map(T.byId).filter(Boolean);
  if (ps.length < 2) return `<div class="empty big"><h1>השוואת מוצרים</h1><p>סמנו "השוואה" על 2–4 מוצרים, או בקשו מנוי להשוות.</p><a class="btn primary" href="#">לחנות</a></div>`;
  const c = T.compare(ps.map((p) => p.id).slice(0, 4));
  return `<nav class="crumbs"><a href="#">ראשי</a> / <span>השוואה</span></nav><h1>השוואת מוצרים</h1>
  <div class="tscroll"><table class="cmp-table"><thead><tr><th></th>${ps.map((p) => `<th><a href="#p-${p.slug}"><img src="${productArt(p)}" alt=""><span>${esc(short(p))}</span></a><button class="link" data-act="cmp-remove" data-id="${p.id}">הסרה</button></th>`).join("")}</tr></thead>
  <tbody><tr><th>מחיר</th>${ps.map((p) => `<td><b>${money(p.price)}</b></td>`).join("")}</tr><tr><th>דירוג</th>${ps.map((p) => `<td>${stars(p.rating)} ${p.rating}</td>`).join("")}</tr><tr><th>אחריות</th>${c.products.map((x) => `<td>${esc(x.warranty)}</td>`).join("")}</tr><tr><th>חשמל בשנה</th>${c.products.map((x) => `<td>${x.energy_cost_year ? money(x.energy_cost_year) : "—"}</td>`).join("")}</tr>
  ${Object.entries(c.specs).map(([k, vals]) => `<tr class="${new Set(vals).size > 1 ? "diff" : ""}"><th>${esc(k)}</th>${vals.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}
  <tr><th></th>${ps.map((p) => `<td><button class="btn primary sm" data-act="add" data-id="${p.id}">הוספה לסל</button></td>`).join("")}</tr></tbody></table></div>
  <p class="muted">שורות מודגשות = יש הבדל בין המוצרים. <button class="link" data-act="ask" data-q="מה עדיף לי מבין המוצרים בהשוואה?">לשאול את נוי מה עדיף</button></p>`;
}

function viewCheckout() {
  const c = cartSummary();
  if (!c.count) return `<div class="empty big"><h1>הסל ריק</h1><a class="btn primary" href="#">לחנות</a></div>`;
  const slots = [1, 2, 3, 4].map((i) => T.addBusinessDays(i + 1)).map((d) => d.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" }));
  const ship = c.total >= STORE.freeShippingFrom ? 0 : STORE.shippingFee;
  return `<h1>השלמת הזמנה</h1><div class="checkout"><form id="co" novalidate>
    <fieldset><legend>פרטי משלוח</legend>
      <label>שם מלא<input id="co-name" required autocomplete="name" value="ישראל ישראלי"></label>
      <label>טלפון<input id="co-phone" required inputmode="tel" autocomplete="tel" value="050-0000000"></label>
      <label>עיר<input id="co-city" required autocomplete="address-level2" value="תל אביב"></label>
      <label>כתובת<input id="co-addr" required autocomplete="street-address" value="הרצל 1, קומה 3"></label>
      <label class="inline"><input type="checkbox" id="co-elev" checked> יש מעלית</label>
    </fieldset>
    <fieldset><legend>מועד אספקה</legend><div class="slots">${slots.map((s, i) => `<label class="slot"><input type="radio" name="slot" ${i === 0 ? "checked" : ""}><span>${s}<small>${i % 2 ? "14:00–18:00" : "08:00–12:00"}</small></span></label>`).join("")}</div></fieldset>
    <fieldset><legend>תשלום</legend><label>מספר תשלומים<select id="co-pay">${[1, 3, 6, 12, 24, 36].map((n) => `<option value="${n}">${n === 1 ? "תשלום אחד" : `${n} תשלומים של ${money(Math.ceil((c.total + ship) / n))}${n > 12 ? " (קרדיט)" : ""}`}</option>`).join("")}</select></label><p class="muted">זו חנות דמו: לא נגבה תשלום ולא נשלחת הזמנה.</p></fieldset>
    <label class="inline"><input type="checkbox" id="co-old"> לפנות את המכשיר הישן (חינם)</label>
    <button class="btn primary lg" type="submit">אישור הזמנה · ${money(c.total + ship)}</button>
  </form>
  <aside class="co-sum"><h3>סיכום</h3>${c.items.map((i) => `<div class="co-line"><span>${esc(i.name.split(" – ")[0])} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></div>`).join("")}<div class="co-line"><span>משלוח</span><b>${ship ? money(ship) : "חינם"}</b></div><div class="co-line total"><span>סה"כ</span><b>${money(c.total + ship)}</b></div></aside></div>`;
}

function viewInfo() {
  const pg = INFO_PAGES.find((x) => x.key === state.param) || INFO_PAGES[0];
  return `<nav class="crumbs"><a href="#">ראשי</a> / <span>${esc(pg.title)}</span></nav><article class="info"><h1>${esc(pg.title)}</h1>${pg.text.split(/(?<=\.)\s+/).map((s) => `<p>${esc(s)}</p>`).join("")}<div class="assist-strip"><span>עדיין לא ברור?</span><button class="chip" data-act="ask" data-q="${esc("שאלה על " + pg.title)}">לשאול את נוי</button></div></article>`;
}

function viewDone() {
  return `<div class="empty big done"><div class="check">✓</div><h1>ההזמנה התקבלה!</h1><p>מספר הזמנה: <b>${esc(state.param || "10236")}</b>. שלחנו אישור ב-SMS (בדמו לא נשלח דבר).</p><p>אפשר לשאול את נוי בכל רגע "איפה ההזמנה שלי".</p><a class="btn primary" href="#">חזרה לחנות</a></div>`;
}

function viewWish() {
  const ps = state.wish.map(T.byId).filter(Boolean);
  return `<h1>המועדפים שלי</h1>${ps.length ? grid(ps) : `<div class="empty"><p>עוד לא שמרתם מוצרים. לחצו על ♥ בכרטיס מוצר.</p></div>`}`;
}
function viewDeals() {
  return listing("מבצעים", PRODUCTS.filter((p) => p.oldPrice));
}

// ---------------- merchant insights ----------------
function viewInsights() {
  const ev = state.events;
  const sample = INSIGHTS_SAMPLE;
  const chats = ev.filter((e) => e.type === "chat_q");
  const notFound = ev.filter((e) => e.type === "not_found").map((e) => e.q);
  const addsChat = ev.filter((e) => e.type === "add_to_cart" && e.source === "chat");
  const recs = ev.filter((e) => e.type === "recommend").flatMap((e) => e.ids || []);
  const recCount = {};
  recs.forEach((id) => (recCount[id] = (recCount[id] || 0) + 1));
  const kpi = (label, val, sub) => `<div class="kpi"><span>${label}</span><b>${val}</b><small>${sub}</small></div>`;
  const live = `<div class="kpis">${kpi("שאלות בצ'אט (הסשן שלך)", chats.length, "מתעדכן בזמן אמת")}${kpi("הוספות לסל מהצ'אט", addsChat.length, money(addsChat.reduce((s, e) => s + (e.price || 0), 0)))}${kpi("חיפושים בלי תוצאה", notFound.length, "ביקוש שלא נענה")}${kpi("מוצרים שהומלצו", Object.keys(recCount).length, "מוצרים שונים")}</div>`;
  const bar = (rows, max) => rows.map(([l, v]) => `<div class="bar"><span>${esc(l)}</span><i style="--w:${(v / max) * 100}%"></i><b>${v}</b></div>`).join("");
  return `<h1>תובנות לבעל החנות</h1><p class="muted">דשבורד שהרשת מקבלת: על מה לקוחות שואלים, מה הם מחפשים ולא מוצאים, וכמה מכירות הצ'אט מייצר.</p>
  <h2>הסשן שלך עכשיו</h2>${live}
  ${notFound.length ? `<div class="panel"><h3>חיפשו ולא מצאו (מהסשן שלך)</h3><ul>${[...new Set(notFound)].slice(-8).map((q) => `<li>${esc(q)}</li>`).join("")}</ul></div>` : ""}
  <h2>דוגמה: 30 יום ברשת בינונית <small class="muted">(נתוני דוגמה להמחשה)</small></h2>
  <div class="kpis">${kpi("שיחות", sample.convs.toLocaleString("he-IL"), "+18% מהחודש הקודם")}${kpi("המרה משיחה", sample.conv + "%", "מול 1.9% באתר")}${kpi("הכנסות בהשפעת הצ'אט", money(sample.revenue), "שיוך 7 ימים")}${kpi("נענו בלי נציג", sample.selfServe + "%", "חיסכון במוקד")}</div>
  <div class="ins-grid"><div class="panel"><h3>על מה שואלים</h3>${bar(sample.intents, sample.intents[0][1])}</div>
  <div class="panel"><h3>ביקוש שלא נענה (הזדמנויות מלאי)</h3>${bar(sample.gaps, sample.gaps[0][1])}<p class="muted">לקוחות ביקשו מוצרים שאין בקטלוג. זה המידע שהרשת לא מקבלת מאף כלי אחר.</p></div>
  <div class="panel"><h3>שאלות שחוזרות על עצמן</h3><ul>${sample.faqs.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></div></div>`;
}
const INSIGHTS_SAMPLE = {
  convs: 18430, conv: 6.4, revenue: 1284000, selfServe: 81,
  intents: [["התאמת גודל (מזגן/מכונה/מסך)", 4120], ["השוואה בין דגמים", 3310], ["זמני אספקה והתקנה", 2870], ["אחריות", 1940], ["תשלומים ומבצעים", 1610], ["מעקב הזמנה", 1180]],
  gaps: [["מקרר רוחב 70 ס\"מ עם מצב שבת", 312], ["מייבש משאבת חום עד 2,000 ₪", 268], ["מזגן 1 כ\"ס עם WiFi עד 2,000 ₪", 221], ["טלוויזיה 100 אינץ'", 140], ["מדיח 45 ס\"מ אינטגרלי", 97]],
  faqs: ["האם המכונה נכנסת לנישה של 60 ס\"מ?", "כמה עולה התקנת מזגן בקומה 3 בלי מעלית?", "יש מצב שבת?", "אפשר לאסוף היום מהסניף?", "מה ההבדל בין משאבת חום לקונדנסור?"],
};

// ---------------- render ----------------
function render() {
  const main = $("#main");
  const v = state.view;
  leaveExtra?.();
  leaveExtra = null;
  document.body.classList.toggle("app-mode", !!EXTRA[v]);
  document.querySelectorAll(".mode-sw a").forEach((a) => a.classList.toggle("on", a.dataset.mode === (EXTRA[v] ? (v === "inbox" ? "inbox" : "console") : "store")));
  if (EXTRA[v]) { EXTRA[v].render(main, state.param); leaveExtra = EXTRA[v].leave || null; renderBadges(); return; }
  main.innerHTML = v === "c" ? viewCategory() : v === "p" ? viewProduct() : v === "compare" ? viewCompare() : v === "checkout" ? viewCheckout() : v === "search" ? viewSearch() : v === "info" ? viewInfo() : v === "insights" ? viewInsights() : v === "done" ? viewDone() : v === "wish" ? viewWish() : v === "deals" ? viewDeals() : viewHome();
  const sort = $("#sort");
  if (sort) sort.value = state.sort;
  document.querySelectorAll(".catnav a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#c-" + state.param && v === "c"));
  renderBadges();
  renderCompareTray();
}
function renderBadges() {
  const c = cartSummary();
  $("#cart-count").textContent = c.count;
  $("#cart-count").hidden = !c.count;
  $("#cmp-count").textContent = state.compare.length;
  $("#cmp-count").hidden = !state.compare.length;
}
function renderCompareTray() {
  const tray = $("#cmp-tray");
  const ps = state.compare.map(T.byId).filter(Boolean);
  tray.hidden = !ps.length || state.view === "compare";
  tray.innerHTML = `<div class="tray-items">${ps.map((p) => `<span><img src="${productArt(p)}" alt="">${esc(short(p))}<button data-act="cmp-remove" data-id="${p.id}" aria-label="הסרה">×</button></span>`).join("")}</div><a class="btn primary sm" href="#compare">השוואה (${ps.length})</a>`;
}

// ---------------- cart drawer ----------------
function openCart() { renderCart(); $("#cart").hidden = false; $("#scrim").hidden = false; $("#cart .x").focus(); track("cart_open"); }
function closeCart() { const c = $("#cart"); if (c) c.hidden = true; const s = $("#scrim"); if (s) s.hidden = true; }
function renderCart() {
  const c = cartSummary();
  const pct = Math.min(100, (c.total / STORE.freeShippingFrom) * 100);
  $("#cart-body").innerHTML = c.count ? `
    <div class="ship-bar"><span>${c.left_for_free_shipping > 0 ? `עוד ${money(c.left_for_free_shipping)} למשלוח חינם` : "🎉 יש לכם משלוח חינם"}</span><i style="--w:${pct}%"></i></div>
    ${state.cart.map((l, i) => { const p = T.byId(l.id); return `<div class="cline"><img src="${productArt(p, "front", l.color)}" alt=""><div><a href="#p-${p.slug}">${esc(short(p))}</a><small>${COLOR_NAMES[l.color]}${p.installFee ? ` · <label><input type="checkbox" data-act="install" data-i="${i}" ${l.install ? "checked" : ""}> התקנה ${money(p.installFee)}</label>` : ""}</small>
      <div class="qty sm"><button data-act="cq" data-i="${i}" data-d="-1" aria-label="פחות">−</button><span>${l.qty}</span><button data-act="cq" data-i="${i}" data-d="1" aria-label="יותר">+</button></div></div><b>${money(p.price * l.qty)}</b><button class="x sm" data-act="cdel" data-i="${i}" aria-label="הסרה">×</button></div>`; }).join("")}
    <div class="ctotal"><span>סה"כ</span><b>${money(c.total)}</b></div><small class="muted">או 12 תשלומים של ${money(Math.ceil(c.total / 12))} ללא ריבית</small>
    <a class="btn primary lg" href="#checkout">לתשלום</a>` : `<div class="empty"><p>הסל ריק.</p><button class="btn ghost" data-act="ask" data-q="עזרו לי לבחור">לא יודעים מה לקנות? נוי תעזור</button></div>`;
}

// ---------------- events ----------------
function onClick(e) {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  const id = t.dataset.id;
  if (act === "add") { addToCart(id); }
  else if (act === "add-pdp") { addToCart(id, { qty: Math.max(1, Number($("#qty")?.value) || 1) }); }
  else if (act === "buy-now") { addToCart(id, { silent: true }); go("checkout"); }
  else if (act === "bundle") { addToCart(t.dataset.a, { silent: true }); addToCart(t.dataset.b); }
  else if (act === "wish") { state.wish = state.wish.includes(id) ? state.wish.filter((x) => x !== id) : [...state.wish, id]; store("wish", state.wish); toast(state.wish.includes(id) ? "נשמר במועדפים ♥" : "הוסר מהמועדפים"); render(); }
  else if (act === "cmp-remove") { state.compare = state.compare.filter((x) => x !== id); store("compare", state.compare); render(); }
  else if (act === "view") { const p = T.byId(state.param); $("#gmain").src = productArt(p, t.dataset.v, state.color[p.id]); document.querySelectorAll(".gthumb").forEach((b) => b.classList.toggle("on", b === t)); }
  else if (act === "color") { state.color[state.param] = t.dataset.c; render(); }
  else if (act === "qty") { const q = $("#qty"); q.value = Math.max(1, (Number(q.value) || 1) + Number(t.dataset.d)); }
  else if (act === "tab") { e.preventDefault(); const k = t.dataset.tab; document.querySelectorAll("[role=tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === k)); document.querySelectorAll(".tabpanel").forEach((p) => (p.hidden = p.dataset.tab !== k)); if (t.closest(".prating")) $("#tabs").scrollIntoView({ behavior: "smooth" }); }
  else if (act === "branches") { const b = $("#branches"); b.hidden = !b.hidden; }
  else if (act === "alert") { toast("נעדכן אותך כשיחזור למלאי 🔔 (דמו)"); track("stock_alert", { id }); }
  else if (act === "share") { const url = location.href; navigator.clipboard?.writeText(url).then(() => toast("הקישור הועתק"), () => toast("העתיקו מהשורה: " + url)); }
  else if (act === "ask") { window.Assistant?.ask(t.dataset.q); }
  else if (act === "brand") { state.filters = { brand: [t.dataset.brand] }; state.search = t.dataset.brand; go("search"); }
  else if (act === "clear-filters") { state.filters = {}; render(); }
  else if (act === "toggle-filters") { $(".filters")?.classList.toggle("open"); }
  else if (act === "cq") { const l = state.cart[t.dataset.i]; l.qty = Math.max(0, l.qty + Number(t.dataset.d)); if (!l.qty) state.cart.splice(t.dataset.i, 1); saveCart(); }
  else if (act === "cdel") { state.cart.splice(t.dataset.i, 1); saveCart(); }
  else if (act === "open-cart") openCart();
  else if (act === "close-cart") closeCart();
}
function onChange(e) {
  const t = e.target;
  if (t.dataset.act === "cmp") {
    const id = t.dataset.id;
    if (t.checked && state.compare.length >= 4) { t.checked = false; toast("אפשר להשוות עד 4 מוצרים"); return; }
    state.compare = t.checked ? [...new Set([...state.compare, id])] : state.compare.filter((x) => x !== id);
    store("compare", state.compare);
    renderBadges(); renderCompareTray();
    if (t.checked) toast(`נוסף להשוואה (${state.compare.length})`, state.compare.length >= 2 ? { action: "להשוואה", onAction: () => go("compare") } : {});
  } else if (t.dataset.filter) {
    const f = state.filters;
    if (t.dataset.filter === "brand") f.brand = [...document.querySelectorAll("[data-filter=brand]:checked")].map((x) => x.value);
    else f[t.dataset.filter] = t.checked;
    render();
  } else if (t.id === "fmin" || t.id === "fmax") {
    state.filters.min = $("#fmin").value ? Number($("#fmin").value) : undefined;
    state.filters.max = $("#fmax").value ? Number($("#fmax").value) : undefined;
    render();
  } else if (t.id === "sort") { state.sort = t.value; render(); }
  else if (t.dataset.act === "install") { state.cart[t.dataset.i].install = t.checked; saveCart(); }
}

// search box + autocomplete
function setupSearch() {
  const input = $("#q"), list = $("#ac");
  let sel = -1;
  const close = () => { list.hidden = true; sel = -1; input.setAttribute("aria-expanded", "false"); };
  input.addEventListener("input", () => {
    const v = input.value.trim();
    if (v.length < 2) return close();
    const r = T.search({ query: v, limit: 5 });
    const cats = CATEGORIES.filter((c) => c.name.includes(v)).slice(0, 2);
    list.innerHTML = `${cats.map((c) => `<li role="option"><a href="#c-${c.key}">📂 ${esc(c.name)}</a></li>`).join("")}${r.products.map((p) => `<li role="option"><a href="#p-${p.slug}"><img src="${productArt(p)}" alt=""><span>${esc(short(p))}</span><b>${money(p.price)}</b></a></li>`).join("")}<li role="option" class="ask-ai"><button type="button" data-act="ask" data-q="${esc(v)}">✨ לשאול את נוי: "${esc(v)}"</button></li>`;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  });
  input.addEventListener("keydown", (e) => {
    const items = [...list.querySelectorAll("a,button")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, Math.min(items.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); items.forEach((a, i) => a.classList.toggle("sel", i === sel)); }
    else if (e.key === "Escape") close();
    else if (e.key === "Enter" && sel >= 0 && items[sel]) { e.preventDefault(); items[sel].click(); close(); }
  });
  $("#search").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    state.search = v; state.filters = {}; close();
    track("site_search", { q: v });
    go("search"); if (state.view === "search") render();
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".searchwrap")) close(); else if (e.target.closest("#ac a, #ac button")) close(); });
}

function setupCheckout() {
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "co") return;
    e.preventDefault();
    const bad = [...e.target.querySelectorAll("input[required]")].find((i) => !i.value.trim());
    if (bad) { bad.focus(); toast("נא למלא " + bad.closest("label").firstChild.textContent.trim()); return; }
    const c = cartSummary();
    track("order", { total: c.total, items: c.count });
    state.cart = []; saveCart();
    go("done-" + (10236 + Math.floor(Math.random() * 500)));
  });
}

export const orb = (cls = "") => `<span class="orb ${cls}" aria-hidden="true"><i class="o1"></i><i class="o2"></i><i class="o3"></i><span class="eyes"><b></b><b></b></span></span>`;

export function avatarSrc() {
  return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0e7c78"/><stop offset="1" stop-color="#0b4f6c"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#a)"/><circle cx="32" cy="27" r="11" fill="#ffe2c6"/><path d="M19 28c0-10 6-15 13-15s13 5 13 15c-3-5-8-7-13-7s-10 2-13 7z" fill="#3a2418"/><path d="M14 56c3-10 10-14 18-14s15 4 18 14" fill="#f4b740"/><circle cx="28" cy="28" r="1.6" fill="#3a2418"/><circle cx="36" cy="28" r="1.6" fill="#3a2418"/><path d="M28.5 32.5q3.5 2.6 7 0" stroke="#c0563b" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`);
}

export function boot() {
  $("#catnav").innerHTML = CATEGORIES.map((c) => `<a href="#c-${c.key}">${esc(c.name)}</a>`).join("") + `<a href="#deals" class="hot">מבצעים</a>`;
  $("#footer-info").innerHTML = INFO_PAGES.map((p) => `<a href="#info-${p.key}">${esc(p.title)}</a>`).join("");
  document.addEventListener("click", onClick);
  document.addEventListener("change", onChange);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#cart").hidden) closeCart(); });
  window.addEventListener("hashchange", route);
  // The customer sees only the store and the assistant. The staff screens (#console, #inbox) are not linked from here.
  const sw = document.createElement("nav");
  sw.hidden = !/^#(console|inbox|biz|guide)/.test(location.hash);
  window.addEventListener("hashchange", () => { if (/^#(console|inbox|biz|guide)/.test(location.hash)) sw.hidden = false; });
  sw.className = "mode-sw";
  sw.setAttribute("aria-label", "מעבר בין מסכי הדמו");
  sw.innerHTML = `<a href="#" data-mode="store">🛍️ חנות</a><a href="#inbox" data-mode="inbox">🎧 נציג<span class="cnt" id="mode-inbox-badge" hidden>0</span></a><a href="#console" data-mode="console">📊 ניהול</a>`;
  document.body.appendChild(sw);
  setupSearch();
  setupCheckout();
  window.Store = { go, addToCart, cartSummary, openCart, context, track, toast, compareAdd: (id) => { if (!state.compare.includes(id)) { state.compare.push(id); store("compare", state.compare); renderBadges(); renderCompareTray(); } }, state };
  route();
}
