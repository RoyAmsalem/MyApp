// Keyword-only "demo mode" chat, used when no Claude API key is configured.
// Pure functions (no Node APIs) so the same code also runs in the browser preview.
import { searchProducts, searchInfo, productSummary, tokenize } from "./search.js";

const INFO_Q = /אחריות|משלוח|החזר|ביטול|התקנה|תשלומ|שירות|תקנון|warranty|shipping|return/i;

function parseNumber(s) {
  return Number(String(s).replace(/[,\s]/g, ""));
}

export function chatDemo(catalog, history) {
  const q = [...history].reverse().find((m) => m.role === "user")?.content || "";
  const cats = [...new Set((catalog?.products || []).filter((p) => p.available !== false).map((p) => p.category).filter(Boolean))];
  const t = q.trim().replace(/[!?.,]+$/g, "");
  if (/^(שלום|היי|הי|הלו|בוקר טוב|ערב טוב|מה נשמע|מה קורה|אהלן|hi|hello)(?=$|\s)/i.test(t) && t.split(/\s+/).length <= 4) {
    return { text: `שלום! 😊 אני כאן כדי לעזור למצוא את המוצר המתאים. מה מחפשים היום?${cats.length ? ` יש לנו ${cats.join(", ")}.` : ""}`, products: [], mode: "demo" };
  }
  if (/^(תודה|תודה רבה|מעולה|סבבה|אחלה|thanks)/i.test(t)) {
    return { text: "בשמחה! אם צריך עוד משהו, אני כאן.", products: [], mode: "demo" };
  }
  if (/^(חפש|תחפש|תמצא|עזרה|תעזור|מה יש|מה אתם מוכרים)/.test(t) && tokenize(t).length <= 2) {
    return { text: `בשמחה! איזה מוצר מעניין אותך?${cats.length ? ` לדוגמה: ${cats.join(", ")}.` : ""} אפשר להוסיף גם תקציב, למשל "מכונת כביסה עד 2500".`, products: [], mode: "demo" };
  }
  if (INFO_Q.test(q)) {
    const pages = searchInfo(catalog, q, 1);
    if (pages.length) {
      const pg = pages[0];
      const words = tokenize(q).filter((w) => !INFO_Q.test(w)).map((w) => w.replace(/^ה/, "")).map((w) => (w.length > 5 ? w.slice(0, -2) : w));
      const all = pg.text.split(/(?<=[.!?])\s+/);
      const rank = (s) => words.filter((w) => s.includes(w)).length * 2 + (INFO_Q.test(s) ? 1 : 0);
      const sentences = all.map((s, i) => ({ s, i, r: rank(s) })).filter((x) => x.r > 0).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.s);
      return {
        text: `לפי "${pg.title}":\n${sentences.slice(0, 4).join(" ")}\n\nלפרטים המלאים: ${pg.url}`,
        products: [],
        mode: "demo",
      };
    }
  }
  const max = q.match(/(?:עד|מתחת ל-?|פחות מ-?)\s*([\d,]{3,})/);
  const min = q.match(/(?:מעל|לפחות|יותר מ-?)\s*([\d,]{3,})/);
  const cheap = /זול|משתלם|הכי פחות|cheap/i.test(q);
  const query = q.replace(/(?:עד|מתחת ל-?|פחות מ-?|מעל|לפחות|יותר מ-?)\s*[\d,]{3,}/g, " ");
  const { total, items } = searchProducts(catalog, {
    query,
    max_price: max ? parseNumber(max[1]) : undefined,
    min_price: min ? parseNumber(min[1]) : undefined,
    sort: cheap ? "price_asc" : "relevance",
    limit: 3,
  });
  if (!items.length) {
    return {
      text: "לא מצאתי מוצר שמתאים בדיוק לחיפוש. נסה לכתוב סוג מוצר (למשל \"מכונת כביסה\" או \"טלוויזיה 55\") ואפשר להוסיף תקציב, למשל \"עד 3000\".",
      products: [],
      mode: "demo",
    };
  }
  const cheapest = [...items].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))[0];
  return {
    text: `מצאתי ${total} מוצרים מתאימים. הנה ${items.length} המובילים${
      cheapest?.price != null ? ` – הכי משתלם מביניהם: ${cheapest.name} ב-${cheapest.price.toLocaleString("he-IL")} ₪` : ""
    }:`,
    products: items.map((p) => productSummary(p)),
    mode: "demo",
  };
}
