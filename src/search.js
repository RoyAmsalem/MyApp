// Lightweight Hebrew-aware keyword search over a client's catalog.
// Hebrew attaches prefixes (ה, ו, ב, ל, מ, ש, כ) to words, so each query
// token also matches with those prefixes stripped.

const STOP = new Set([
  "של", "את", "עם", "על", "או", "גם", "אני", "יש", "אין", "מה", "כמה", "איזה", "איזו", "אילו",
  "לי", "זה", "זו", "הוא", "היא", "רוצה", "מחפש", "מחפשת", "צריך", "צריכה", "בבקשה", "עד", "מעל",
  "הכי", "זול", "בא", "תן", "תני", "תביא", "תמצא", "תמצאי", "בשביל", "משהו", "חפש", "תחפש", "תחפשי", "זולה", "הזול", "הזולה", "משתלם", "משתלמת", "ביותר", "טוב", "טובה", "מומלץ", "מומלצת",
  "the", "a", "an", "for", "with", "and", "or", "to", "of", "in", "שקל", "שקלים", "ש\"ח", "₪",
]);
const PREFIXES = ["וה", "שה", "בה", "לה", "מה", "כש", "ה", "ו", "ב", "ל", "מ", "ש", "כ"];

export function normalize(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[֑-ׇ]/g, "") // niqqud
    .replace(/["'״׳]/g, "")
    .replace(/[^\p{L}\p{N}\s.]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function variants(token) {
  const out = new Set([token]);
  if (/[א-ת]/.test(token)) {
    for (const p of PREFIXES) {
      if (token.startsWith(p) && token.length - p.length >= 3) out.add(token.slice(p.length));
    }
    // simple plural forms
    for (const v of [...out]) {
      if (v.endsWith("ים") && v.length > 4) out.add(v.slice(0, -2));
      if (v.endsWith("ות") && v.length > 4) out.add(v.slice(0, -2) + "ה");
    }
  }
  return [...out];
}

export function tokenize(q) {
  return normalize(q)
    .split(" ")
    // keep model numbers / sizes like "55" or "9", drop long numbers (prices)
    .filter((t) => t && !STOP.has(t) && !/^\d{4,}$/.test(t))
    // very short words ("בא", "לי") match inside unrelated words; keep numbers and Latin model codes
    .filter((t) => t.length >= 3 || /^\d+$/.test(t) || /^[a-z0-9]{2}$/.test(t));
}

function productText(p) {
  return {
    name: normalize(`${p.name} ${p.sku || ""}`),
    meta: normalize(`${p.brand || ""} ${p.category || ""}`),
    body: normalize(`${p.description || ""} ${Object.entries(p.specs || {}).map(([k, v]) => `${k} ${v}`).join(" ")}`),
  };
}

export function searchProducts(catalog, { query = "", min_price, max_price, sort = "relevance", limit = 8, include_unavailable = false } = {}) {
  const tokens = tokenize(query).map(variants);
  let results = [];
  for (const p of catalog?.products || []) {
    if (!include_unavailable && p.available === false) continue;
    if (min_price != null && (p.price == null || p.price < min_price)) continue;
    if (max_price != null && (p.price == null || p.price > max_price)) continue;
    const t = productText(p);
    let score = 0;
    let matched = 0;
    for (const vs of tokens) {
      let best = 0;
      for (const v of vs) {
        if (/^\d+$/.test(v)) {
          // numbers (sizes, capacities) must match as whole numbers: "55" shouldn't match "1550"
          const re = new RegExp(`(^|[^\\d.])${v}([^\\d]|$)`);
          if (re.test(t.name)) best = Math.max(best, 3);
          else if (re.test(t.body)) best = Math.max(best, 1);
          continue;
        }
        if (t.name.includes(v)) best = Math.max(best, 3);
        else if (t.meta.includes(v)) best = Math.max(best, 2);
        else if (t.body.includes(v)) best = Math.max(best, 1);
      }
      if (best) matched++;
      score += best;
    }
    if (tokens.length && !matched) continue;
    // Prefer products matching more of the query words.
    const coverage = tokens.length ? matched / tokens.length : 1;
    results.push({ p, score: score * (0.5 + coverage), coverage });
  }
  // When sorting by price, only consider the best-matching products, so "cheapest AC" doesn't return a TV.
  if (sort !== "relevance" && results.length) {
    const best = Math.max(...results.map((r) => r.coverage));
    results = results.filter((r) => r.coverage >= best);
  }
  if (sort === "price_asc") results.sort((a, b) => (a.p.price ?? Infinity) - (b.p.price ?? Infinity));
  else if (sort === "price_desc") results.sort((a, b) => (b.p.price ?? -Infinity) - (a.p.price ?? -Infinity));
  else results.sort((a, b) => b.score - a.score || (a.p.price ?? Infinity) - (b.p.price ?? Infinity));
  return { total: results.length, items: results.slice(0, Math.min(limit, 20)).map((r) => r.p) };
}

export function searchInfo(catalog, query, limit = 3) {
  const tokens = tokenize(query).map(variants);
  const scored = (catalog?.infoPages || []).map((pg) => {
    const title = normalize(pg.title);
    const text = normalize(pg.text);
    let score = 0;
    for (const vs of tokens) {
      for (const v of vs) {
        if (title.includes(v)) { score += 3; break; }
        if (text.includes(v)) { score += 1; break; }
      }
    }
    return { pg, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.pg);
}

// Compact view sent to the model / widget.
export function productSummary(p, { full = false } = {}) {
  const base = {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    price: p.price,
    currency: p.currency,
    availability: p.availability,
    url: p.url,
    image: p.image,
  };
  if (!full) {
    base.key_specs = Object.fromEntries(Object.entries(p.specs || {}).slice(0, 8));
    return base;
  }
  const hist = p.priceHistory || [];
  return {
    ...base,
    description: p.description,
    specs: p.specs,
    price_history: hist.length > 1 ? hist.slice(-5) : undefined,
  };
}
