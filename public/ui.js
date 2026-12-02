// Shared helpers for the business portal and the owner console.
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const num = (n) => (n == null ? "—" : Number(n).toLocaleString("he-IL"));
export function ago(iso) {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "עכשיו";
  if (s < 3600) return `לפני ${Math.round(s / 60)} דק׳`;
  if (s < 86400) return `לפני ${Math.round(s / 3600)} שע׳`;
  if (s < 86400 * 30) return `לפני ${Math.round(s / 86400)} ימים`;
  return new Date(iso).toLocaleDateString("he-IL");
}
export const when = (iso) => (iso ? new Date(iso).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }) : "—");

export async function api(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { "content-type": "application/json", ...(opts.headers || {}) }, body: opts.body && typeof opts.body !== "string" ? JSON.stringify(opts.body) : opts.body, credentials: "same-origin" });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { const e = new Error(data.error || "צריך להתחבר"); e.auth = true; throw e; }
  if (!r.ok) throw new Error(data.error || `שגיאה ${r.status}`);
  return data;
}

export function toast(t) {
  const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}
export function copy(text) { navigator.clipboard?.writeText(text).then(() => toast("הועתק ✓"), () => toast("סמנו והעתיקו ידנית")); }

export const STATUS = { bot: ["הבוט עונה", "brand"], waiting: ["ממתין לנציג", "err"], agent: ["אצל נציג", "ok"], closed: ["סגור", ""] };
export const statusPill = (s) => { const [t, c] = STATUS[s] || [s, ""]; return `<span class="pill ${c}">${t}</span>`; };
export const LEVEL = { ok: ["תקין", "ok"], warn: ["דורש תשומת לב", "warn"], error: ["תקלה", "err"], info: ["לידיעה", "brand"] };
export const levelPill = (l) => (l ? `<span class="pill ${LEVEL[l]?.[1] || ""}"><span class="dot ${l}"></span>${LEVEL[l]?.[0] || l}</span>` : `<span class="pill">לא נבדק</span>`);

export function thread(conv) {
  return conv.messages.map((m) => `<div class="msg ${esc(m.role)}">${m.role === "agent" ? `<small>${esc(m.agent || "נציג")}</small>` : ""}${esc(m.text)}${m.products?.length ? `<div class="prods">🛍️ ${m.products.map((p) => esc(p.name)).join(" · ")}</div>` : ""}<small>${when(m.at)}</small></div>`).join("");
}

export function kpis(list) { return `<div class="grid kpis">${list.map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("")}</div>`; }
export function bars(items) {
  if (!items?.length) return `<div class="empty">עוד אין מספיק שיחות</div>`;
  const max = Math.max(...items.map((x) => x.count));
  return `<div class="bars">${items.map((x) => `<div class="bar"><span>${esc(x.word)}</span><i style="width:${Math.max(4, (100 * x.count) / max)}%"></i><span class="muted">${x.count}</span></div>`).join("")}</div>`;
}

export function loginScreen(root, { title, sub, fields, onSubmit }) {
  root.innerHTML = `<div class="login"><form><div class="orb"></div><h1>${esc(title)}</h1><p>${esc(sub)}</p>${fields.map((f) => `<label class="f"><span>${esc(f.label)}</span><input name="${f.name}" type="${f.type || "text"}" autocomplete="${f.ac || "off"}" required ${f.dir ? `dir="${f.dir}"` : ""}></label>`).join("")}<div class="err-t"></div><button class="btn" style="width:100%;justify-content:center">כניסה</button></form></div>`;
  const form = $("form", root);
  form.querySelector("input").focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    form.querySelector("button").disabled = true;
    try { await onSubmit(data); } catch (err) { $(".err-t", form).textContent = err.message; }
    form.querySelector("button").disabled = false;
  };
}

// sidebar + hash routing
export function shell(root, { title, sub, nav, who, onLogout }) {
  root.innerHTML = `<div class="app"><aside class="side"><div class="brand"><div class="orb"></div><div>${esc(title)}<small>${esc(sub)}</small></div></div><nav class="nav">${nav.map((n) => `<a href="#${n.id}" data-id="${n.id}">${n.icon} ${esc(n.label)}<span class="cnt" hidden></span></a>`).join("")}</nav><div class="grow"></div><div class="who">${who}<br><a href="#" id="logout">יציאה</a></div></aside><main class="main" id="view"></main></div>`;
  $("#logout", root).onclick = (e) => { e.preventDefault(); onLogout(); };
  root.addEventListener("click", (e) => { if (e.target.closest(".nav a")) $(".side", root).classList.remove("open"); if (e.target.closest(".menu-btn")) $(".side", root).classList.toggle("open"); });
  return { view: $("#view", root), mark(id) { root.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("on", a.dataset.id === id)); }, badge(id, n) { const c = root.querySelector(`.nav a[data-id="${id}"] .cnt`); if (c) { c.hidden = !n; c.textContent = n; } } };
}
export const topbar = (h, actions = "") => `<div class="top"><button class="btn ghost sm menu-btn" aria-label="תפריט">☰</button><h1>${h}</h1>${actions}</div>`;
