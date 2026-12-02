/* ShopBot chat widget – the only thing a store's customer ever sees.
 * On any site:  <script src="https://YOUR-SERVER/widget.js" data-client="BUSINESS_ID" defer></script>
 * Name, color, greeting and hand-off come from the business's settings in its portal.
 * Optional overrides: data-color, data-position="left|right", data-title, data-greeting.
 */
(function () {
  if (window.__shopbotLoaded) return;
  window.__shopbotLoaded = true;

  var cfg = window.ShopBotConfig || {}; // the offline preview passes { client, local(history) }
  var script = document.currentScript || document.querySelector('script[src*="widget.js"][data-client]');
  if (!script && !cfg.client) return;
  var attr = function (n) { return script && script.getAttribute ? script.getAttribute("data-" + n) : null; };
  var API = script && script.src ? new URL(script.src).origin : "";
  var CLIENT = cfg.client || attr("client");
  var LOCAL = typeof cfg.local === "function" ? cfg.local : null;
  var KEY = "shopbot:" + CLIENT;

  var state = { conv: null, n: 0, status: "bot", msgs: [] };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (saved && saved.msgs) state = saved; } catch (e) {}
  function persist() { try { state.msgs = state.msgs.slice(-60); sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function start(server) {
    if (server && server.active === false) return; // paused by the business
    var bot = (server && server.bot) || {};
    var COLOR = attr("color") || cfg.color || bot.color || "#4f46e5";
    var SIDE = (attr("position") || cfg.position || bot.position) === "right" ? "right" : "left";
    var NAME = bot.name || "נוי";
    var TITLE = attr("title") || cfg.title || NAME;
    var GREETING = attr("greeting") || cfg.greeting || bot.greeting || "היי! 👋 איך אפשר לעזור?";

    var host = document.createElement("div");
    host.style.cssText = "position:fixed;z-index:2147483000;bottom:0;" + SIDE + ":0;";
    document.body.appendChild(host);
    var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    root.innerHTML =
      "<style>" +
      ":host{all:initial}*{box-sizing:border-box;font-family:Rubik,Assistant,'Segoe UI',Arial,sans-serif}[hidden]{display:none!important}" +
      ".btn{position:fixed;bottom:20px;" + SIDE + ":20px;width:62px;height:62px;border-radius:50%;border:0;cursor:pointer;padding:0;background:radial-gradient(circle at 32% 28%,#fff8 0,#fff0 38%)," + COLOR + ";box-shadow:0 10px 28px " + COLOR + "66,0 2px 6px #0003;display:grid;place-items:center;transition:transform .2s}" +
      ".btn:hover{transform:scale(1.06)}.btn:focus-visible{outline:3px solid " + COLOR + "88;outline-offset:3px}" +
      ".eyes{display:flex;gap:9px}.eyes i{width:8px;height:12px;border-radius:6px;background:#fff;animation:blink 5s infinite}" +
      "@keyframes blink{0%,94%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}" +
      ".badge{position:absolute;top:-2px;" + (SIDE === "left" ? "right" : "left") + ":-2px;width:14px;height:14px;border-radius:50%;background:#ef4444;border:2px solid #fff}" +
      ".panel{position:fixed;bottom:94px;" + SIDE + ":20px;width:380px;max-width:calc(100vw - 32px);height:580px;max-height:calc(100vh - 120px);background:#fff;border-radius:20px;box-shadow:0 18px 50px #0003;display:none;flex-direction:column;overflow:hidden;direction:rtl;color:#111827}" +
      ".panel.open{display:flex;animation:up .22s ease-out}@keyframes up{from{opacity:0;transform:translateY(12px)}}" +
      "@media(max-width:480px){.panel{inset:0;width:auto;max-width:none;height:auto;max-height:none;border-radius:0}.panel.open~.btn{display:none}}" +
      ".head{background:" + COLOR + ";color:#fff;padding:14px 16px;display:flex;gap:10px;align-items:center}" +
      ".av{width:36px;height:36px;border-radius:50%;background:#ffffff33;display:grid;place-items:center;flex-shrink:0}.av .eyes{gap:6px}.av .eyes i{width:5px;height:8px}" +
      ".ttl{flex:1;min-width:0}.ttl b{display:block;font-size:15.5px}.ttl small{font-size:12px;opacity:.85}" +
      ".x{background:none;border:0;color:#fff;font-size:24px;cursor:pointer;line-height:1;width:34px;height:34px;border-radius:50%}.x:hover{background:#ffffff22}" +
      ".msgs{flex:1;overflow-y:auto;padding:14px;background:#f6f7fb;display:flex;flex-direction:column;gap:8px}" +
      ".m{max-width:86%;padding:9px 13px;border-radius:16px;font-size:14.5px;line-height:1.55;white-space:pre-wrap;word-wrap:break-word}" +
      ".u{align-self:flex-start;background:" + COLOR + ";color:#fff;border-bottom-right-radius:5px}" +
      ".a{align-self:flex-end;background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:5px}.a a{color:" + COLOR + "}" +
      ".h{align-self:flex-end;background:#ecfdf5;border:1px solid #a7f3d0;border-bottom-left-radius:5px}.h small{display:block;color:#047857;font-size:11.5px;font-weight:600;margin-bottom:2px}" +
      ".sys{align-self:center;font-size:12px;color:#6b7280;background:#eef0f4;border-radius:10px;padding:3px 10px}" +
      ".cards{align-self:stretch;display:flex;flex-direction:column;gap:6px}" +
      ".card{display:flex;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:8px;text-decoration:none;color:#111827;align-items:center}.card:hover{border-color:" + COLOR + "}" +
      ".card img{width:62px;height:62px;object-fit:contain;border-radius:10px;background:#fafafa;flex-shrink:0}" +
      ".card .n{font-size:13.5px;font-weight:600;line-height:1.35}.card .p{font-size:15px;font-weight:700;color:" + COLOR + ";margin-top:3px}" +
      ".typing{align-self:flex-end;display:flex;gap:4px;padding:10px 12px;background:#fff;border:1px solid #e5e7eb;border-radius:14px}.typing i{width:6px;height:6px;border-radius:50%;background:#9ca3af;animation:d 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}@keyframes d{50%{transform:translateY(-4px);opacity:.5}}" +
      ".rate{align-self:flex-end;display:flex;gap:4px}.rate button{border:1px solid #e5e7eb;background:#fff;border-radius:12px;padding:2px 8px;cursor:pointer;font-size:13px}.rate button[aria-pressed=true]{border-color:" + COLOR + ";background:" + COLOR + "18}" +
      "form{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb;background:#fff}" +
      "input{flex:1;border:1px solid #d1d5db;border-radius:22px;padding:11px 15px;font-size:15px;outline:none;direction:rtl;min-width:0}input:focus{border-color:" + COLOR + "}" +
      "form button{border:0;background:" + COLOR + ";color:#fff;border-radius:50%;width:44px;height:44px;cursor:pointer;display:grid;place-items:center;flex-shrink:0}form button:disabled{opacity:.45}form button svg{width:20px;height:20px}" +
      ".foot{font-size:11px;color:#9ca3af;text-align:center;padding:0 0 7px;background:#fff}" +
      "</style>" +
      '<div class="panel" role="dialog" aria-label="' + esc(TITLE) + '">' +
      '<div class="head"><div class="av"><span class="eyes"><i></i><i></i></span></div><div class="ttl"><b>' + esc(TITLE) + '</b><small class="sub">עונה מיד</small></div><button class="x" aria-label="סגירה">×</button></div>' +
      '<div class="msgs" aria-live="polite"></div>' +
      '<form><input placeholder="כתבו כאן…" maxlength="1000" aria-label="הודעה" /><button type="submit" aria-label="שליחה"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg></button></form>' +
      '<div class="foot">תשובות אוטומטיות של ' + esc(NAME) + ' · ייתכנו טעויות</div></div>' +
      '<button class="btn" aria-label="צ\'אט עם ' + esc(NAME) + '"><span class="eyes"><i></i><i></i></span><span class="badge" hidden></span></button>';

    var $ = function (s) { return root.querySelector(s); };
    var panel = $(".panel"), msgs = $(".msgs"), form = $("form"), input = $("input"), sendBtn = $("form button"), sub = $(".sub"), badge = $(".badge");

    function linkify(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">קישור</a>'); }
    function scroll() { msgs.scrollTop = msgs.scrollHeight; }
    function draw(m) {
      if (m.role === "system") { var s = document.createElement("div"); s.className = "sys"; s.textContent = m.text; msgs.appendChild(s); return; }
      var d = document.createElement("div");
      d.className = "m " + (m.role === "user" ? "u" : m.role === "agent" ? "h" : "a");
      d.innerHTML = m.role === "user" ? esc(m.text) : (m.role === "agent" ? "<small>נציג/ה מהצוות</small>" : "") + linkify(m.text);
      msgs.appendChild(d);
      if (m.products && m.products.length) cards(m.products);
    }
    function cards(products) {
      var w = document.createElement("div"); w.className = "cards";
      products.forEach(function (p) {
        var a = document.createElement("a"); a.className = "card"; a.href = safeUrl(p.url); a.target = "_blank"; a.rel = "noopener";
        var img = safeImg(p.image);
        a.innerHTML = (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : "") + '<div><div class="n">' + esc(p.name) + '</div><div class="p">' + (p.price != null ? "₪" + Number(p.price).toLocaleString("he-IL") : "") + "</div></div>";
        w.appendChild(a);
      });
      msgs.appendChild(w);
    }
    function add(m) { state.msgs.push(m); persist(); draw(m); scroll(); }
    function render() { msgs.innerHTML = ""; draw({ role: "assistant", text: GREETING }); state.msgs.forEach(draw); setSub(); scroll(); }
    function setSub() { sub.textContent = state.status === "waiting" ? "מעבירים לנציג/ה…" : state.status === "agent" ? "נציג/ה מהצוות בשיחה" : "עונה מיד"; }

    function rateRow() {
      if (!state.conv || LOCAL || root.querySelector(".rate")) return;
      var r = document.createElement("div"); r.className = "rate";
      r.innerHTML = '<button type="button" data-r="up" aria-label="עזר לי">👍</button><button type="button" data-r="down" aria-label="לא עזר">👎</button>';
      r.onclick = function (e) { var b = e.target.closest("button"); if (!b) return; r.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); post("/api/conv/" + state.conv + "/rate", { rating: b.dataset.r }); };
      msgs.appendChild(r);
    }
    function post(url, body) { return fetch(API + url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }); }

    // while a person from the store handles the chat, fetch their messages
    var pollT = null;
    function poll() {
      clearTimeout(pollT);
      if (LOCAL || !state.conv || (state.status !== "waiting" && state.status !== "agent")) return;
      fetch(API + "/api/conv/" + state.conv + "?since=" + state.n).then(function (r) { return r.json(); }).then(function (d) {
        (d.messages || []).forEach(function (m) { add({ role: m.role, text: m.text, products: m.products }); if (!panel.classList.contains("open")) badge.hidden = false; });
        if (typeof d.n === "number") state.n = d.n;
        if (d.status) state.status = d.status;
        persist(); setSub();
      }).catch(function () {}).then(function () { pollT = setTimeout(poll, panel.classList.contains("open") ? 3000 : 8000); });
    }

    $(".btn").onclick = function () { var open = panel.classList.toggle("open"); badge.hidden = true; if (open) { input.focus(); scroll(); } };
    $(".x").onclick = function () { panel.classList.remove("open"); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") panel.classList.remove("open"); });

    form.onsubmit = function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || sendBtn.disabled) return;
      input.value = "";
      add({ role: "user", text: text });
      var old = root.querySelector(".rate"); if (old) old.remove();
      var human = state.status === "waiting" || state.status === "agent";
      sendBtn.disabled = !human;
      var typing = null;
      if (!human) { typing = document.createElement("div"); typing.className = "typing"; typing.innerHTML = "<i></i><i></i><i></i>"; msgs.appendChild(typing); scroll(); }
      var req = LOCAL
        ? new Promise(function (res) { setTimeout(function () { res(LOCAL(state.msgs.filter(function (m) { return m.role === "user" || m.role === "assistant"; }).map(function (m) { return { role: m.role, content: m.text }; }))); }, 450); })
        : post("/api/chat", { client: CLIENT, conv: state.conv, text: text, page: location.href });
      req.then(function (d) {
        if (typing) typing.remove();
        if (d.conv) state.conv = d.conv;
        if (d.status) state.status = d.status;
        if (d.text) add({ role: "assistant", text: d.text, products: d.products || [] });
        else if (d.error) draw({ role: "assistant", text: d.error });
        if (typeof d.n === "number") state.n = d.n;
        persist(); setSub(); scroll();
        if (d.text && state.status === "bot") rateRow();
        poll();
      }).catch(function () {
        if (typing) typing.remove();
        draw({ role: "assistant", text: "אין חיבור כרגע, נסו שוב בעוד רגע." }); scroll();
      }).then(function () { sendBtn.disabled = false; input.focus(); });
    };

    render();
    poll();
    if (cfg.open) panel.classList.add("open");
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { try { var x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : "#"; } catch (e) { return "#"; } }
  function safeImg(u) { if (/^data:image\/(png|jpe?g|gif|webp)[;,]/i.test(u || "")) return u; try { var x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch (e) { return ""; } }

  if (LOCAL) start(null);
  else fetch(API + "/api/client/" + encodeURIComponent(CLIENT)).then(function (r) { return r.ok ? r.json() : null; }).then(function (s) { if (s) start(s); }).catch(function () {});
})();
