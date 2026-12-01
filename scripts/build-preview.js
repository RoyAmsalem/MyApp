// Builds a single self-contained HTML page that shows the bot running on the
// demo store with no server: the crawled catalog, the search code and the
// demo-mode chat are inlined, and the widget answers in the browser.
// Usage: node scripts/build-preview.js [outFile]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] || path.join(ROOT, "preview.html");
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demo.json"), "utf8"));

const strip = (file) =>
  fs
    .readFileSync(path.join(ROOT, "src", file), "utf8")
    .replace(/^import .*$/gm, "")
    .replace(/^export /gm, "");
// "</script" inside inlined code would end the <script> element early.
const inline = (code) => code.replace(/<\/script/gi, "<\\/script");
const widget = inline(fs.readFileSync(path.join(ROOT, "public", "widget.js"), "utf8"));
const engine = inline(`${strip("search.js")}\n${strip("demo-chat.js")}`);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const live = catalog.products.filter((p) => p.available !== false);
const categories = [...new Set(live.map((p) => p.category).filter(Boolean))];
const cards = live
  .map(
    (p) => `<a class="prod" href="#" data-cat="${esc(p.category)}">
  <img src="${esc(p.image)}" alt="" width="96" height="96">
  <span class="pname">${esc(p.name)}</span>
  <span class="price">₪${p.price.toLocaleString("he-IL")}</span>
</a>`
  )
  .join("\n");

const html = `<title>חשמל דמו</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Assistant:wght@400;600;700&family=Rubik:wght@500;700&display=swap">
<style>
/* Layout: a plain store front as the backdrop, the chat widget is the subject. */
:root {
  --bg: #f4f6f8; --surface: #ffffff; --fg: #17212b; --muted: #5b6876; --line: #dde3e9;
  --accent: #0a66c2; --note: #fff7e0; --note-fg: #5c4400;
  --display: "Rubik", "Assistant", Arial, sans-serif; --body: "Assistant", Arial, sans-serif;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #11161c; --surface: #1a2129; --fg: #e8edf2; --muted: #9aa7b4; --line: #2b3540; --accent: #4c9be8; --note: #2c2510; --note-fg: #f2d68a; color-scheme: dark } }
:root[data-theme="dark"] {
  --bg: #11161c; --surface: #1a2129; --fg: #e8edf2; --muted: #9aa7b4; --line: #2b3540; --accent: #4c9be8; --note: #2c2510; --note-fg: #f2d68a; color-scheme: dark }
body { background: var(--bg); color: var(--fg); font-family: var(--body); font-size: 16px; direction: rtl; }
.wrap { max-width: 1040px; margin: 0 auto; padding-block: 0 120px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
.note { background: var(--note); color: var(--note-fg); border-radius: 10px; padding: 10px 14px; font-size: 14.5px; line-height: 1.5; margin-top: 16px; }
header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 20px; padding-block: 20px 8px; border-bottom: 1px solid var(--line); }
.logo { font-family: var(--display); font-weight: 700; font-size: 26px; color: var(--accent); }
nav { display: flex; gap: 16px; flex-wrap: wrap; font-size: 15px; color: var(--muted); }
h1 { font-family: var(--display); font-weight: 500; font-size: clamp(22px, 4vw, 30px); margin: 22px 0 6px; text-wrap: balance; }
.sub { color: var(--muted); margin: 0 0 16px; }
.cats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.cats button { font: inherit; font-size: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--fg); border-radius: 999px; padding: 5px 13px; cursor: pointer; }
.cats button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); font-weight: 600; }
.cats button:focus-visible, .prod:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
.prod { display: flex; flex-direction: column; gap: 6px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px; color: var(--fg); text-decoration: none; min-width: 0; }
.prod img { width: 96px; height: 96px; border-radius: 10px; }
.pname { font-size: 14.5px; line-height: 1.4; font-weight: 600; }
.price { margin-top: auto; font-family: var(--display); font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; }
footer { margin-top: 28px; color: var(--muted); font-size: 13px; }
</style>

<div class="wrap">
  <header>
    <span class="logo">חשמל דמו</span>
    <nav><span>מוצרים</span><span>אחריות</span><span>משלוחים והחזרות</span></nav>
  </header>
  <p class="note">תצוגה מקדימה של ShopBot על חנות דמו פיקטיבית. הצ'אט פתוח בפינה: נסו את השאלות המוצעות או כתבו שאלה משלכם. כאן הבוט רץ במצב דמו (חיפוש בלי AI). עם מפתח Claude הוא מנהל שיחה חופשית ומסביר את ההמלצות.</p>
  <h1>מוצרי חשמל לבית</h1>
  <p class="sub">${live.length} מוצרים · הקטלוג נאסף אוטומטית מהאתר על ידי הסורק של הבוט</p>
  <div class="cats" role="group" aria-label="קטגוריות">
    <button type="button" aria-pressed="true" data-cat="">הכול</button>
    ${categories.map((c) => `<button type="button" aria-pressed="false" data-cat="${esc(c)}">${esc(c)}</button>`).join("\n    ")}
  </div>
  <div class="grid">
${cards}
  </div>
  <footer>המוצרים, המותגים והמחירים בדף הזה פיקטיביים ונועדו להדגמה בלבד.</footer>
</div>

<script>
document.querySelectorAll(".prod").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); }); });
document.querySelectorAll(".cats button").forEach(function (b) {
  b.addEventListener("click", function () {
    document.querySelectorAll(".cats button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    var cat = b.getAttribute("data-cat");
    document.querySelectorAll(".prod").forEach(function (p) { p.hidden = !!cat && p.getAttribute("data-cat") !== cat; });
  });
});
</script>
<script>
(function () {
${engine}
const CATALOG = ${JSON.stringify(catalog).replace(/</g, "\\u003c")};
// Product links point at the demo store, which does not exist online.
CATALOG.products.forEach(function (p) { p.url = "#"; });
CATALOG.infoPages.forEach(function (p) { p.url = "#"; });
window.ShopBotConfig = {
  client: "demo",
  title: "העוזר של חשמל דמו",
  open: true,
  suggestions: ["מכונת כביסה עד 2500", "טלוויזיה 55 אינץ'", "המזגן הכי זול", "מה האחריות על טלוויזיה?", "כמה עולה משלוח?"],
  local: function (messages) {
    var r = chatDemo(CATALOG, messages);
    r.text = r.text.replace(/\\n*לפרטים המלאים: #/, "");
    return r;
  },
};
})();
</script>
<script>
${widget}
</script>
`;
fs.writeFileSync(out, html);
console.log(`preview -> ${out} (${(html.length / 1024).toFixed(0)} KB)`);
