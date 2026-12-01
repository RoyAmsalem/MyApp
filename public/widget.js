/* ShopBot embeddable chat widget.
 * Usage on any site:
 *   <script src="https://YOUR-SERVER/widget.js" data-client="CLIENT_ID" defer></script>
 * Optional: data-color="#0a7cff" data-position="left|right" data-title="..." data-greeting="..."
 */
(function () {
  if (window.__shopbotLoaded) return;
  window.__shopbotLoaded = true;

  // Config comes from the <script data-*> attributes, or from window.ShopBotConfig
  // (used by the offline preview, where `local` answers instead of the server).
  var cfg = window.ShopBotConfig || {};
  var script = document.currentScript || document.querySelector('script[src*="widget.js"][data-client]');
  if (!script && !cfg.client) return;
  var attr = function (name) { return script && script.getAttribute ? script.getAttribute("data-" + name) : null; };
  var API = script && script.src ? new URL(script.src).origin : "";
  var CLIENT = cfg.client || attr("client");
  var LOCAL = typeof cfg.local === "function" ? cfg.local : null;
  var COLOR = cfg.color || attr("color") || "#0a66c2";
  var SIDE = (cfg.position || attr("position")) === "right" ? "right" : "left";
  var TITLE = cfg.title || attr("title") || "עוזר קניות חכם";
  var GREETING =
    cfg.greeting || attr("greeting") ||
    "היי! 👋 אני כאן כדי לעזור לך למצוא את המוצר המתאים. מה מחפשים היום?";
  var STORE_KEY = "shopbot:" + CLIENT;

  var history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(STORE_KEY) || "[]");
  } catch (e) {}
  function persist() {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-30)));
    } catch (e) {}
  }

  var host = document.createElement("div");
  host.style.cssText = "position:fixed;z-index:2147483000;bottom:0;" + SIDE + ":0;";
  document.body.appendChild(host);
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

  root.innerHTML =
    "<style>" +
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:Assistant,Rubik,Arial,sans-serif}" +
    "[hidden]{display:none!important}" +
    ".btn{position:fixed;bottom:20px;" + SIDE + ":20px;width:60px;height:60px;border-radius:50%;border:0;background:" + COLOR + ";color:#fff;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center}" +
    ".btn svg{width:28px;height:28px}" +
    ".panel{position:fixed;bottom:92px;" + SIDE + ":20px;width:380px;max-width:calc(100vw - 32px);height:560px;max-height:calc(100vh - 120px);background:#fff;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;direction:rtl}" +
    ".panel.open{display:flex}" +
    ".head{background:" + COLOR + ";color:#fff;padding:14px 16px;font-weight:700;font-size:16px;display:flex;justify-content:space-between;align-items:center}" +
    ".head button{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}" +
    ".head .tools{display:flex;gap:6px;align-items:center}" +
    ".head .spk{font-size:13px;border:1px solid rgba(255,255,255,.6);border-radius:14px;padding:3px 10px;font-weight:600}" +
    ".head .spk[aria-pressed=false]{opacity:.65}" +
    ".mic{border:1px solid #d0d5db;background:#fff;border-radius:50%;width:42px;height:42px;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#444;flex-shrink:0}" +
    ".mic.on{background:#e5484d;border-color:#e5484d;color:#fff}" +
    ".mic svg{width:20px;height:20px}" +
    ".msgs{flex:1;overflow-y:auto;padding:12px;background:#f5f7fa;display:flex;flex-direction:column;gap:8px}" +
    ".m{max-width:85%;padding:9px 12px;border-radius:14px;font-size:14.5px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word;color:#1a1a1a}" +
    ".u{align-self:flex-start;background:" + COLOR + ";color:#fff;border-bottom-right-radius:4px}" +
    ".a{align-self:flex-end;background:#fff;border:1px solid #e3e6ea;border-bottom-left-radius:4px}" +
    ".a a{color:" + COLOR + "}" +
    ".cards{align-self:stretch;display:flex;flex-direction:column;gap:6px}" +
    ".card{display:flex;gap:10px;background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:8px;text-decoration:none;color:#1a1a1a;align-items:center}" +
    ".card:hover{border-color:" + COLOR + "}" +
    ".card img{width:64px;height:64px;object-fit:contain;border-radius:8px;background:#fafafa;flex-shrink:0}" +
    ".card .n{font-size:13.5px;font-weight:600;line-height:1.35}" +
    ".card .p{font-size:15px;font-weight:700;color:" + COLOR + ";margin-top:3px}" +
    ".typing{align-self:flex-end;color:#888;font-size:13px;padding:4px 8px}" +
    "form{display:flex;gap:8px;padding:10px;border-top:1px solid #e3e6ea;background:#fff}" +
    "input{flex:1;border:1px solid #d0d5db;border-radius:22px;padding:10px 14px;font-size:15px;outline:none;direction:rtl}" +
    "input:focus{border-color:" + COLOR + "}" +
    "form button{border:0;background:" + COLOR + ";color:#fff;border-radius:22px;padding:0 16px;font-size:15px;cursor:pointer}" +
    "form button:disabled{opacity:.5}" +
    ".sugg{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-end}" +
    ".sugg button{border:1px solid " + COLOR + ";color:" + COLOR + ";background:#fff;border-radius:16px;padding:5px 11px;font-size:13px;cursor:pointer}" +
    ".foot{font-size:11px;color:#999;text-align:center;padding:0 0 6px;background:#fff}" +
    "</style>" +
    '<button class="btn" aria-label="פתח צ\'אט"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.5 3 2 6.9 2 11.7c0 2.4 1.1 4.6 3 6.2L4 22l4.6-2.3c1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg></button>' +
    '<div class="panel" role="dialog" aria-label="' + TITLE + '">' +
    '<div class="head"><span>' + TITLE + '</span><span class="tools"><button class="spk" type="button" aria-pressed="true" hidden>🔊 קול</button><button class="x" aria-label="סגור">×</button></span></div>' +
    '<div class="msgs"></div>' +
    '<form><button class="mic" type="button" aria-label="דברו במקום להקליד" hidden><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/></svg></button><input placeholder="כתבו כאן מה אתם מחפשים..." maxlength="500" /><button type="submit">שלח</button></form>' +
    '<div class="foot">התשובות נוצרות אוטומטית ועשויות להכיל טעויות</div>' +
    "</div>";

  var $ = function (s) { return root.querySelector(s); };
  var panel = $(".panel"), msgs = $(".msgs"), form = $("form"), input = $("input"), sendBtn = $("form button");

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function linkify(s) {
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">קישור</a>');
  }
  function addMsg(role, text) {
    var d = document.createElement("div");
    d.className = "m " + (role === "user" ? "u" : "a");
    d.innerHTML = role === "user" ? esc(text) : linkify(text);
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }
  function safeUrl(u) {
    try {
      var x = new URL(u, location.href);
      return x.protocol === "http:" || x.protocol === "https:" ? x.href : "#";
    } catch (e) { return "#"; }
  }
  function safeImg(u) {
    if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(u || "")) return u;
    try {
      var x = new URL(u, location.href);
      return x.protocol === "http:" || x.protocol === "https:" ? x.href : "";
    } catch (e) { return "#"; }
  }
  function addCards(products) {
    if (!products || !products.length) return;
    var wrap = document.createElement("div");
    wrap.className = "cards";
    products.forEach(function (p) {
      var a = document.createElement("a");
      a.className = "card";
      a.href = safeUrl(p.url);
      a.target = "_blank";
      a.rel = "noopener";
      var price = p.price != null ? "₪" + Number(p.price).toLocaleString("he-IL") : "";
      a.innerHTML =
        (safeImg(p.image) ? '<img src="' + esc(safeImg(p.image)) + '" alt="" loading="lazy">' : "") +
        '<div><div class="n">' + esc(p.name) + '</div><div class="p">' + price + "</div></div>";
      wrap.appendChild(a);
    });
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function render() {
    msgs.innerHTML = "";
    addMsg("assistant", GREETING);
    history.forEach(function (m) {
      addMsg(m.role, m.content);
      if (m.products) addCards(m.products);
    });
    if (!history.length && cfg.suggestions && cfg.suggestions.length) {
      var box = document.createElement("div");
      box.className = "sugg";
      cfg.suggestions.forEach(function (q) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = q;
        b.onclick = function () { box.remove(); input.value = q; form.requestSubmit ? form.requestSubmit() : form.onsubmit(new Event("submit")); };
        box.appendChild(b);
      });
      msgs.appendChild(box);
    }
  }

  $(".btn").onclick = function () {
    panel.classList.toggle("open");
    if (panel.classList.contains("open")) input.focus();
  };
  $(".x").onclick = function () { panel.classList.remove("open"); if (VOICE) VOICE.stopSpeaking(); };

  // Optional voice: cfg.voice = { available: Promise<{speak, listen}>, speak(text), stopSpeaking(),
  // listen({onPartial, onFinal, onEnd}) -> Promise, stopListening() }.
  var VOICE = cfg.voice || null;
  var speakOn = true;
  var spk = $(".spk"), mic = $(".mic"), listening = false;
  if (VOICE && VOICE.available) {
    VOICE.available.then(function (av) {
      if (av && av.speak) spk.hidden = false;
      if (av && av.listen) mic.hidden = false;
    });
  }
  spk.onclick = function () {
    speakOn = !speakOn;
    spk.setAttribute("aria-pressed", String(speakOn));
    spk.textContent = speakOn ? "🔊 קול" : "🔇 קול";
    if (!speakOn) VOICE.stopSpeaking();
  };
  mic.onclick = function () {
    if (listening) { VOICE.stopListening(); return; }
    VOICE.stopSpeaking();
    var base = input.value ? input.value + " " : "";
    listening = true;
    mic.classList.add("on");
    VOICE.listen({
      onPartial: function (t) { input.value = base + t; },
      onFinal: function (t) { base = base + t + " "; input.value = base; },
      onEnd: function () {
        listening = false;
        mic.classList.remove("on");
        if (input.value.trim()) form.requestSubmit ? form.requestSubmit() : form.onsubmit(new Event("submit"));
      },
    }).catch(function () {
      listening = false;
      mic.classList.remove("on");
      mic.hidden = true;
    });
  };

  form.onsubmit = function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || sendBtn.disabled) return;
    input.value = "";
    history.push({ role: "user", content: text });
    persist();
    addMsg("user", text);
    sendBtn.disabled = true;
    var typing = document.createElement("div");
    typing.className = "typing";
    typing.textContent = "מקליד...";
    msgs.appendChild(typing);
    msgs.scrollTop = msgs.scrollHeight;

    var outgoing = history.map(function (m) {
      // Send product names along so follow-up questions keep context.
      var c = m.content;
      if (m.products && m.products.length) c += "\n(מוצרים שהוצגו: " + m.products.map(function (p) { return p.name; }).join(", ") + ")";
      return { role: m.role, content: c };
    });
    var request = LOCAL
      ? new Promise(function (resolve) { setTimeout(function () { resolve(LOCAL(outgoing)); }, 450); })
      : fetch(API + "/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ client: CLIENT, messages: outgoing }),
        }).then(function (r) { return r.json(); });
    request
      .then(function (data) {
        typing.remove();
        var reply = data.text || data.error || "שגיאה, נסו שוב";
        history.push({ role: "assistant", content: reply, products: data.products || [] });
        persist();
        addMsg("assistant", reply);
        if (VOICE && speakOn && !spk.hidden && data.text) VOICE.speak(data.text);
        addCards(data.products);
      })
      .catch(function () {
        typing.remove();
        history.pop();
        addMsg("assistant", "אין חיבור כרגע, נסו שוב בעוד רגע.");
      })
      .finally(function () { sendBtn.disabled = false; input.focus(); });
  };

  render();
  if (cfg.open) panel.classList.add("open");
})();
