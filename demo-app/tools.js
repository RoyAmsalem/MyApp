// Store "tools": pure functions over the catalog, used both by the Claude
// tool calls and by the offline rule-based brain. Every number shown to a
// shopper comes from here, never from the model's memory.
import { PRODUCTS, CATEGORIES, STORE, INFO_PAGES, DEMO_ORDERS, BRANDS } from "./catalog.js";
import { searchProducts, searchInfo, normalize, tokenize } from "../src/search.js";

export const byId = (id) => PRODUCTS.find((p) => p.id === id || p.slug === id || p.sku === String(id).toUpperCase());
export const allProducts = () => PRODUCTS;
export const catName = (key) => CATEGORIES.find((c) => c.key === key)?.name || key;

// The shared search engine matches on name/brand/category/description/specs.
const SEARCHABLE = {
  products: PRODUCTS.map((p) => ({ ...p, category: `${p.categoryName} ${p.category}`, description: `${p.description} ${(p.highlights || []).join(" ")}` })),
  infoPages: INFO_PAGES.map((pg) => ({ url: `#info-${pg.key}`, title: pg.title, text: pg.text })),
};
const realOf = (sp) => byId(sp.id);

const CAT_ALIASES = [
  ["washers", /מכונ(ת|ות)\s*כביסה|מכונת\s*כביסה|כובסת|washer|washing|стиральн|غسال/i],
  ["dryers", /מייבש|dryer|сушил|مجفف|نشاف/i],
  ["fridges", /מקרר|fridge|refrigerator|холодильник|ثلاج/i],
  ["freezers", /מקפיא|freezer/],
  ["dishwashers", /מדיח|dishwasher|посудомо|جلاية/i],
  ["ovens", /תנור|oven/],
  ["cooktops", /כיריים|אינדוקציה|cooktop|hob/],
  ["microwaves", /מיקרו|microwave/],
  ["ac", /מזגן|מיזוג|מזגנים|\bac\b|air ?condition|кондиционер|مكيف|مكيّف/i],
  ["tv", /טלוויזי|טלויזי|מסך|\btv\b|television|телевизор|тв\b|تلفزيون|شاشة/i],
  ["audio", /סאונדבר|מקרן קול|רמקול|soundbar|speaker/],
  ["vacuums", /שואב|רובוט|vacuum|пылесос|مكنسة/i],
  ["coffee", /קפה|espresso|coffee|קפסול|кофе|قهوة/i],
  ["small", /בלנדר|מעבד מזון|blender/],
];
export function detectCategory(text) {
  const t = (text || "").toLowerCase();
  for (const [key, re] of CAT_ALIASES) if (re.test(t)) return key;
  return null;
}

export function summarize(p) {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.categoryName,
    price: p.price,
    old_price: p.oldPrice || undefined,
    rating: p.rating,
    reviews: p.reviews,
    in_stock_online: p.online > 0,
    warranty_years: p.warrantyYears,
    key_specs: Object.fromEntries(Object.entries(p.specs || {}).slice(0, 6)),
    highlights: p.highlights,
  };
}

export function search({ query = "", category, min_price, max_price, sort = "relevance", in_stock_only = false, limit = 6 } = {}) {
  let q = String(query || "");
  // Budget words inside the query ("עד 2500", "מתחת ל-3000", "מעל 2000")
  const mx = q.match(/(?:עד|מתחת ל-?|פחות מ-?|under|below)\s*₪?\s*([\d,]{3,})/i);
  const mn = q.match(/(?:מעל|לפחות|יותר מ-?|over|above)\s*₪?\s*([\d,]{3,})/i);
  if (mx && max_price == null) max_price = Number(mx[1].replace(/,/g, ""));
  if (mn && min_price == null) min_price = Number(mn[1].replace(/,/g, ""));
  q = q.replace(/(?:עד|מתחת ל-?|פחות מ-?|מעל|לפחות|יותר מ-?|under|below|over|above)\s*₪?\s*[\d,]{3,}\s*(?:₪|ש"ח|שקל(?:ים)?)?/gi, " ");
  const cat = category || detectCategory(q);
  let pool = SEARCHABLE;
  if (cat) pool = { ...SEARCHABLE, products: SEARCHABLE.products.filter((p) => byId(p.id).category === cat) };
  // With a category filter, words that only name the category are already applied.
  let { total, items } = searchProducts(pool, { query: cat ? stripCategoryWords(q) : q, min_price, max_price, sort, limit: 40 });
  if (!items.length && cat) ({ total, items } = searchProducts(pool, { query: "", min_price, max_price, sort: sort === "relevance" ? "price_asc" : sort, limit: 40 }));
  let real = items.map(realOf).filter(Boolean);
  if (in_stock_only) real = real.filter((p) => p.online > 0);
  return { total: real.length, category: cat ? catName(cat) : null, products: real.slice(0, Math.min(limit, 12)) };
}
function stripCategoryWords(q) {
  let s = q;
  for (const [, re] of CAT_ALIASES) s = s.replace(new RegExp(re.source, "gi"), " ");
  return s;
}

// ---------- advisors ----------
export function sizeAdvisor({ type, room_m2, household, distance_m, ceiling_high }) {
  const t = type || "";
  if (/ac|מזגן/.test(t)) {
    const m2 = Number(room_m2);
    if (!m2) return { need: "room_m2", question: "מה גודל החדר במ\"ר?" };
    const factor = ceiling_high ? 1.2 : 1;
    const need = m2 * factor;
    const hp = need <= 14 ? 1 : need <= 18 ? 1.25 : need <= 22 ? 1.5 : need <= 30 ? 2 : need <= 38 ? 2.5 : 3.5;
    const btu = Math.round((m2 * 600 * factor) / 500) * 500;
    const fits = PRODUCTS.filter((p) => p.category === "ac" && p.roomM2 >= need).sort((a, b) => a.price - b.price).slice(0, 3);
    return { recommendation: `${hp} כ"ס`, approx_btu: btu, rule: "בערך 600 BTU למ\"ר בבית ישראלי ממוצע; קומה עליונה, חלונות גדולים לדרום או מטבח פתוח – להוסיף 20%", matching_ids: fits.map((p) => p.id) };
  }
  if (/wash|כביסה/.test(t)) {
    const n = Number(household);
    if (!n) return { need: "household", question: "כמה נפשות בבית?" };
    const kg = n <= 2 ? "6–7" : n <= 4 ? "8–9" : "10 ומעלה";
    const fits = PRODUCTS.filter((p) => p.category === "washers" && p.household && n >= p.household[0] && n <= p.household[1]).sort((a, b) => a.price - b.price).slice(0, 3);
    return { recommendation: `${kg} ק"ג`, rule: "בערך 1.5–2 ק\"ג לנפש; עם ילדים קטנים או ספורט – גודל אחד מעל", matching_ids: fits.map((p) => p.id) };
  }
  if (/tv|טלוויזיה|מסך/.test(t)) {
    const d = Number(distance_m);
    if (!d) return { need: "distance_m", question: "מה המרחק מהספה למסך במטרים?" };
    const inch = Math.round((d * 100 * 0.6) / 2.54 / 5) * 5; // ~40° viewing angle for 4K
    const fits = PRODUCTS.filter((p) => p.category === "tv" && Math.abs(p.inch - inch) <= 10).sort((a, b) => Math.abs(a.inch - inch) - Math.abs(b.inch - inch) || a.price - b.price).slice(0, 3);
    return { recommendation: `כ-${inch} אינץ'`, rule: "ב-4K: גודל המסך באינץ' ≈ מרחק הצפייה בס\"מ × 0.6 ÷ 2.54", matching_ids: fits.map((p) => p.id) };
  }
  if (/fridge|מקרר/.test(t)) {
    const n = Number(household);
    if (!n) return { need: "household", question: "כמה נפשות בבית?" };
    const l = n <= 2 ? "300–350" : n <= 4 ? "400–500" : "500 ומעלה";
    const fits = PRODUCTS.filter((p) => p.category === "fridges" && p.household && n >= p.household[0] && n <= p.household[1]).sort((a, b) => a.price - b.price).slice(0, 3);
    return { recommendation: `${l} ליטר`, rule: "בערך 100 ליטר לנפש + 100", matching_ids: fits.map((p) => p.id) };
  }
  if (/dish|מדיח/.test(t)) {
    const n = Number(household);
    if (!n) return { need: "household", question: "כמה נפשות בבית?" };
    const fits = PRODUCTS.filter((p) => p.category === "dishwashers" && p.household && n >= p.household[0] && n <= p.household[1]).sort((a, b) => a.price - b.price).slice(0, 3);
    return { recommendation: n <= 3 ? "10–12 מערכות (אפשר רוחב 45)" : "14–15 מערכות", matching_ids: fits.map((p) => p.id) };
  }
  return { error: "type must be one of: ac, washer, tv, fridge, dishwasher" };
}

export function energyCost(id, years = 1) {
  const p = byId(id);
  if (!p) return { error: "unknown product" };
  if (!p.energyKwh) return { note: "אין נתון צריכה שנתית למוצר הזה" };
  const yearly = Math.round(p.energyKwh * STORE.kwhPrice);
  return { product: p.name, kwh_per_year: p.energyKwh, price_per_kwh: STORE.kwhPrice, cost_per_year: yearly, cost_10_years: yearly * 10, note: "הערכה לפי שימוש ממוצע ותעריף משוער; בפועל תלוי בשימוש" };
}

export function checkFit(id, { width_cm, height_cm, depth_cm }) {
  const p = byId(id);
  if (!p?.dims) return { error: "אין מידות למוצר" };
  const gap = (p.category === "fridges" ? 2 : 1);
  const res = {};
  const checks = [["רוחב", p.dims.w, width_cm], ["גובה", p.dims.h, height_cm], ["עומק", p.dims.d, depth_cm]];
  let ok = true;
  for (const [label, need, have] of checks) {
    if (!have) continue;
    const fits = Number(have) >= need + gap;
    if (!fits) ok = false;
    res[label] = `${need} ס"מ במוצר מול ${have} ס"מ בנישה – ${fits ? "נכנס" : "לא נכנס"}`;
  }
  return { product: p.name, fits: ok, details: res, tip: p.category === "fridges" ? "למקרר כדאי להשאיר 2–5 ס\"מ אוורור מאחור ומעל" : "בדקו גם רוחב פתח הדלת והמעבר במדרגות" };
}

export function addBusinessDays(n, from = new Date()) {
  const d = new Date(from);
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 5 && d.getDay() !== 6) added++;
  }
  return d;
}
export function deliveryEstimate(id, city = "") {
  const p = byId(id);
  const far = /אילת|קרית שמונה|גולן|ערבה|מצפה|דימונה|ערד/.test(city);
  const days = !p || p.online > 0 ? (far ? 6 : 3) : 9;
  const d = addBusinessDays(days);
  const date = d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" });
  const pickup = p ? Object.entries(p.stock).filter(([, n]) => n > 0).map(([b]) => b) : [];
  return { estimated_delivery: date, pickup_today_at: pickup.slice(0, 3), shipping: (p?.price || 0) >= STORE.freeShippingFrom ? "חינם" : `${STORE.shippingFee} ₪`, install_fee: p?.installFee ? `${p.installFee} ₪` : "ללא עלות / לא נדרשת" };
}

export function branchStock(id) {
  const p = byId(id);
  if (!p) return { error: "unknown product" };
  return { product: p.name, online_units: p.online, branches: p.stock };
}

export function compare(ids) {
  const ps = ids.map(byId).filter(Boolean).slice(0, 3);
  const keys = [...new Set(ps.flatMap((p) => Object.keys(p.specs)))];
  return {
    products: ps.map((p) => ({ id: p.id, name: p.name, price: p.price, rating: p.rating, warranty: `${p.warrantyYears} שנים${p.warrantyNote ? ` (${p.warrantyNote})` : ""}`, energy_cost_year: p.energyKwh ? Math.round(p.energyKwh * STORE.kwhPrice) : null })),
    specs: Object.fromEntries(keys.map((k) => [k, ps.map((p) => p.specs[k] ?? "—")])),
  };
}

export function bundleFor(id) {
  const p = byId(id);
  if (!p?.bundleWith) return null;
  const mates = PRODUCTS.filter((x) => x.category === p.bundleWith && x.brand === p.brand);
  const mate = (mates.length ? mates : PRODUCTS.filter((x) => x.category === p.bundleWith)).sort((a, b) => a.price - b.price)[0];
  const deal = p.category === "washers" || p.category === "dryers" ? 300 : p.category === "ovens" || p.category === "cooktops" ? Math.round(Math.min(p.price, mate.price) * 0.1) : 0;
  return { with_id: mate.id, with_name: mate.name, discount: deal };
}

export function storeInfo(topic) {
  const hits = searchInfo(SEARCHABLE, topic, 2);
  const pages = hits.length ? hits : SEARCHABLE.infoPages.filter((pg) => pg.title.includes(topic));
  return pages.map((pg) => ({ title: pg.title, link: pg.url, text: pg.text }));
}

export function trackOrder(num) {
  const o = DEMO_ORDERS[String(num).replace(/\D/g, "")];
  return o ? { order: String(num), ...o } : { error: "לא נמצאה הזמנה במספר הזה. בדמו אפשר לנסות 10234 או 10235." };
}

export function installments(price, n = 12) {
  const per = Math.ceil(price / n);
  return { payments: n, per_payment: per, interest: n <= 12 ? "ללא ריבית" : "בקרדיט, בכפוף לתנאי חברת האשראי" };
}

export const CATALOG_FACTS = {
  store: STORE.name,
  categories: CATEGORIES.map((c) => ({ key: c.key, name: c.name, count: PRODUCTS.filter((p) => p.category === c.key).length })),
  brands: Object.keys(BRANDS),
  free_shipping_from: STORE.freeShippingFrom,
  max_installments: STORE.maxInstallments,
};

export { normalize, tokenize };
