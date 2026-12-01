// Generates a small fictional Hebrew electronics store under demo-store/,
// used to test the crawler and widget without touching real sites.
// Usage: node scripts/build-demo-store.js [baseUrl]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "demo-store");
const BASE = (process.argv[2] || "http://localhost:3000/demo-store/").replace(/\/?$/, "/");

const img = (label, color) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" rx="16" fill="${color}"/><text x="100" y="110" font-size="22" text-anchor="middle" fill="#fff" font-family="Arial">${label}</text></svg>`
  )}`;

const products = [
  ["wm-nordika-7", "מכונת כביסה פתח חזית Nordika 7 ק\"ג 1200 סל\"ד", "Nordika", "מכונות כביסה", 1890, { "קיבולת": "7 ק\"ג", "מהירות סחיטה": "1200 סל\"ד", "דירוג אנרגטי": "A", "רוחב": "60 ס\"מ", "אחריות": "3 שנים" }],
  ["wm-nordika-9", "מכונת כביסה Nordika 9 ק\"ג 1400 סל\"ד מנוע אינוורטר", "Nordika", "מכונות כביסה", 2490, { "קיבולת": "9 ק\"ג", "מהירות סחיטה": "1400 סל\"ד", "מנוע": "אינוורטר", "דירוג אנרגטי": "A", "אחריות": "3 שנים, 10 שנים על המנוע" }],
  ["wm-volta-8", "מכונת כביסה Volta 8 ק\"ג עם תוכנית אדים", "Volta", "מכונות כביסה", 2190, { "קיבולת": "8 ק\"ג", "מהירות סחיטה": "1400 סל\"ד", "תוכנית אדים": "כן", "אחריות": "2 שנים" }],
  ["wm-kaisen-10", "מכונת כביסה Kaisen 10.5 ק\"ג WiFi", "Kaisen", "מכונות כביסה", 3390, { "קיבולת": "10.5 ק\"ג", "מהירות סחיטה": "1400 סל\"ד", "חיבור WiFi": "כן", "אחריות": "3 שנים" }],
  ["dryer-volta-8", "מייבש כביסה Volta 8 ק\"ג משאבת חום", "Volta", "מייבשי כביסה", 2790, { "קיבולת": "8 ק\"ג", "טכנולוגיה": "משאבת חום", "אחריות": "2 שנים" }],
  ["tv-kaisen-50", "טלוויזיה חכמה Kaisen 50 אינץ' 4K", "Kaisen", "טלוויזיות", 1790, { "גודל מסך": "50 אינץ'", "רזולוציה": "4K UHD", "מערכת הפעלה": "Google TV", "משקל": "10.2 ק\"ג", "אחריות": "3 שנים" }],
  ["tv-kaisen-55", "טלוויזיה חכמה Kaisen 55 אינץ' 4K QLED", "Kaisen", "טלוויזיות", 2590, { "גודל מסך": "55 אינץ'", "רזולוציה": "4K UHD", "פאנל": "QLED", "משקל": "14.1 ק\"ג", "אחריות": "3 שנים" }],
  ["tv-volta-65", "טלוויזיה Volta 65 אינץ' 4K OLED", "Volta", "טלוויזיות", 6490, { "גודל מסך": "65 אינץ'", "רזולוציה": "4K UHD", "פאנל": "OLED", "קצב רענון": "120Hz", "משקל": "21.5 ק\"ג", "אחריות": "3 שנים" }],
  ["tv-nordika-43", "טלוויזיה Nordika 43 אינץ' Full HD", "Nordika", "טלוויזיות", 1090, { "גודל מסך": "43 אינץ'", "רזולוציה": "Full HD", "משקל": "6.8 ק\"ג", "אחריות": "שנה" }],
  ["fridge-volta-500", "מקרר 4 דלתות Volta 500 ליטר No Frost", "Volta", "מקררים", 5290, { "נפח": "500 ליטר", "דלתות": "4", "No Frost": "כן", "מתקן מים": "כן", "אחריות": "3 שנים, 10 שנים על המדחס" }],
  ["fridge-nordika-350", "מקרר מקפיא תחתון Nordika 350 ליטר", "Nordika", "מקררים", 2890, { "נפח": "350 ליטר", "מקפיא": "תחתון", "No Frost": "כן", "אחריות": "2 שנים" }],
  ["ac-kaisen-1hp", "מזגן עילי Kaisen 1 כ\"ס אינוורטר WiFi", "Kaisen", "מזגנים", 2390, { "הספק": "1 כ\"ס", "מתאים לחדר": "עד 14 מ\"ר", "WiFi": "כן", "אחריות": "3 שנים" }],
  ["ac-volta-15hp", "מזגן עילי Volta 1.5 כ\"ס אינוורטר", "Volta", "מזגנים", 2990, { "הספק": "1.5 כ\"ס", "מתאים לחדר": "עד 20 מ\"ר", "אחריות": "3 שנים" }],
  ["dw-nordika-14", "מדיח כלים Nordika 14 מערכות כלים", "Nordika", "מדיחי כלים", 2190, { "מערכות כלים": "14", "רמת רעש": "44dB", "אחריות": "2 שנים" }],
];
const colors = { "מכונות כביסה": "#3b82f6", "מייבשי כביסה": "#6366f1", "טלוויזיות": "#111827", "מקררים": "#10b981", "מזגנים": "#0ea5e9", "מדיחי כלים": "#f59e0b" };

const page = (title, body, extraHead = "") => `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | חשמל דמו</title>${extraHead}
<style>body{font-family:Arial,sans-serif;max-width:960px;margin:0 auto;padding:16px;color:#222}a{color:#0a66c2}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px 10px;text-align:right}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.item{border:1px solid #eee;border-radius:10px;padding:10px}</style>
</head><body><header><a href="${BASE}">חשמל דמו</a> · <a href="${BASE}warranty">אחריות</a> · <a href="${BASE}shipping">משלוחים והחזרות</a></header>
${body}
<footer><small>חנות דמו פיקטיבית לבדיקת הצ'טבוט. המחירים והמוצרים אינם אמיתיים.</small></footer>
<script src="/widget.js" data-client="demo" data-title="העוזר של חשמל דמו" defer></script>
</body></html>`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "products"), { recursive: true });

const urls = [];
for (const [slug, name, brand, category, price, specs] of products) {
  const url = `${BASE}products/${slug}`;
  urls.push(url);
  const image = img(brand, colors[category]);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    sku: slug.toUpperCase(),
    brand: { "@type": "Brand", name: brand },
    category,
    image,
    url,
    description: `${name}. ${Object.entries(specs).map(([k, v]) => `${k}: ${v}`).join(". ")}.`,
    offers: { "@type": "Offer", price, priceCurrency: "ILS", availability: "https://schema.org/InStock" },
  };
  const table = Object.entries(specs).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("");
  fs.writeFileSync(
    path.join(OUT, "products", `${slug}.html`),
    page(name, `<h1>${name}</h1><img src="${image}" width="200" alt=""><p><b>₪${price.toLocaleString("he-IL")}</b></p><h2>מפרט טכני</h2><table>${table}</table>`,
      `<script type="application/ld+json">${JSON.stringify(ld)}</script>`)
  );
}

fs.writeFileSync(
  path.join(OUT, "warranty.html"),
  page("אחריות ושירות", `<main><h1>אחריות ושירות</h1>
<p>כל המוצרים הנמכרים באתר מגיעים עם אחריות יבואן רשמי. משך האחריות מופיע בדף כל מוצר.</p>
<p>מכונות כביסה ומייבשים: אחריות של 2–3 שנים לפי הדגם. בדגמי אינוורטר של Nordika ניתנת אחריות של 10 שנים על המנוע.</p>
<p>מקררים: אחריות של 2–3 שנים, ובדגמי Volta 10 שנים על המדחס.</p>
<p>טלוויזיות: אחריות של 3 שנים לדגמי Kaisen ו-Volta, ושנה לדגמי Nordika. האחריות אינה כוללת שבר מסך.</p>
<p>מזגנים: אחריות של 3 שנים, בתנאי שההתקנה בוצעה על ידי מתקין מוסמך.</p>
<p>לפתיחת קריאת שירות: 03-0000000 בימים א'-ה' 8:00–18:00.</p></main>`)
);
fs.writeFileSync(
  path.join(OUT, "shipping.html"),
  page("משלוחים והחזרות", `<main><h1>משלוחים והחזרות</h1>
<p>משלוח חינם לכל הארץ בהזמנה מעל 1,500 ₪. מתחת לסכום זה דמי המשלוח הם 99 ₪.</p>
<p>זמן אספקה: 3–7 ימי עסקים. מוצרים גדולים (מקררים, מכונות כביסה) כוללים הכנסה הביתה עד קומה 4 עם מעלית.</p>
<p>התקנת מזגן בסיסית בתוספת 450 ₪. התקנת מכונת כביסה וחיבור למים כלולים במשלוח.</p>
<p>החזרות: ניתן לבטל עסקה תוך 14 יום מקבלת המוצר, בתנאי שהאריזה לא נפתחה. דמי ביטול 5% או 100 ₪, הנמוך מביניהם.</p>
<p>תשלומים: עד 12 תשלומים ללא ריבית בכרטיס אשראי.</p></main>`)
);

const grid = products
  .map(([slug, name, , , price]) => `<div class="item"><a href="${BASE}products/${slug}">${name}</a><div>₪${price.toLocaleString("he-IL")}</div></div>`)
  .join("");
fs.writeFileSync(path.join(OUT, "index.html"), page("דף הבית", `<h1>חשמל דמו – מוצרי חשמל לבית</h1><p>לחצו על בועת הצ'אט בפינה כדי לשאול את העוזר החכם.</p><div class="grid">${grid}</div>`));

const all = [BASE, `${BASE}warranty`, `${BASE}shipping`, ...urls];
fs.writeFileSync(
  path.join(OUT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`
);
console.log(`demo store: ${products.length} products -> ${OUT} (base ${BASE})`);
