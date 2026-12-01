// Product illustrations for the demo store: each category gets a recognisable
// SVG drawing, tinted by the selected colour, in three views (front, angle,
// detail). Returns data: URLs so the page needs no image files.
const BODY = {
  white: ["#f7f8fa", "#d9dee5", "#aab3bf"],
  inox: ["#dfe3e8", "#b8c0ca", "#7d8794"],
  black: ["#3a3f47", "#262a30", "#15181c"],
  graphite: ["#5b616b", "#454a52", "#2c3036"],
  red: ["#d9434b", "#b8323a", "#7e1f25"],
  cream: ["#f3ead9", "#ddd0b8", "#b5a688"],
};
export const COLOR_NAMES = { white: "לבן", inox: "נירוסטה", black: "שחור", graphite: "גרפיט", red: "אדום", cream: "קרם" };
export const COLOR_SWATCH = { white: "#f2f4f7", inox: "#c3cad3", black: "#2a2e34", graphite: "#50565f", red: "#c93a42", cream: "#eadfca" };

function shell(inner, bg, accent, view) {
  const tilt = view === "angle" ? `transform="translate(200 200) rotate(-8) skewY(4) translate(-200 -200)"` : "";
  const zoom = view === "detail" ? `transform="translate(200 120) scale(2.1) translate(-200 -120)"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#ffffff"/></linearGradient><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset=".5" stop-color="#ffffff" stop-opacity="0"/></linearGradient><radialGradient id="sh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="400" height="400" fill="url(#bg)"/><ellipse cx="200" cy="362" rx="130" ry="14" fill="url(#sh)"/><g ${tilt}${zoom}>${inner}</g><circle cx="356" cy="44" r="10" fill="${accent}" opacity=".9"/></svg>`;
}

const D = {
  washer(c, a) {
    return `<rect x="105" y="60" width="190" height="290" rx="16" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="105" y="60" width="190" height="56" rx="16" fill="${c[1]}"/><rect x="118" y="76" width="70" height="22" rx="5" fill="#1d2733"/><text x="153" y="92" font-size="13" text-anchor="middle" fill="#7fe0ff" font-family="monospace">1:25</text><circle cx="245" cy="88" r="14" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><circle cx="272" cy="88" r="5" fill="${a}"/><circle cx="200" cy="225" r="78" fill="${c[1]}" stroke="${c[2]}" stroke-width="4"/><circle cx="200" cy="225" r="60" fill="#2c3e50"/><circle cx="200" cy="225" r="60" fill="url(#gl)"/><path d="M150 240 q50 -30 100 0 v20 q-50 30 -100 0z" fill="#6fa8dc" opacity=".55"/>`;
  },
  dryer(c, a) {
    return `<rect x="105" y="60" width="190" height="290" rx="16" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="105" y="60" width="190" height="56" rx="16" fill="${c[1]}"/><rect x="120" y="78" width="110" height="18" rx="9" fill="${c[2]}" opacity=".5"/><circle cx="265" cy="88" r="13" fill="${a}"/><circle cx="200" cy="225" r="78" fill="${c[1]}" stroke="${c[2]}" stroke-width="4"/><circle cx="200" cy="225" r="60" fill="#3b4652"/><circle cx="200" cy="225" r="60" fill="url(#gl)"/><path d="M165 215 q15 -15 30 0 t30 0" stroke="#e9eef3" stroke-width="4" fill="none" opacity=".7"/><path d="M165 238 q15 -15 30 0 t30 0" stroke="#e9eef3" stroke-width="4" fill="none" opacity=".7"/>`;
  },
  fridge(c, a) {
    return `<rect x="120" y="30" width="160" height="320" rx="14" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><line x1="120" y1="230" x2="280" y2="230" stroke="${c[2]}" stroke-width="3"/><rect x="258" y="70" width="8" height="120" rx="4" fill="${c[2]}"/><rect x="258" y="250" width="8" height="80" rx="4" fill="${c[2]}"/><rect x="140" y="70" width="60" height="44" rx="6" fill="#1d2733"/><text x="170" y="98" font-size="16" text-anchor="middle" fill="#7fe0ff" font-family="monospace">4°</text><rect x="120" y="30" width="160" height="320" rx="14" fill="url(#gl)"/><circle cx="150" cy="140" r="5" fill="${a}"/>`;
  },
  fridge4(c, a) {
    return `<rect x="85" y="30" width="230" height="320" rx="14" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><line x1="200" y1="30" x2="200" y2="215" stroke="${c[2]}" stroke-width="3"/><line x1="85" y1="215" x2="315" y2="215" stroke="${c[2]}" stroke-width="3"/><line x1="200" y1="215" x2="200" y2="350" stroke="${c[2]}" stroke-width="3"/><rect x="186" y="80" width="6" height="100" rx="3" fill="${c[2]}"/><rect x="208" y="80" width="6" height="100" rx="3" fill="${c[2]}"/><rect x="105" y="70" width="60" height="70" rx="8" fill="#1d2733"/><rect x="118" y="85" width="34" height="40" rx="4" fill="#5b8db8"/><rect x="85" y="30" width="230" height="320" rx="14" fill="url(#gl)"/><circle cx="290" cy="60" r="5" fill="${a}"/>`;
  },
  freezer(c, a) {
    return `<rect x="125" y="60" width="150" height="290" rx="12" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/>${[0, 1, 2, 3].map((i) => `<rect x="140" y="${85 + i * 64}" width="120" height="50" rx="6" fill="${c[1]}" opacity=".8"/><rect x="180" y="${95 + i * 64}" width="40" height="6" rx="3" fill="${c[2]}"/>`).join("")}<text x="200" y="80" font-size="14" text-anchor="middle" fill="${a}" font-family="Arial">❄</text>`;
  },
  dishwasher(c, a) {
    return `<rect x="105" y="70" width="190" height="280" rx="12" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="105" y="70" width="190" height="44" rx="12" fill="${c[1]}"/><rect x="170" y="128" width="60" height="10" rx="5" fill="${c[2]}"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${130 + i * 35}" cy="92" r="6" fill="${i === 2 ? a : c[2]}"/>`).join("")}<rect x="105" y="70" width="190" height="280" rx="12" fill="url(#gl)"/>`;
  },
  oven(c, a) {
    return `<rect x="85" y="80" width="230" height="250" rx="12" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="85" y="80" width="230" height="50" rx="12" fill="${c[1]}"/><circle cx="120" cy="105" r="13" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><circle cx="280" cy="105" r="13" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="170" y="94" width="60" height="22" rx="4" fill="#1d2733"/><text x="200" y="110" font-size="13" text-anchor="middle" fill="#ffb067" font-family="monospace">180°</text><rect x="110" y="150" width="180" height="155" rx="10" fill="#2a2320"/><rect x="125" y="165" width="150" height="125" rx="6" fill="#ff9d4d" opacity=".25"/><rect x="110" y="150" width="180" height="155" rx="10" fill="url(#gl)"/><rect x="130" y="140" width="140" height="6" rx="3" fill="${c[2]}"/><circle cx="300" cy="320" r="4" fill="${a}"/>`;
  },
  cooktop(c, a) {
    return `<rect x="70" y="120" width="260" height="170" rx="14" fill="#16191d" stroke="${c[2]}" stroke-width="4"/>${[[140, 175, 34], [260, 175, 26], [140, 240, 24], [260, 240, 32]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#ff6a3d" stroke-width="3" opacity=".8"/><circle cx="${x}" cy="${y}" r="${r - 10}" fill="none" stroke="#ff6a3d" stroke-width="2" opacity=".4"/>`).join("")}<rect x="160" y="270" width="80" height="10" rx="5" fill="${a}" opacity=".8"/><rect x="70" y="120" width="260" height="170" rx="14" fill="url(#gl)"/>`;
  },
  ac(c, a) {
    return `<rect x="50" y="130" width="300" height="110" rx="40" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="80" y="205" width="240" height="18" rx="9" fill="${c[1]}"/>${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${95 + i * 40}" y1="208" x2="${105 + i * 40}" y2="220" stroke="${c[2]}" stroke-width="3"/>`).join("")}<rect x="250" y="155" width="50" height="20" rx="4" fill="#1d2733"/><text x="275" y="170" font-size="13" text-anchor="middle" fill="#7fe0ff" font-family="monospace">24°</text><circle cx="90" cy="165" r="5" fill="${a}"/><path d="M110 260 q15 20 0 40 M160 260 q15 20 0 40 M210 260 q15 20 0 40 M260 260 q15 20 0 40" stroke="#8cc8ff" stroke-width="3" fill="none" opacity=".6"/>`;
  },
  tv(c, a, p) {
    const size = p?.inch || 55;
    const w = Math.min(330, 180 + size * 1.8);
    const x = 200 - w / 2;
    const h = w * 0.58;
    return `<rect x="${x}" y="${190 - h / 2 - 20}" width="${w}" height="${h}" rx="8" fill="#0c0f14" stroke="${c[2]}" stroke-width="4"/><rect x="${x + 8}" y="${190 - h / 2 - 12}" width="${w - 16}" height="${h - 16}" rx="4" fill="url(#scr)"/><defs><linearGradient id="scr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3c72"/><stop offset=".55" stop-color="#2a5298"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><path d="M${x + 8} ${190 + h / 2 - 40} q${(w - 16) / 3} -50 ${(w - 16) / 2} -20 t${(w - 16) / 2} -30 v${50} h-${w - 16}z" fill="#0b1a33" opacity=".55"/><rect x="${x + 8}" y="${190 - h / 2 - 12}" width="${w - 16}" height="${h - 16}" rx="4" fill="url(#gl)"/><rect x="185" y="${190 + h / 2 - 20}" width="30" height="40" fill="${c[2]}"/><rect x="140" y="${190 + h / 2 + 18}" width="120" height="8" rx="4" fill="${c[2]}"/>`;
  },
  soundbar(c, a) {
    return `<rect x="40" y="180" width="320" height="50" rx="25" fill="${c[1]}" stroke="${c[2]}" stroke-width="3"/>${Array.from({ length: 30 }, (_, i) => `<circle cx="${70 + i * 9}" cy="205" r="2.2" fill="${c[2]}"/>`).join("")}<rect x="230" y="250" width="90" height="100" rx="14" fill="${c[1]}" stroke="${c[2]}" stroke-width="3"/><circle cx="275" cy="300" r="30" fill="${c[2]}"/><circle cx="275" cy="300" r="12" fill="${c[1]}"/><circle cx="345" cy="205" r="4" fill="${a}"/>`;
  },
  robot(c, a) {
    return `<ellipse cx="200" cy="250" rx="140" ry="62" fill="${c[2]}"/><ellipse cx="200" cy="230" rx="140" ry="62" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><ellipse cx="200" cy="210" rx="44" ry="20" fill="${c[1]}"/><circle cx="200" cy="208" r="9" fill="${a}"/><path d="M90 230 a110 48 0 0 0 220 0" stroke="${c[1]}" stroke-width="6" fill="none"/><ellipse cx="200" cy="230" rx="140" ry="62" fill="url(#gl)"/>`;
  },
  stickvac(c, a) {
    return `<rect x="190" y="40" width="20" height="230" rx="8" fill="${c[1]}"/><rect x="170" y="60" width="60" height="110" rx="24" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="182" y="80" width="36" height="60" rx="14" fill="${a}" opacity=".55"/><path d="M150 50 q-30 10 -10 60" stroke="${c[2]}" stroke-width="10" fill="none" stroke-linecap="round"/><rect x="120" y="270" width="160" height="40" rx="14" fill="${c[1]}" stroke="${c[2]}" stroke-width="3"/><rect x="130" y="300" width="140" height="6" rx="3" fill="${a}"/>`;
  },
  microwave(c, a) {
    return `<rect x="65" y="120" width="270" height="170" rx="14" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="85" y="140" width="170" height="130" rx="8" fill="#22262b"/><rect x="85" y="140" width="170" height="130" rx="8" fill="url(#gl)"/><rect x="268" y="140" width="52" height="24" rx="4" fill="#1d2733"/><text x="294" y="157" font-size="12" text-anchor="middle" fill="#7fe0ff" font-family="monospace">0:30</text>${[0, 1, 2].map((r) => [0, 1].map((k) => `<rect x="${272 + k * 24}" y="${176 + r * 22}" width="18" height="14" rx="3" fill="${c[1]}"/>`).join("")).join("")}<circle cx="294" cy="262" r="10" fill="${a}"/>`;
  },
  coffee(c, a) {
    return `<rect x="120" y="70" width="160" height="270" rx="18" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><rect x="135" y="90" width="130" height="40" rx="8" fill="#1d2733"/><text x="200" y="116" font-size="14" text-anchor="middle" fill="#ffd27f" font-family="Arial">☕ Espresso</text><rect x="150" y="150" width="100" height="26" rx="8" fill="${c[1]}"/><rect x="190" y="176" width="20" height="24" fill="${c[2]}"/><rect x="170" y="240" width="60" height="58" rx="8" fill="#f5efe6" stroke="#cbb89d" stroke-width="3"/><rect x="176" y="246" width="48" height="14" fill="#6b4226"/><rect x="135" y="300" width="130" height="14" rx="4" fill="${c[2]}"/><circle cx="250" cy="110" r="5" fill="${a}"/>`;
  },
  blender(c, a) {
    return `<path d="M150 70 h100 l-15 170 h-70z" fill="#dff3ff" stroke="#9bc7e0" stroke-width="3" opacity=".9"/><path d="M160 150 h80 l-8 90 h-64z" fill="${a}" opacity=".55"/><rect x="140" y="60" width="120" height="16" rx="6" fill="${c[2]}"/><rect x="135" y="240" width="130" height="100" rx="18" fill="${c[0]}" stroke="${c[2]}" stroke-width="3"/><circle cx="200" cy="290" r="18" fill="${c[1]}" stroke="${c[2]}" stroke-width="3"/>`;
  },
};

export function productArt(product, view = "front", color) {
  const col = BODY[color || product.colors?.[0] || "white"] || BODY.white;
  const drawer = D[product.art] || D.washer;
  const bg = { washer: "#e8f1fb", dryer: "#eceafb", fridge: "#e6f6f0", fridge4: "#e6f6f0", freezer: "#e7f3fa", dishwasher: "#fbf3e4", oven: "#fbece4", cooktop: "#f4ece8", ac: "#e5f3fb", tv: "#e9ecf3", soundbar: "#ecebf3", robot: "#eef3e8", stickvac: "#f3ecf6", microwave: "#f6efe6", coffee: "#f4ede4", blender: "#fbeef0" }[product.art] || "#eef1f5";
  const svg = shell(drawer(col, product.accent || "#0a66c2", product), bg, product.accent || "#0a66c2", view);
  return "data:image/svg+xml," + encodeURIComponent(svg);
}
