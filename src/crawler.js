// Crawls a store site: finds product pages (via sitemap or links), extracts
// product data (JSON-LD / Open Graph / spec tables) and info pages
// (warranty, shipping, returns, FAQ), then merges with the previous crawl to
// track new products and price changes.
import * as cheerio from "cheerio";
import { loadCatalog, saveCatalog, getClient } from "./store.js";

export const CRAWLER_VERSION = 2; // bump when extraction improves: catalogs from older versions are re-crawled at start
// Identify honestly as a bot. Sites behind Cloudflare/WAF may block us: the business then allowlists "ShopBot" or gives a product feed.
const UA = "Mozilla/5.0 (compatible; ShopBot/1.0; +https://shopbot-dbbf.onrender.com)";
const INFO_RE =
  /אחריות|warranty|משלוח|shipping|delivery|החזר|ביטול|return|שאלות|faq|תקנון|terms|שירות|service|support|אודות|about|צור.?קשר|contact|תשלומים|payment|מעבדה|התקנה|install/i;
const SKIP_RE = /\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|css|js|ico|mp4)(\?|$)/i;

async function fetchText(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, "accept-language": "he,en;q=0.8" },
      signal: ctrl.signal,
      redirect: "follow",
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (!/html|xml|text|json/.test(type)) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function urlsFromSitemap(sitemapUrl, seen = new Set(), depth = 0) {
  if (depth > 3 || seen.has(sitemapUrl)) return [];
  seen.add(sitemapUrl);
  const xml = await fetchText(sitemapUrl);
  if (!xml || !xml.includes("<loc")) return [];
  const $ = cheerio.load(xml, { xmlMode: true });
  const locs = $("loc").map((_, el) => $(el).text().trim()).get();
  if ($("sitemapindex").length) {
    const nested = await Promise.all(
      locs.map((l) => urlsFromSitemap(l, seen, depth + 1))
    );
    return nested.flat();
  }
  return locs;
}

async function discoverUrls(baseUrl, maxPages) {
  const base = new URL(baseUrl);
  const candidates = [
    new URL("sitemap.xml", base).href,
    new URL("/sitemap.xml", base).href,
    new URL("/sitemap_index.xml", base).href,
  ];
  // robots.txt may point to the sitemap
  const robots = await fetchText(new URL("/robots.txt", base).href);
  if (robots) {
    for (const m of robots.matchAll(/^sitemap:\s*(\S+)/gim)) candidates.unshift(m[1]);
  }
  for (const sm of [...new Set(candidates)]) {
    // Some sites' sitemaps list a sister store's pages (e.g. shekem-electric -> payngo): keep only this site's pages.
    const host = (u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return ""; } };
    const urls = (await urlsFromSitemap(sm)).filter((u) => host(u) === host(baseUrl));
    if (urls.length) {
      // Always include info pages linked from the home page too.
      return [...new Set([baseUrl, ...urls])].slice(0, maxPages);
    }
  }
  return null; // no sitemap -> caller falls back to link crawling
}

function absolutize(href, pageUrl) {
  try {
    const u = new URL(href, pageUrl);
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}

function findProductsInJsonLd(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => findProductsInJsonLd(n, out));
  const type = node["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.includes("Product") || types.includes("ProductGroup")) return out.push(node);
  // also inside ItemList / ListItem.item / mainEntity etc. (category pages)
  for (const [k, v] of Object.entries(node)) if (k !== "offers" && v && typeof v === "object") findProductsInJsonLd(v, out);
}

function firstOffer(offers) {
  if (!offers) return {};
  const list = Array.isArray(offers) ? offers : [offers];
  const flat = list.flatMap((o) => (o["@type"] === "AggregateOffer" && o.offers ? o.offers : [o]));
  const priced = flat
    .map((o) => ({ ...o, _p: Number(o.price ?? o.lowPrice ?? o.priceSpecification?.price) }))
    .filter((o) => Number.isFinite(o._p));
  priced.sort((a, b) => a._p - b._p);
  const o = priced[0] || flat[0] || {};
  return {
    price: Number.isFinite(o._p) ? o._p : null,
    currency: o.priceCurrency || o.priceSpecification?.priceCurrency || "ILS",
    availability: (o.availability || "").toString().split("/").pop() || null,
  };
}

// Images must be absolute https URLs: Shopify often gives "//cdn..." or "http://...", which break inside the chat.
export function imageUrl(src, pageUrl) {
  if (!src || typeof src !== "string") return null;
  if (/^data:image\//.test(src.trim())) return src.trim(); // inline placeholder images (demo store)
  try { const u = new URL(src.trim(), pageUrl); if (!/^https?:$/.test(u.protocol)) return null; u.protocol = "https:"; return u.href; } catch { return null; }
}
const toPrice = (v) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
function metaPrice($) {
  const price = toPrice($('meta[property="product:price:amount"], meta[property="og:price:amount"], meta[itemprop="price"]').first().attr("content"));
  return price != null ? { price, currency: $('meta[property="product:price:currency"], meta[property="og:price:currency"]').first().attr("content") || "ILS" } : {};
}

function cleanText(s) {
  return (s || "").replace(/\s+/g, " ").trim();
}

function extractSpecs($) {
  const specs = {};
  $("table tr").each((_, tr) => {
    const cells = $(tr).find("th,td");
    if (cells.length === 2) {
      const k = cleanText($(cells[0]).text());
      const v = cleanText($(cells[1]).text());
      if (k && v && k.length < 60 && v.length < 200) specs[k] = v;
    }
  });
  $("dl").each((_, dl) => {
    $(dl)
      .find("dt")
      .each((_, dt) => {
        const k = cleanText($(dt).text());
        const v = cleanText($(dt).next("dd").text());
        if (k && v && k.length < 60 && v.length < 200) specs[k] = v;
      });
  });
  return Object.fromEntries(Object.entries(specs).slice(0, 40));
}

// Store pages can weigh 1MB+, mostly inline CSS, SVG icons and app scripts. Parsing all of that on a small
// instance blocks the server for seconds (health checks fail, the host restarts it). Keep what we read:
// markup, links and JSON-LD.
export function slim(html) {
  if (!html || html.length < 150000) return html;
  // linear scan (no regex backtracking on megabyte pages): drop <style>, <svg>, comments and non-JSON-LD <script>
  const low = html.toLowerCase();
  let out = "", i = 0;
  const drop = [["<!--", "-->"], ["<style", "</style>"], ["<svg", "</svg>"], ["<script", "</script>"]];
  while (i < html.length) {
    let next = -1, pair = null;
    for (const d of drop) { const j = low.indexOf(d[0], i); if (j !== -1 && (next === -1 || j < next)) { next = j; pair = d; } }
    if (next === -1) { out += html.slice(i); break; }
    const close = low.indexOf(pair[1], next + pair[0].length);
    const stop = close === -1 ? html.length : close + pair[1].length;
    const keep = pair[0] === "<script" && /^<script[^>]*application\/ld\+json/.test(low.slice(next, Math.min(stop, next + 200)));
    out += html.slice(i, next) + (keep ? html.slice(next, stop) : "");
    i = stop;
  }
  return out;
}

export function parsePage(html, url) {
  const $ = cheerio.load(html);
  const found = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      findProductsInJsonLd(JSON.parse($(el).contents().text()), found);
    } catch {
      /* malformed JSON-LD is common; ignore */
    }
  });

  const links = $("a[href]")
    .map((_, a) => absolutize($(a).attr("href"), url))
    .get()
    .filter(Boolean);
  const title = cleanText($("title").text());

  let product = null;
  // A category/listing page publishes one Product per item it shows: take them all (cheap catalog coverage),
  // and don't mistake the first one for "the product of this page".
  const own = found.filter((n) => n?.name && (n.url || n.offers?.url));
  const listed = found.length > 1 && own.length > 1
    ? own.slice(0, 200).map((n) => {
        const offer = firstOffer(n.offers);
        const img = [].concat(n.image || [])[0];
        return {
          url: absolutize(n.url || n.offers?.url, url), sku: n.sku ? String(n.sku) : null, name: cleanText(n.name),
          brand: cleanText(typeof n.brand === "object" ? n.brand?.name : n.brand) || null, category: cleanText(n.category) || null,
          description: cleanText(cheerio.load(`<div>${n.description || ""}</div>`).text()).slice(0, 600),
          image: imageUrl(typeof img === "object" ? img?.url || img?.contentUrl : img, url), ...offer, specs: {}, fromListing: true,
        };
      }).filter((x) => x.url && x.name)
    : [];
  if (found.length && !listed.length) {
    const p = found[0];
    // Shopify (and others) publish a ProductGroup whose prices live on the variants (hasVariant[].offers)
    const variants = [].concat(p.hasVariant || []);
    let offer = firstOffer(p.offers);
    if (offer.price == null && variants.length) offer = firstOffer(variants.flatMap((v) => [].concat(v.offers || [])));
    if (offer.price == null) offer = { ...offer, ...metaPrice($) };
    const img = [].concat(p.image || variants.find((v) => v.image)?.image || [])[0];
    const specs = extractSpecs($);
    for (const prop of [].concat(p.additionalProperty || [])) {
      if (prop?.name && prop?.value != null) specs[cleanText(prop.name)] = cleanText(String(prop.value));
    }
    product = {
      url: p.url ? absolutize(p.url, url) : url,
      sku: p.sku ? String(p.sku) : null,
      name: cleanText(p.name),
      brand: cleanText(typeof p.brand === "object" ? p.brand?.name : p.brand) || null,
      category: cleanText(p.category) || null,
      description: cleanText(cheerio.load(`<div>${p.description || ""}</div>`).text()).slice(0, 1500),
      image: imageUrl(typeof img === "object" ? img?.url || img?.contentUrl : img, url) || imageUrl($('meta[property="og:image"]').attr("content"), url),
      ...offer,
      specs,
    };
  } else if ($('meta[property="og:type"]').attr("content") === "product") {
    const price = Number($('meta[property="product:price:amount"]').attr("content"));
    product = {
      url,
      sku: null,
      name: cleanText($('meta[property="og:title"]').attr("content") || title),
      brand: null,
      category: null,
      description: cleanText($('meta[property="og:description"]').attr("content")).slice(0, 1500),
      image: imageUrl($('meta[property="og:image"]').attr("content"), url),
      price: Number.isFinite(price) ? price : metaPrice($).price ?? null,
      currency: $('meta[property="product:price:currency"]').attr("content") || "ILS",
      availability: null,
      specs: extractSpecs($),
    };
  }

  let info = null;
  if (!product && !listed.length && (INFO_RE.test(url) || INFO_RE.test(title))) {
    $("script,style,nav,header,footer,noscript").remove();
    const text = cleanText($("main").text() || $("body").text()).slice(0, 8000);
    if (text.length > 80) info = { url, title, text };
  }
  return { product, listed, info, links };
}

function pageText(html, url) {
  const $ = cheerio.load(html);
  const title = cleanText($("title").text());
  $("script,style,nav,header,footer,noscript").remove();
  const text = cleanText($("main").text() || $("body").text()).slice(0, 8000);
  return text.length > 80 ? { url, title, text } : null;
}

async function mapLimit(items, limit, fn) {
  const results = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
      await new Promise((r) => setTimeout(r, 50)); // let HTTP requests (chat, health checks) run between pages
    }
  });
  await Promise.all(workers);
  return results;
}

function productId(p) {
  return (p.sku ? `sku:${p.sku}` : p.url).toLowerCase();
}

// ---------- Shopify: the store's own public catalog feed (prices per variant, absolute images) ----------
async function fetchJson(url) {
  const t = await fetchText(url);
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
}
const stripHtml = (h) => cleanText(cheerio.load(`<div>${h || ""}</div>`).text());
export function shopifyProduct(sp, origin) {
  const vs = sp.variants || [];
  const avail = vs.filter((v) => v.available !== false);
  const prices = (avail.length ? avail : vs).map((v) => toPrice(v.price)).filter((x) => x != null);
  const compare = vs.map((v) => toPrice(v.compare_at_price)).filter((x) => x != null);
  const price = prices.length ? Math.min(...prices) : null;
  const specs = {};
  for (const o of sp.options || []) {
    if (!o?.name || /^title$/i.test(o.name)) continue;
    const inStock = new Set(avail.flatMap((v) => [v.option1, v.option2, v.option3]));
    specs[o.name] = (o.values || []).map((x) => (avail.length && !inStock.has(x) ? `${x} (אזל)` : x)).join(", ");
  }
  if (sp.product_type) specs["סוג"] = sp.product_type;
  if (sp.tags?.length) specs["תגיות"] = [].concat(sp.tags).slice(0, 12).join(", ");
  if (compare.length && price != null && Math.max(...compare) > price) specs["מחיר לפני הנחה"] = `₪${Math.max(...compare)}`;
  return {
    url: `${origin}/products/${sp.handle}`,
    sku: vs[0]?.sku || String(sp.id),
    name: cleanText(sp.title),
    brand: cleanText(sp.vendor) || null,
    category: cleanText(sp.product_type) || null,
    description: stripHtml(sp.body_html).slice(0, 1500),
    image: imageUrl(sp.images?.[0]?.src || vs.find((v) => v.featured_image)?.featured_image?.src, origin + "/"),
    price,
    currency: "ILS",
    availability: avail.length ? "InStock" : "OutOfStock",
    specs,
  };
}
async function crawlShopify(base, maxProducts, log, clientId) {
  const first = await fetchJson(`${base.origin}/products.json?limit=250&page=1`);
  if (!first || !Array.isArray(first.products)) return null;
  const all = [...first.products];
  for (let page = 2; first.products.length === 250 && page <= 40 && all.length < maxProducts; page++) {
    const r = await fetchJson(`${base.origin}/products.json?limit=250&page=${page}`);
    if (!r?.products?.length) break;
    all.push(...r.products);
    if (r.products.length < 250) break;
  }
  log(`[${clientId}] shopify feed: ${all.length} products`);
  return all.slice(0, maxProducts).map((sp) => shopifyProduct(sp, base.origin));
}

// client / prev / save can be injected so the crawl runs in a worker thread (see crawl-worker.js).
export async function crawlClient(clientId, { log = console.log, client: given, prev: givenPrev, save = saveCatalog } = {}) {
  const client = given || getClient(clientId);
  const previous = () => (givenPrev !== undefined ? givenPrev : loadCatalog(clientId));
  if (!client) throw new Error(`Unknown client: ${clientId}`);
  const maxPages = client.maxPages || 2000;
  const base = new URL(client.baseUrl);
  const started = new Date().toISOString();

  const products = new Map();
  const infoPages = new Map();
  let pagesFetched = 0;

  let diag = 0;
  const hadCatalog = !!previous()?.products?.length;
  const handle = (url, raw) => {
    pagesFetched++;
    const html = slim(raw);
    // A few sample lines per crawl make "N pages, 0 products" diagnosable from the logs.
    if (diag < 3 && /\/[^/]+\/[^/]+\/[^/?]+$/.test(new URL(url).pathname)) {
      diag++;
      log(`[${clientId}] sample ${decodeURIComponent(url).slice(0, 90)} len=${html.length} ldProduct=${/"@type"\s*:\s*"Product"/.test(html)} title=${(html.match(/<title>([^<]{0,60})/i) || [])[1]?.trim()}`);
    }
    const { product, listed, info, links } = parsePage(html, url);
    if (product?.name) products.set(productId(product), product);
    // listing entries fill gaps only: a full product page (specs, long description) always wins
    for (const lp of listed || []) { const id = productId(lp); if (!products.has(id)) products.set(id, lp); }
    if (info) infoPages.set(url, info);
    if (pagesFetched % 25 === 0) {
      log(`[${clientId}] progress: ${pagesFetched} pages, ${products.size} products`);
      // first crawl of a new store: publish what we have so far, so the bot can answer before the crawl ends
      if (!hadCatalog && products.size) {
        save({ crawlerVersion: CRAWLER_VERSION, clientId, name: client.name, baseUrl: client.baseUrl, lastCrawl: started, partial: true, pagesFetched,
          products: [...products].map(([id, p]) => ({ id, ...p, firstSeen: started, lastSeen: started, priceHistory: p.price != null ? [{ date: started, price: p.price }] : [] })),
          infoPages: [...infoPages.values()], recentChanges: [] });
      }
    }
    return links;
  };

  // Shopify stores: products come from the store's own feed (exact prices and images), pages from the sitemap
  const shopify = await crawlShopify(base, Math.max(maxPages, 2000), log, clientId).catch(() => null);
  if (shopify?.length) {
    for (const p of shopify) { products.set(productId(p), p); }
    pagesFetched++;
    const sm = (await discoverUrls(client.baseUrl, 5000)) || [];
    const infoUrls = [...new Set([client.baseUrl, ...sm.filter((u) => /\/(pages|policies)\//.test(u) || INFO_RE.test(decodeURIComponent(u))), ...["shipping-policy", "refund-policy", "terms-of-service", "privacy-policy"].map((h) => `${base.origin}/policies/${h}`)])].filter((u) => !/\/products\//.test(u)).slice(0, 60);
    await mapLimit(infoUrls, 4, async (u) => {
      const html = await fetchText(u);
      if (!html) return;
      pagesFetched++;
      const { info } = parsePage(html, u);
      const pinfo = info || (/\/(pages|policies)\//.test(u) ? pageText(html, u) : null);
      if (pinfo) infoPages.set(u, pinfo);
    });
  } else {
  const sitemapUrls = await discoverUrls(client.baseUrl, maxPages);
  if (sitemapUrls) {
    log(`[${clientId}] sitemap: ${sitemapUrls.length} urls`);
    await mapLimit(sitemapUrls.filter((u) => !SKIP_RE.test(u)), 2, async (url) => {
      const html = await fetchText(url);
      if (html) {
        const links = handle(url, html);
        // Info pages (warranty etc.) are often missing from sitemaps.
        if (url === client.baseUrl) {
          for (const l of links) {
            if (new URL(l).host === base.host && INFO_RE.test(decodeURIComponent(l)) && !sitemapUrls.includes(l)) {
              const h = await fetchText(l);
              if (h) handle(l, h);
            }
          }
        }
      }
    });
  } else {
    log(`[${clientId}] no sitemap, crawling links`);
    const queue = [client.baseUrl];
    const seen = new Set(queue);
    while (queue.length && pagesFetched < maxPages) {
      const batch = queue.splice(0, 4);
      await Promise.all(
        batch.map(async (url) => {
          const html = await fetchText(url);
          if (!html) return;
          for (const l of handle(url, html)) {
            const u = new URL(l);
            if (u.host === base.host && !seen.has(l) && !SKIP_RE.test(l) && seen.size < maxPages * 3) {
              seen.add(l);
              queue.push(l);
            }
          }
        })
      );
    }
  }

  }

  // A failed crawl (site down, blocked) must not mark the whole catalog as removed.
  if (pagesFetched === 0 || (products.size === 0 && previous()?.products?.length)) {
    throw new Error(`crawl of ${client.baseUrl} returned no products; keeping previous catalog`);
  }

  // Merge with previous crawl: keep history, detect changes.
  const prev = previous();
  const prevById = new Map((prev?.products || []).map((p) => [p.id, p]));
  const prevByUrl = new Map((prev?.products || []).map((p) => [String(p.url).toLowerCase().replace(/\/$/, ""), p]));
  const newUrls = new Set([...products.values()].map((p) => String(p.url).toLowerCase().replace(/\/$/, "")));
  const changes = [];
  const merged = [];
  for (const [id, p] of products) {
    const old = prevById.get(id) || prevByUrl.get(String(p.url).toLowerCase().replace(/\/$/, "")); // same product, new id (e.g. a better source)
    const priceHistory = old?.priceHistory ? [...old.priceHistory] : [];
    if (p.price != null && (!priceHistory.length || priceHistory.at(-1).price !== p.price)) {
      priceHistory.push({ date: started, price: p.price });
    }
    if (!old) changes.push({ type: "new", id, name: p.name, price: p.price });
    else if (old.price !== p.price) changes.push({ type: "price", id, name: p.name, from: old.price, to: p.price });
    merged.push({ id, ...p, firstSeen: old?.firstSeen || started, lastSeen: started, priceHistory: priceHistory.slice(-30) });
  }
  // Products missing from this crawl are kept but flagged, so a partial crawl does not wipe the catalog.
  for (const [id, old] of prevById) {
    if (!products.has(id) && !newUrls.has(String(old.url).toLowerCase().replace(/\/$/, ""))) {
      if (old.available !== false) changes.push({ type: "removed", id, name: old.name });
      merged.push({ ...old, available: false });
    }
  }

  const catalog = {
    crawlerVersion: CRAWLER_VERSION,
    clientId,
    name: client.name,
    baseUrl: client.baseUrl,
    lastCrawl: started,
    pagesFetched,
    products: merged,
    infoPages: [...infoPages.values()],
    recentChanges: [...changes, ...(prev?.recentChanges || [])].slice(0, 200),
  };
  await save(catalog);
  log(
    `[${clientId}] done: ${pagesFetched} pages, ${products.size} products, ${infoPages.size} info pages, ${changes.length} changes`
  );
  return { pagesFetched, products: products.size, infoPages: infoPages.size, changes };
}

// CLI: node src/crawler.js <clientId>
if (import.meta.url === `file://${process.argv[1]}`) {
  const id = process.argv[2] || "demo";
  crawlClient(id).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
