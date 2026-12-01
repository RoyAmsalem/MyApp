// Fictional catalog for the demo store. Brands, models, prices and reviews are
// invented for demonstration. Built deterministically so every build is the same.
export const STORE = {
  name: "וולטה בית",
  phone: "03-555-0199",
  whatsapp: "050-555-0199",
  freeShippingFrom: 1500,
  shippingFee: 99,
  maxInstallments: 36,
  kwhPrice: 0.64, // ₪ per kWh, an estimate used by the energy calculator; set per deployment
  branches: ["תל אביב – יגאל אלון", "חיפה – לב המפרץ", "ירושלים – תלפיות", "באר שבע – ביג", "ראשון לציון – הזהב"],
};

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const r9 = (n) => Math.max(99, Math.round(n / 10) * 10 - 1);

export const CATEGORIES = [
  { key: "washers", name: "מכונות כביסה", group: "כביסה", icon: "washer" },
  { key: "dryers", name: "מייבשי כביסה", group: "כביסה", icon: "dryer" },
  { key: "fridges", name: "מקררים", group: "מטבח", icon: "fridge" },
  { key: "freezers", name: "מקפיאים", group: "מטבח", icon: "freezer" },
  { key: "dishwashers", name: "מדיחי כלים", group: "מטבח", icon: "dishwasher" },
  { key: "ovens", name: "תנורים", group: "מטבח", icon: "oven" },
  { key: "cooktops", name: "כיריים", group: "מטבח", icon: "cooktop" },
  { key: "microwaves", name: "מיקרוגלים", group: "מטבח", icon: "microwave" },
  { key: "ac", name: "מזגנים", group: "אקלים", icon: "ac" },
  { key: "tv", name: "טלוויזיות", group: "בידור", icon: "tv" },
  { key: "audio", name: "סאונדבר ושמע", group: "בידור", icon: "soundbar" },
  { key: "vacuums", name: "שואבי אבק", group: "ניקיון", icon: "robot" },
  { key: "coffee", name: "מכונות קפה", group: "מוצרי חשמל קטנים", icon: "coffee" },
  { key: "small", name: "מטבח קטן", group: "מוצרי חשמל קטנים", icon: "blender" },
];

const BRANDS = {
  Nordika: { accent: "#1f6feb", origin: "שוודיה", importer: "נורדיקה ישראל בע\"מ" },
  Volta: { accent: "#0f9d76", origin: "גרמניה", importer: "וולטק יבוא בע\"מ" },
  Kaisen: { accent: "#d9534f", origin: "קוריאה", importer: "קייסן אלקטריק ישראל" },
  Arvo: { accent: "#8b5cf6", origin: "איטליה", importer: "ארבו הום בע\"מ" },
  Lumeo: { accent: "#f59e0b", origin: "יפן", importer: "לומאו מדיה בע\"מ" },
  Sorell: { accent: "#0891b2", origin: "טורקיה", importer: "סורל מוצרי חשמל" },
};
export { BRANDS };

const products = [];
function add(p) {
  const brand = BRANDS[p.brand];
  const id = p.slug;
  const rating = Math.round((3.9 + rnd() * 1.05) * 10) / 10;
  const reviews = Math.floor(6 + rnd() * 240);
  const stock = Object.fromEntries(STORE.branches.map((b) => [b, rnd() < 0.18 ? 0 : Math.floor(rnd() * 9)]));
  const online = rnd() < 0.08 ? 0 : Math.floor(3 + rnd() * 40);
  const onSale = rnd() < 0.38;
  const oldPrice = onSale ? r9(p.price * (1.12 + rnd() * 0.2)) : null;
  products.push({
    id,
    slug: p.slug,
    sku: p.slug.toUpperCase(),
    accent: brand.accent,
    importer: brand.importer,
    origin: brand.origin,
    rating,
    reviews,
    stock,
    online,
    oldPrice,
    colors: ["white"],
    installFee: 0,
    tags: [],
    ...p,
  });
}

// ---------- washers ----------
[
  ["Nordika", "EcoWash 7", 7, 1200, "A", 1690, false],
  ["Nordika", "EcoWash 8", 8, 1400, "A", 1990, true],
  ["Nordika", "Inverter Pro 9", 9, 1400, "A", 2490, true],
  ["Volta", "SteamCare 8", 8, 1400, "A", 2290, true],
  ["Volta", "SteamCare 10", 10, 1400, "A", 2990, true],
  ["Kaisen", "SmartWash 10.5", 10.5, 1400, "A", 3390, true],
  ["Kaisen", "SmartWash 12", 12, 1400, "A", 3990, true],
  ["Arvo", "Compact 6", 6, 1000, "B", 1390, false],
  ["Sorell", "Basic 7", 7, 1000, "C", 1290, false],
  ["Arvo", "Slim 7 (עומק 45)", 7, 1200, "A", 1890, false],
].forEach(([brand, model, kg, rpm, cls, price, inverter], i) => {
  const slim = model.includes("Slim");
  add({
    slug: `wm-${brand.toLowerCase()}-${String(kg).replace(".", "")}-${i}`,
    name: `מכונת כביסה ${brand} ${model} – ${kg} ק"ג`,
    brand, category: "washers", art: "washer", price,
    colors: kg >= 10 ? ["white", "graphite"] : ["white"],
    specs: { "קיבולת כביסה": `${kg} ק"ג`, "מהירות סחיטה": `${rpm} סל"ד`, "דירוג אנרגטי": cls, "מנוע": inverter ? "אינוורטר" : "רגיל", "רמת רעש בסחיטה": `${inverter ? 71 : 77} dB`, "תוכנית אדים": model.includes("Steam") || kg >= 10 ? "כן" : "לא", "חיבור WiFi": brand === "Kaisen" ? "כן" : "לא", "מידות (ר×ג×ע)": `60×85×${slim ? 45 : kg >= 10 ? 64 : 57} ס"מ`, "משקל": `${Math.round(60 + kg * 2)} ק"ג` },
    dims: { w: 60, h: 85, d: slim ? 45 : kg >= 10 ? 64 : 57 },
    energyKwh: Math.round(kg * (cls === "A" ? 17 : cls === "B" ? 20 : 24)),
    warrantyYears: inverter ? 3 : 2,
    warrantyNote: inverter ? "10 שנים על מנוע האינוורטר" : null,
    highlights: [inverter ? "מנוע אינוורטר שקט וחסכוני" : "תוכניות מהירות של 15 דקות", `סחיטה ${rpm} סל"ד`, kg >= 9 ? "מתאימה למשפחה גדולה" : kg <= 7 ? "מתאימה לזוג או למשפחה קטנה" : "מתאימה למשפחה של 3–5", slim ? "עומק 45 ס\"מ בלבד – לנישות צרות" : "הגנה מפני דליפות"],
    household: kg <= 6 ? [1, 2] : kg <= 7 ? [1, 3] : kg <= 8 ? [2, 4] : kg <= 9 ? [3, 5] : [4, 8],
    installFee: 0,
    bundleWith: "dryers",
    description: `מכונת כביסה פתח חזית בקיבולת ${kg} ק"ג עם ${rpm} סל"ד${inverter ? " ומנוע אינוורטר" : ""}.`,
  });
});
// ---------- dryers ----------
[["Volta", "HeatPump 8", 8, "A++", 2790, "משאבת חום"], ["Nordika", "HeatPump 9", 9, "A+++", 3290, "משאבת חום"], ["Sorell", "Vent 7", 7, "C", 1190, "מפלט אוויר"], ["Kaisen", "Condenser 8", 8, "B", 1790, "קונדנסור"], ["Arvo", "HeatPump 10", 10, "A++", 3690, "משאבת חום"]].forEach(([brand, model, kg, cls, price, tech], i) =>
  add({
    slug: `dr-${brand.toLowerCase()}-${kg}-${i}`, name: `מייבש כביסה ${brand} ${model} – ${kg} ק"ג ${tech}`, brand, category: "dryers", art: "dryer", price,
    specs: { "קיבולת": `${kg} ק"ג`, "טכנולוגיה": tech, "דירוג אנרגטי": cls, "צורך ניקוז": tech === "מפלט אוויר" ? "צינור פליטה לחלון" : "מיכל מים / ניקוז", "מידות (ר×ג×ע)": "60×85×60 ס\"מ" },
    dims: { w: 60, h: 85, d: 60 }, energyKwh: tech === "משאבת חום" ? 180 + kg * 8 : tech === "קונדנסור" ? 480 : 560,
    warrantyYears: tech === "משאבת חום" ? 3 : 2,
    highlights: [tech === "משאבת חום" ? "חוסך עד 50% חשמל לעומת מייבש רגיל" : "מחיר כניסה משתלם", "חיישן לחות שעוצר בזמן", "אפשר להעמיד מעל מכונת כביסה עם ערכת חיבור"],
    bundleWith: "washers", description: `מייבש ${tech} בקיבולת ${kg} ק"ג.`,
  })
);
// ---------- fridges ----------
[["Nordika", "FreshLine 350", 350, "fridge", "מקפיא תחתון", 2690, ["white", "inox"]], ["Volta", "Duo 420", 420, "fridge", "מקפיא תחתון", 3490, ["inox", "black"]], ["Volta", "Grand 4D 520", 520, "fridge4", "4 דלתות", 5690, ["inox", "black"]], ["Kaisen", "Family 4D 600", 600, "fridge4", "4 דלתות", 6990, ["inox", "black"]], ["Arvo", "Retro 300", 300, "fridge", "מקפיא עליון", 3290, ["cream", "red"]], ["Sorell", "Basic 280", 280, "fridge", "מקפיא עליון", 1790, ["white"]], ["Kaisen", "SideBySide 640", 640, "fridge4", "מקרר דלת-דלת", 5990, ["inox", "black"]], ["Nordika", "Shabbat Pro 500", 500, "fridge", "מקפיא תחתון", 4590, ["white", "inox"]]].forEach(([brand, model, l, art, type, price, colors], i) =>
  add({
    slug: `fr-${brand.toLowerCase()}-${l}-${i}`, name: `מקרר ${brand} ${model} – ${l} ליטר ${type}`, brand, category: "fridges", art, price, colors,
    specs: { "נפח כולל": `${l} ליטר`, "סוג": type, "No Frost": l >= 350 ? "כן" : "לא", "מצב שבת": model.includes("Shabbat") || l >= 500 ? "כן, באישור מכון צומת" : "לא", "מתקן מים וקרח": art === "fridge4" ? "כן" : "לא", "דירוג אנרגטי": l >= 500 ? "A" : "B", "מידות (ר×ג×ע)": `${art === "fridge4" ? 91 : 60}×${l >= 400 ? 186 : 172}×${art === "fridge4" ? 72 : 66} ס"מ` },
    dims: { w: art === "fridge4" ? 91 : 60, h: l >= 400 ? 186 : 172, d: art === "fridge4" ? 72 : 66 }, energyKwh: Math.round(180 + l * 0.42),
    warrantyYears: 3, warrantyNote: brand === "Volta" || brand === "Kaisen" ? "10 שנים על המדחס" : null,
    highlights: [l >= 500 ? "נפח ענק למשפחה גדולה" : "מתאים למטבח סטנדרטי", art === "fridge4" ? "4 תאים עם בקרת טמפרטורה נפרדת" : "מגירות ירקות עם שמירת לחות", model.includes("Shabbat") || l >= 500 ? "מצב שבת מאושר" : "שקט במיוחד"],
    household: l < 320 ? [1, 2] : l < 450 ? [2, 4] : [4, 8], description: `מקרר ${type} בנפח ${l} ליטר.`,
  })
);
// ---------- freezers ----------
[["Nordika", "Tower 6", 6, 2190], ["Sorell", "Tower 4", 4, 1290], ["Volta", "Tower 7 NoFrost", 7, 2890]].forEach(([brand, model, drawers, price], i) =>
  add({ slug: `fz-${brand.toLowerCase()}-${drawers}-${i}`, name: `מקפיא ${brand} ${model} – ${drawers} מגירות`, brand, category: "freezers", art: "freezer", price, specs: { "מגירות": drawers, "נפח": `${drawers * 38} ליטר`, "No Frost": model.includes("NoFrost") ? "כן" : "לא", "מצב שבת": "כן" }, dims: { w: 60, h: 85 + drawers * 15, d: 63 }, energyKwh: 160 + drawers * 22, warrantyYears: 2, highlights: ["מגירות שקופות", "התראה על דלת פתוחה"], description: `מקפיא עומד עם ${drawers} מגירות.` })
);
// ---------- dishwashers ----------
[["Nordika", "Clean 14", 14, 44, 2190, false], ["Volta", "Silent 15", 15, 39, 2990, false], ["Arvo", "Slim 10 (רוחב 45)", 10, 46, 1890, false], ["Kaisen", "Built-in 14", 14, 42, 2690, true], ["Sorell", "Basic 12", 12, 49, 1490, false]].forEach(([brand, model, sets, db, price, built], i) =>
  add({ slug: `dw-${brand.toLowerCase()}-${sets}-${i}`, name: `מדיח כלים ${brand} ${model} – ${sets} מערכות${built ? " אינטגרלי" : ""}`, brand, category: "dishwashers", art: "dishwasher", price, colors: built ? ["white"] : ["white", "inox"], specs: { "מערכות כלים": sets, "רמת רעש": `${db} dB`, "התקנה": built ? "אינטגרלי (בתוך ארון)" : "עומד", "מצב שבת": "כן", "רוחב": model.includes("45") ? "45 ס\"מ" : "60 ס\"מ" }, dims: { w: model.includes("45") ? 45 : 60, h: 85, d: 60 }, energyKwh: 180 + sets * 6, warrantyYears: 2, highlights: [db <= 42 ? "שקט מאוד – אפשר להפעיל בלילה" : "תוכנית חסכון במים", `${sets} מערכות כלים`, "מגש סכו\"ם עליון"], household: sets <= 10 ? [1, 3] : [3, 8], installFee: built ? 290 : 0, description: `מדיח ${sets} מערכות כלים.` })
);
// ---------- ovens ----------
[["Arvo", "Chef 72L", 72, 2490, true], ["Volta", "Pyro 71L", 71, 3890, true], ["Nordika", "Basic 65L", 65, 1590, false], ["Kaisen", "Steam 76L", 76, 4490, true]].forEach(([brand, model, l, price, pyro], i) =>
  add({ slug: `ov-${brand.toLowerCase()}-${l}-${i}`, name: `תנור בנוי ${brand} ${model}`, brand, category: "ovens", art: "oven", price, colors: ["inox", "black"], specs: { "נפח": `${l} ליטר`, "ניקוי עצמי": model.includes("Pyro") ? "פירוליטי" : "קטליטי", "תוכניות": pyro ? 12 : 8, "מצב שבת": "כן", "אדים": model.includes("Steam") ? "כן" : "לא" }, dims: { w: 60, h: 60, d: 57 }, energyKwh: 120, warrantyYears: 2, installFee: 250, highlights: ["מאוורר טורבו לאפייה אחידה", model.includes("Pyro") ? "ניקוי פירוליטי – בלי קרצופים" : "דלת קרה למגע", "מצב שבת"], bundleWith: "cooktops", description: `תנור בנוי ${l} ליטר.` })
);
// ---------- cooktops ----------
[["Arvo", "Induction 4", "אינדוקציה", 2290], ["Volta", "Gas 5 Inox", "גז", 1590], ["Kaisen", "Induction Flex", "אינדוקציה", 3190], ["Sorell", "Gas 4", "גז", 890]].forEach(([brand, model, type, price], i) =>
  add({ slug: `ck-${brand.toLowerCase()}-${i}`, name: `כיריים ${type} ${brand} ${model}`, brand, category: "cooktops", art: "cooktop", price, colors: ["black"], specs: { "סוג": type, "מבערים/אזורים": model.includes("5") ? 5 : 4, "רוחב": model.includes("5") ? "75 ס\"מ" : "60 ס\"מ", "מצב שבת": type === "אינדוקציה" ? "כן" : "—", "נדרש חיבור": type === "אינדוקציה" ? "חשמל תלת-פאזי או חד-פאזי 32A" : "גז" }, dims: { w: model.includes("5") ? 75 : 60, h: 6, d: 52 }, warrantyYears: 2, installFee: type === "גז" ? 350 : 250, highlights: [type === "אינדוקציה" ? "חימום מהיר ובטיחות ילדים" : "להבות חזקות לווק", "ניקוי קל"], bundleWith: "ovens", description: `כיריים ${type}.` })
);
// ---------- microwaves ----------
[["Sorell", "Micro 20", 20, 390], ["Nordika", "Grill 25", 25, 690], ["Kaisen", "Inverter 32", 32, 1190]].forEach(([brand, model, l, price], i) =>
  add({ slug: `mw-${brand.toLowerCase()}-${l}-${i}`, name: `מיקרוגל ${brand} ${model} – ${l} ליטר`, brand, category: "microwaves", art: "microwave", price, colors: ["white", "black"], specs: { "נפח": `${l} ליטר`, "גריל": l >= 25 ? "כן" : "לא", "אינוורטר": model.includes("Inverter") ? "כן" : "לא", "הספק": `${l >= 30 ? 1000 : 800}W` }, dims: { w: 48, h: 28, d: 38 }, warrantyYears: 1, highlights: ["הפשרה לפי משקל", "נעילת ילדים"], description: `מיקרוגל ${l} ליטר.` })
);
// ---------- AC ----------
[["Kaisen", "Wind 1", 1, 9000, 1990, 14], ["Volta", "Silent 1.25", 1.25, 12000, 2490, 18], ["Volta", "Silent 1.5", 1.5, 13500, 2890, 22], ["Nordika", "Pro 2", 2, 18000, 3690, 30], ["Sorell", "Basic 1", 1, 9000, 1590, 14], ["Kaisen", "Wind 2.5", 2.5, 22000, 4490, 38], ["Arvo", "Mini-Central 3.5", 3.5, 31000, 8990, 60]].forEach(([brand, model, hp, btu, price, m2], i) =>
  add({ slug: `ac-${brand.toLowerCase()}-${String(hp).replace(".", "")}-${i}`, name: `מזגן ${hp >= 3 ? "מיני מרכזי" : "עילי"} ${brand} ${model} – ${hp} כ"ס אינוורטר`, brand, category: "ac", art: "ac", price, specs: { "הספק": `${hp} כ"ס`, "תפוקת קירור": `${btu.toLocaleString("en-US")} BTU`, "מתאים לחדר": `עד ${m2} מ"ר`, "דירוג אנרגטי": hp >= 2 ? "A" : "A+", "WiFi": brand === "Kaisen" || brand === "Volta" ? "כן" : "לא", "מצב שבת": "כן", "רמת רעש יחידה פנימית": `${hp >= 2 ? 36 : 22} dB` }, dims: { w: hp >= 3 ? 120 : 85 + hp * 8, h: 30, d: 22 }, energyKwh: Math.round(btu * 0.055), warrantyYears: 3, warrantyNote: "5 שנים על המדחס", installFee: hp >= 3 ? 2400 : 450, roomM2: m2, highlights: [`מתאים לחדר עד ${m2} מ"ר`, "אינוורטר חסכוני ושקט", hp >= 2 ? "מתאים לסלון" : "מתאים לחדר שינה"], description: `מזגן ${hp} כ"ס לחדר עד ${m2} מ"ר.` })
);
// ---------- TV ----------
[["Kaisen", "Q50", 50, "QLED", 1890], ["Kaisen", "Q55", 55, "QLED", 2490], ["Kaisen", "Q65", 65, "QLED", 3590], ["Lumeo", "OLED 55", 55, "OLED", 4990], ["Lumeo", "OLED 65", 65, "OLED", 6990], ["Lumeo", "OLED 77", 77, "OLED", 10990], ["Nordika", "Smart 43", 43, "LED", 1190], ["Sorell", "Smart 32", 32, "LED", 690], ["Volta", "MiniLED 75", 75, "Mini LED", 6490], ["Volta", "MiniLED 85", 85, "Mini LED", 8990]].forEach(([brand, model, inch, panel, price], i) =>
  add({ slug: `tv-${brand.toLowerCase()}-${inch}-${i}`, name: `טלוויזיה חכמה ${brand} ${model} – ${inch} אינץ' ${panel} ${inch >= 43 ? "4K" : "HD"}`, brand, category: "tv", art: "tv", inch, price, colors: ["black"], specs: { "גודל מסך": `${inch} אינץ'`, "סוג פאנל": panel, "רזולוציה": inch >= 43 ? "4K UHD" : "HD", "קצב רענון": panel === "OLED" || panel === "Mini LED" ? "120Hz" : "60Hz", "HDR": inch >= 50 ? "Dolby Vision, HDR10+" : "HDR10", "מערכת הפעלה": brand === "Lumeo" ? "webOS" : "Google TV", "משקל עם רגל": `${Math.round(inch * inch * 0.0045 + 3)} ק"ג`, "VESA": inch >= 50 ? "300×300" : "200×200" }, dims: { w: Math.round(inch * 2.21), h: Math.round(inch * 1.25 + 6), d: 7 }, energyKwh: Math.round(inch * 1.9), warrantyYears: brand === "Sorell" ? 1 : 3, warrantyNote: "האחריות אינה כוללת שבר מסך", installFee: 290, highlights: [`${panel} – ${panel === "OLED" ? "שחור מושלם וזוויות צפייה רחבות" : panel === "Mini LED" ? "בהירות גבוהה לסלון מואר" : "תמונה חדה במחיר משתלם"}`, inch >= 55 ? "מעולה לספורט וסרטים" : "מתאים לחדר שינה/מטבח", "אפליקציות סטרימינג מובנות"], bundleWith: "audio", description: `טלוויזיה ${inch} אינץ' ${panel}.` })
);
// ---------- audio ----------
[["Lumeo", "Bar 3.1", 1490], ["Kaisen", "Bar 5.1 Atmos", 2690], ["Sorell", "Bar 2.0", 490]].forEach(([brand, model, price], i) =>
  add({ slug: `au-${brand.toLowerCase()}-${i}`, name: `מקרן קול ${brand} ${model}`, brand, category: "audio", art: "soundbar", price, colors: ["black"], specs: { "ערוצים": model.split(" ")[1], "סאב־וופר": model.includes("2.0") ? "לא" : "אלחוטי", "Dolby Atmos": model.includes("Atmos") ? "כן" : "לא", "חיבורים": "HDMI eARC, אופטי, Bluetooth" }, warrantyYears: 2, highlights: ["דיבור ברור בסרטים", "חיבור בכבל אחד לטלוויזיה"], bundleWith: "tv", description: `מקרן קול ${model}.` })
);
// ---------- vacuums ----------
[["Kaisen", "RoboMop S8", "robot", 2290, "רובוטי שואב ושוטף"], ["Nordika", "RoboClean 5", "robot", 1190, "רובוטי"], ["Volta", "Stick V12", "stickvac", 1890, "אלחוטי"], ["Sorell", "Stick Lite", "stickvac", 690, "אלחוטי"], ["Arvo", "RoboMop Ultra", "robot", 3990, "רובוטי עם תחנת ריקון"]].forEach(([brand, model, art, price, type], i) =>
  add({ slug: `vc-${brand.toLowerCase()}-${i}`, name: `שואב אבק ${type} ${brand} ${model}`, brand, category: "vacuums", art, price, colors: art === "robot" ? ["white", "black"] : ["graphite"], specs: { "סוג": type, "זמן עבודה": `${art === "robot" ? 150 : 50} דק'`, "שטיפה": model.includes("Mop") ? "כן" : "לא", "מיפוי לייזר": price > 1500 && art === "robot" ? "כן" : "לא", "מתאים לבעלי חיים": price > 1500 ? "כן" : "חלקית" }, warrantyYears: 2, highlights: [art === "robot" ? "מנקה לבד לפי לוח זמנים" : "קל ונוח – 1.5 ק\"ג", price > 1500 ? "מעולה לשיער של חיות" : "מחיר משתלם"], description: `שואב ${type}.` })
);
// ---------- coffee ----------
[["Arvo", "Barista Pro", 2490, "אוטומטית עם מטחנה"], ["Nordika", "Capsule One", 390, "קפסולות"], ["Volta", "Espresso Manual", 1290, "ידנית"]].forEach(([brand, model, price, type], i) =>
  add({ slug: `cf-${brand.toLowerCase()}-${i}`, name: `מכונת קפה ${type} ${brand} ${model}`, brand, category: "coffee", art: "coffee", price, colors: ["black", "red", "inox"], specs: { "סוג": type, "לחץ": "19 בר", "מקציף חלב": price > 1000 ? "כן" : "לא", "מיכל מים": `${price > 1000 ? 1.8 : 0.8} ליטר` }, warrantyYears: 2, highlights: [type, price > 1000 ? "קפה של בית קפה בבית" : "פשוטה ומהירה"], description: `מכונת קפה ${type}.` })
);
// ---------- small kitchen ----------
[["Sorell", "בלנדר PowerMix 1200W", 349], ["Arvo", "בלנדר Vacuum Pro", 1190], ["Nordika", "מעבד מזון Chef 1000", 790]].forEach(([brand, model, price], i) =>
  add({ slug: `sm-${brand.toLowerCase()}-${i}`, name: `${model} – ${brand}`, brand, category: "small", art: "blender", price, colors: ["black", "white", "red"], specs: { "הספק": model.match(/(\d{3,4})W/)?.[0] || "1000W", "נפח קנקן": "1.75 ליטר" }, warrantyYears: 1, highlights: ["להבי נירוסטה", "קל לניקוי"], description: model })
);

// Fictional demo reviews, clearly marked as such in the UI.
const REVIEW_BITS = {
  good: ["עובד מצוין, שקט ממה שציפיתי", "שווה כל שקל", "ההתקנה הייתה מהירה והמתקין היה אדיב", "איכות מעולה, ממליץ", "חסכוני וקל לתפעול", "הגיע מהר, עטוף היטב"],
  mixed: ["טוב, אבל ההוראות לא ברורות", "בסדר גמור למחיר", "קצת רועש בהתחלה, התרגלנו"],
};
const NAMES = ["מיכל כ.", "יוסי ב.", "נועה ל.", "אבי ש.", "רונית מ.", "עומר ג.", "סמאח ח.", "דימה ק.", "שירה א.", "אלון ר."];
for (const p of products) {
  const n = 2 + Math.floor(rnd() * 3);
  p.reviewSamples = Array.from({ length: n }, () => {
    const good = rnd() < 0.78;
    return { name: pick(NAMES), stars: good ? (rnd() < 0.6 ? 5 : 4) : 3, text: pick(good ? REVIEW_BITS.good : REVIEW_BITS.mixed), daysAgo: Math.floor(3 + rnd() * 200) };
  });
  // fields the shared search engine expects
  p.categoryName = CATEGORIES.find((c) => c.key === p.category).name;
  p.available = true;
  p.currency = "ILS";
}

// A few products out of stock online to show "notify me" / branch pickup.
products.filter((_, i) => i % 17 === 5).forEach((p) => (p.online = 0));

export const PRODUCTS = products;

export const INFO_PAGES = [
  { key: "warranty", title: "אחריות ושירות", text: "כל המוצרים באתר נמכרים עם אחריות יבואן רשמי, ומשך האחריות מופיע בדף כל מוצר. מכונות כביסה ומייבשים: 2–3 שנים לפי הדגם, ובדגמי אינוורטר של Nordika 10 שנים על המנוע. מקררים: 3 שנים, ובדגמי Volta ו-Kaisen 10 שנים על המדחס. מזגנים: 3 שנים ו-5 שנים על המדחס, בתנאי שההתקנה בוצעה על ידי מתקין מוסמך. טלוויזיות: 3 שנים לרוב הדגמים, ושנה לדגמי Sorell. האחריות אינה כוללת שבר מסך. ניתן לרכוש הרחבת אחריות ל-5 שנים ב-10% ממחיר המוצר. מוצר מיבוא מקביל אינו נמכר באתר. פתיחת קריאת שירות: 03-555-0199, א'-ה' 8:00–18:00." },
  { key: "shipping", title: "משלוחים והתקנה", text: "משלוח חינם לכל הארץ בהזמנה מעל 1,500 ₪, ומתחת לזה 99 ₪. זמן אספקה: 2–5 ימי עסקים במרכז, ועד 7 ימים בפריפריה ובאילת. מוצרים גדולים כוללים הכנסה הביתה עד קומה 4 עם מעלית; בלי מעלית תוספת 50 ₪ לקומה. איסוף עצמי מהסניפים ללא עלות, לרוב באותו יום. התקנת מזגן עילי: 450 ₪ (כולל 3 מטר צנרת). התקנת תנור בנוי: 250 ₪. כיריים גז: 350 ₪. חיבור מכונת כביסה ומדיח עומד: חינם. פינוי מכשיר ישן: חינם בעת אספקת מכשיר חדש, בהתאם לחוק המחזור." },
  { key: "returns", title: "החזרות וביטול עסקה", text: "ניתן לבטל עסקה תוך 14 יום מקבלת המוצר. מוצר שלא נפתח: החזר מלא פחות דמי ביטול של 5% או 100 ₪, הנמוך מביניהם. מוצר גדול שהותקן: ניתן להחזיר רק במקרה של פגם. אזרחים ותיקים, עולים חדשים ואנשים עם מוגבלות: ביטול תוך 4 חודשים בהזמנה טלפונית או מקוונת. ההחזר יבוצע לאמצעי התשלום המקורי תוך 14 יום." },
  { key: "payments", title: "תשלומים ומבצעים", text: "עד 36 תשלומים: עד 12 תשלומים ללא ריבית בכל כרטיס אשראי, ומ-13 עד 36 תשלומים בקרדיט. חברי מועדון וולטה בית מקבלים 5% הנחה נוספת על מוצרים שאינם במבצע. מבצע כביסה: קנו מכונת כביסה ומייבש יחד וקבלו 300 ₪ הנחה. מבצע מטבח: תנור + כיריים – 10% הנחה על הזול מביניהם." },
  { key: "tradein", title: "טרייד-אין ומחזור", text: "מחליפים מכשיר ישן? בטרייד-אין מקבלים זיכוי של עד 400 ₪ על מקרר, מכונת כביסה או מזגן ישן בעת קניית מכשיר חדש מאותה קטגוריה. המכשיר הישן נאסף בחינם בעת האספקה ונשלח למחזור לפי חוק." },
];

export const DEMO_ORDERS = {
  "10234": { status: "בדרך אליך", steps: ["התקבלה", "נארזה", "יצאה לשילוח", "בדרך אליך", "נמסרה"], current: 3, eta: "מחר בין 10:00 ל-14:00", items: "מכונת כביסה Nordika Inverter Pro 9" },
  "10235": { status: "ממתינה לתיאום התקנה", steps: ["התקבלה", "נארזה", "תיאום התקנה", "הותקנה"], current: 2, eta: "נציג יחזור אליך עד סוף היום", items: "מזגן Volta Silent 1.5" },
};
