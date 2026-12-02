// Crawls a store site: finds product pages (via sitemap or links), extracts
// product data (JSON-LD / Open Graph / spec tables) and info pages
// (warranty, shipping, returns, FAQ), then merges with the previous crawl to
// track new products and price changes.
import * as cheerio from "cheerio";
import { loadCatalog, saveCatalog, getClient } from "./store.js";

const UA = "Mozilla/5.0 (compatible; ShopBot/1.0; +https://example.com/bot)";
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
    if (!/html|xml|text/.test(type)) return null;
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
    const urls = await urlsFromSitemap(sm);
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
  if (types.includes("Product") || types.includes("ProductGroup")) out.push(node);
  if (node["@graph"]) findProductsInJsonLd(node["@graph"], out);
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
  if (found.length) {
    const p = found[0];
    const offer = firstOffer(p.offers);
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
      image: [].concat(p.image || [])[0]?.url || [].concat(p.image || [])[0] || null,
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
      image: $('meta[property="og:image"]').attr("content") || null,
      price: Number.isFinite(price) ? price : null,
      currency: $('meta[property="product:price:currency"]').attr("content") || "ILS",
      availability: null,
      specs: extractSpecs($),
    };
  }

  let info = null;
  if (!product && (INFO_RE.test(url) || INFO_RE.test(title))) {
    $("script,style,nav,header,footer,noscript").remove();
    const text = cleanText($("main").text() || $("body").text()).slice(0, 8000);
    if (text.length > 80) info = { url, title, text };
  }
  return { product, info, links };
}

async function mapLimit(items, limit, fn) {
  const results = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

function productId(p) {
  return (p.sku ? `sku:${p.sku}` : p.url).toLowerCase();
}

export async function crawlClient(clientId, { log = console.log } = {}) {
  const client = getClient(clientId);
  if (!client) throw new Error(`Unknown client: ${clientId}`);
  const maxPages = client.maxPages || 2000;
  const base = new URL(client.baseUrl);
  const started = new Date().toISOString();

  const products = new Map();
  const infoPages = new Map();
  let pagesFetched = 0;

  const handle = (url, html) => {
    pagesFetched++;
    const { product, info, links } = parsePage(html, url);
    if (product?.name) products.set(productId(product), product);
    if (info) infoPages.set(url, info);
    return links;
  };

  const sitemapUrls = await discoverUrls(client.baseUrl, maxPages);
  if (sitemapUrls) {
    log(`[${clientId}] sitemap: ${sitemapUrls.length} urls`);
    await mapLimit(sitemapUrls.filter((u) => !SKIP_RE.test(u)), 4, async (url) => {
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

  // A failed crawl (site down, blocked) must not mark the whole catalog as removed.
  if (pagesFetched === 0 || (products.size === 0 && loadCatalog(clientId)?.products?.length)) {
    throw new Error(`crawl of ${client.baseUrl} returned no products; keeping previous catalog`);
  }

  // Merge with previous crawl: keep history, detect changes.
  const prev = loadCatalog(clientId);
  const prevById = new Map((prev?.products || []).map((p) => [p.id, p]));
  const changes = [];
  const merged = [];
  for (const [id, p] of products) {
    const old = prevById.get(id);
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
    if (!products.has(id)) {
      if (old.available !== false) changes.push({ type: "removed", id, name: old.name });
      merged.push({ ...old, available: false });
    }
  }

  const catalog = {
    clientId,
    name: client.name,
    baseUrl: client.baseUrl,
    lastCrawl: started,
    pagesFetched,
    products: merged,
    infoPages: [...infoPages.values()],
    recentChanges: [...changes, ...(prev?.recentChanges || [])].slice(0, 200),
  };
  await saveCatalog(catalog);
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
