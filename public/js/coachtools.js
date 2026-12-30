// Coach tools: the + menu in the message box, and the two small checks that live inside Coach:
//   "Check a message" (tone) and "Review an apology". Both call /api/message-check and show the answer as a card in the chat.
// "Upload a chat" is handled by chat.js (the file picker), the menu only opens it.
// Loaded before chat.js. chat.js calls CoachTools.active() / CoachTools.send() from sendMessage().
//
// In Practice and in Together the same tools are PRIVATE helpers: they look at what the person is about to send and offer better
// words. The result is a card only this person sees. It is never sent to the partner, the AI partner or the mediator, and never saved.
(function () {
  var TOOLS = {
    tone: {
      label: "Check a message",
      hint: "Paste the message you are about to send. I tell you how it may land.",
      placeholder: "Paste the message you want to send…",
      kick: "Message check",
      key: "tone",
    },
    apology: {
      label: "Review an apology",
      hint: "Paste your apology. I check it against what makes apologies work.",
      placeholder: "Paste your apology…",
      kick: "Apology review",
      key: "apology",
    },
  };
  var mode = null;
  var busy = false;
  // What differs between pages. Together sets its own values with CoachTools.setup().
  var host = {
    chatId: "chat",
    isPrivate: function () { return typeof currentMode !== "undefined" && currentMode === "practice"; },
    // what the other person said last, so the check knows what the message answers
    lastTheirs: function () { var all = document.querySelectorAll("#chat .partner-msg .msg-text"); var el = all[all.length - 1]; return el ? el.textContent : ""; },
    onClose: null,
  };
  var PRIV_PLACEHOLDER = { tone: "Write what you want to say…", apology: "Write your apology…" };
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>';
  var usage = null;

  // "5 of 8 checks left today" next to the tool chip, so the limit never comes as a surprise.
  function showLeft(u) {
    var el = $("tool-left");
    if (u) usage = u;
    if (!el || !usage) return;
    var left = Math.max(0, usage.limit - usage.used);
    el.hidden = false;
    el.classList.toggle("none", left === 0);
    var when = usage.period === "total" ? "in total" : "today";
    el.textContent = left === 0 ? (usage.shared ? "No messages left " : "No checks left ") + when : left + " of " + usage.limit + (usage.shared ? " messages left " : " checks left ") + when;
  }
  function loadLeft() {
    if (typeof authFetch !== "function") return;
    authFetch("/api/message-check").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && d.usage) showLeft(d.usage); }).catch(function () {});
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function closeMenu() {
    var m = $("tools-menu"), b = $("tools-btn");
    if (m) m.hidden = true;
    if (b) b.setAttribute("aria-expanded", "false");
  }

  function open(next) {
    if (!TOOLS[next]) return;
    mode = next;
    var t = TOOLS[next];
    var priv = host.isPrivate();
    var area = $("input-area");
    if (area) area.classList.add("tool-on");
    document.body.classList.add("tool-on");
    if ($("tool-chip-label")) $("tool-chip-label").textContent = t.label;
    if ($("tool-hint")) { $("tool-hint").textContent = t.hint; $("tool-hint").hidden = priv; }
    if ($("tool-priv")) $("tool-priv").hidden = !priv;
    if ($("tool-theirs")) $("tool-theirs").hidden = priv;
    var inp = $("input");
    if (inp) { inp.disabled = false; inp.placeholder = priv ? PRIV_PLACEHOLDER[next] : t.placeholder; inp.focus(); }
    closeMenu();
    showLeft();
    loadLeft();
    // the words are already in the box: check them right away
    if (priv && inp && inp.value.trim().length >= 3) { send(); return; }
    // a tool works without a conversation; the page may need the composer shown
    if (typeof showComposer === "function") showComposer(true);
  }

  function close() {
    mode = null;
    var area = $("input-area");
    if (area) area.classList.remove("tool-on");
    document.body.classList.remove("tool-on");
    var th = $("tool-theirs");
    if (th) th.classList.remove("open");
    var tt = $("tool-theirs-text");
    if (tt) tt.value = "";
    var inp = $("input");
    if (inp && typeof composerPlaceholder === "function") inp.placeholder = composerPlaceholder(typeof currentMode !== "undefined" ? currentMode : "coach");
    if (host.onClose) host.onClose();
  }

  function riskInfo(risk) {
    if (risk === "low") return { text: "Likely to land well", n: 1 };
    if (risk === "high") return { text: "Likely to escalate", n: 3 };
    return { text: "Could land badly", n: 2 };
  }

  function meter(n) {
    var h = "";
    for (var i = 1; i <= 3; i++) h += "<i" + (i <= n ? ' class="on"' : "") + "></i>";
    return '<span class="tr-meter" aria-hidden="true">' + h + "</span>";
  }

  function copy(txt, btn) {
    var done = function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, done); else done();
  }
  // Puts the chosen words into the message box. The person still reads them and sends them.
  function use(txt) {
    close();
    var inp = $("input");
    if (!inp) return;
    inp.value = txt;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.focus();
    try { inp.setSelectionRange(txt.length, txt.length); } catch (e) {}
  }
  // The help was for one message: once it is used or sent, its card goes away. A reading of an uploaded chat stays.
  function sent() { document.querySelectorAll(".tr.priv:not(.upload)").forEach(function (c) { c.remove(); }); }
  function verHtml(v, i, priv) {
    return '<div class="tr-ver"><span class="lab">' + esc(v.label) + "</span><p data-no-i18n>" + esc(v.text) + "</p>" +
      (priv ? '<button type="button" class="use" data-use="' + i + '">Use this</button>' : "") + '<button type="button" data-copy="' + i + '">Copy</button></div>';
  }
  function wireVersions(card, versions) {
    card.querySelectorAll("[data-copy]").forEach(function (b) { b.addEventListener("click", function () { copy((versions[Number(b.dataset.copy)] || {}).text || "", b); }); });
    card.querySelectorAll("[data-use]").forEach(function (b) { b.addEventListener("click", function () { use((versions[Number(b.dataset.use)] || {}).text || ""); sent(); }); });
    var hide = card.querySelector('[data-act="hide"]');
    if (hide) hide.addEventListener("click", function () { card.remove(); });
  }
  var PRIV_LINE = '<p class="tr-priv">' + LOCK + "<span>Only you see this</span></p>";
  var HIDE = '<div class="tr-foot"><button type="button" data-act="hide">Hide</button></div>';

  function renderResult(card, d, t, draft, saved) {
    var priv = card.classList.contains("priv");
    var r = riskInfo(d.risk);
    var h = (priv ? PRIV_LINE : "") + '<div class="tr-head"><span class="tr-kick">' + esc(t.kick) + '</span><span class="tr-tag ' + esc(d.risk) + '">' + meter(r.n) + esc(r.text) + "</span></div>";
    h += '<p class="tr-draft" data-no-i18n>' + esc(draft) + "</p>";
    h += '<p class="tr-read" data-no-i18n>' + esc(d.read) + "</p>";
    if (d.subtext) h += '<p class="tr-sub"><b>They may hear:</b> \u201C' + esc(d.subtext) + "\u201D</p>";
    // A message that is already fine: say so first, other wordings are only an option.
    var fine = d.risk === "low" && !(d.checks || []).some(function (c) { return !c.ok; });
    if (fine) h += '<div class="tr-fine"><b>Good to send as it is</b>' + (priv ? "" : '<button type="button" data-copyown="1">Copy</button>') + '</div><details class="tr-why"><summary><span>Other ways to say it</span></summary>';
    h += '<div class="tr-vers">' + (d.versions || []).map(function (v, i) { return verHtml(v, i, priv); }).join("") + "</div>";
    if (fine) h += "</details>";
    // Everything else is one tap away. What the checks already say is not repeated as a flag.
    var bad = (d.checks || []).filter(function (c) { return !c.ok; });
    var good = (d.checks || []).filter(function (c) { return c.ok; });
    var why = "";
    if (bad.length) why += '<ul class="tr-checks" data-no-i18n>' + bad.map(function (c) { return '<li class="no"><span class="m">\u2715</span><span>' + esc(c.label) + (c.note ? "<small>" + esc(c.note) + "</small>" : "") + "</span></li>"; }).join("") + "</ul>";
    else if (d.flags && d.flags.length) why += '<ul class="tr-flags" data-no-i18n>' + d.flags.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>";
    if (good.length) why += '<ul class="tr-checks" data-no-i18n>' + good.map(function (c) { return '<li class="ok"><span class="m">\u2713</span><span>' + esc(c.label) + "</span></li>"; }).join("") + "</ul>";
    var extra = "";
    if (d.reply) extra += "<div><b>They would probably answer</b><span data-no-i18n>" + esc(d.reply) + "</span></div>";
    if (d.tip) extra += "<div><b>Tip</b><span data-no-i18n>" + esc(d.tip) + "</span></div>";
    if (extra) why += '<div class="tr-extra">' + extra + "</div>";
    if (why) h += '<details class="tr-why"><summary><span>' + (d.checks && d.checks.length ? "See why" : "More") + "</span>" + (d.checks && d.checks.length ? '<span class="tr-score" data-no-i18n>' + good.length + "/" + d.checks.length + "</span>" : "") + "</summary>" + why + "</details>";
    if (priv) h += HIDE;
    else h += '<div class="tr-foot"><button type="button" data-act="again">Check another</button><button type="button" data-act="coach">Talk about this with Coach</button></div>';
    if (saved) h += '<p class="tr-saved">Saved in this chat. Coach knows you checked this.</p>';
    card.innerHTML = h;
    if (d.help && window.HelpCard) { var hc = HelpCard.build(d.help); if (hc) card.appendChild(hc); }
    var own = card.querySelector("[data-copyown]");
    if (own) own.addEventListener("click", function () { copy(draft, own); });
    wireVersions(card, d.versions || []);
    if (priv) return;
    card.querySelector('[data-act="again"]').addEventListener("click", function () {
      var m = (t && t.key) || mode || "tone";
      open(m);
      var inp = $("input"); if (inp) { inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.focus(); }
    });
    card.querySelector('[data-act="coach"]').addEventListener("click", function () {
      close();
      var inp = $("input");
      if (!inp) return;
      inp.value = "I want to talk about this message: \u201C" + draft.slice(0, 600) + "\u201D ";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.focus();
    });
  }

  async function send() {
    if (busy || !mode) return;
    var inp = $("input");
    var draft = (inp ? inp.value : "").trim();
    var t = TOOLS[mode];
    var priv = host.isPrivate();
    if (draft.length < 3) { if (typeof showComposerError === "function") showComposerError(mode === "apology" ? "Paste the apology you want to review." : "Paste the message you are thinking of sending."); return; }
    if (typeof freeDailyLimitReached === "function" && freeDailyLimitReached()) { if (typeof showDailyLimitUpgradeModal === "function") await showDailyLimitUpgradeModal(); return; }
    var theirs = priv ? String(host.lastTheirs() || "").slice(0, 1500) : ($("tool-theirs-text") || {}).value || "";
    var keepMode = mode;
    // The result is kept inside a Coach conversation, so there has to be one. Starting it closes the tool, so open it again after.
    if (!priv && typeof currentConversationId !== "undefined" && !currentConversationId && typeof startNewChat === "function") {
      busy = true;
      try { await startNewChat("coach"); } catch (e) {}
      busy = false;
      open(keepMode);
    }
    var chat = $(host.chatId);
    if (!chat) return;
    var empty = $("empty-state"); if (empty) empty.remove();
    var card = document.createElement("div");
    card.className = "tr" + (priv ? " priv" : "");
    card.innerHTML = (priv ? PRIV_LINE : "") + '<div class="tr-head"><span class="tr-kick">' + esc(t.kick) + '</span></div><p class="tr-draft">' + esc(draft) + '</p><div class="tr-busy" style="margin-top:14px"><span class="tr-spin"></span>Reading it carefully\u2026</div>';
    chat.appendChild(card);
    chat.scrollTop = chat.scrollHeight;
    busy = true;
    var sendBtn = $("send-btn"); if (sendBtn) sendBtn.disabled = true;
    var convId = !priv && typeof currentConversationId !== "undefined" && currentConvCtx && currentConvCtx.mode !== "practice" ? currentConversationId : null;
    try {
      var res = await authFetch("/api/message-check", { method: "POST", body: JSON.stringify({ draft: draft, theirMessage: theirs.trim() || undefined, mode: mode, conversationId: convId || undefined }) });
      var data = await safeJson(res);
      if (!res.ok) {
        if (data.usage) showLeft(data.usage);
        failCard(card, t.kick, data);
      } else {
        if (data.usage) showLeft(data.usage);
        renderResult(card, data, t, draft, !!data.message);
        if (data.message) {
          card.dataset.messageId = data.message.id;
          card.classList.add("tool-row");
          if (typeof onToolSaved === "function") onToolSaved(convId, data.message);
        }
        // In private the draft stays in the box: it can be sent as it is.
        if (inp && !priv) { inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); }
        if (typeof refreshPlanBadge === "function") refreshPlanBadge();
      }
    } catch (e) {
      card.innerHTML = '<div class="tr-head"><span class="tr-kick">' + esc(t.kick) + '</span></div><p class="tr-read">Couldn\u2019t check that right now. Please try again.</p>';
    }
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
    // Private: the tool closes by itself, so the next tap on Send really sends.
    if (priv) close(); else mode = keepMode;
    try { card.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) { chat.scrollTop = chat.scrollHeight; }
  }

  function failCard(card, kick, data) {
    card.innerHTML = (card.classList.contains("priv") ? PRIV_LINE : "") + '<div class="tr-head"><span class="tr-kick">' + esc(kick) + '</span></div><p class="tr-read">' + esc(data.error || "Couldn't check that right now. Please try again.") + "</p>" +
      (data.upgradeRequired ? '<div class="tr-foot"><button type="button" data-act="pro">Try Pro free</button></div>' : "");
    var pro = card.querySelector('[data-act="pro"]');
    if (pro) pro.addEventListener("click", function () { if (typeof startCheckout === "function") startCheckout("pro"); });
  }

  // "Upload a chat" in Practice and Together: a private reading of a real conversation, with words the person can use.
  // It goes to /api/read-it, which keeps neither the chat nor the pictures.
  async function readPrivate(files) {
    if (busy || !files || !files.length || !window.ChatFile) return;
    var complain = function (m) { if (typeof showComposerError === "function") showComposerError(m); };
    if (typeof freeDailyLimitReached === "function" && freeDailyLimitReached()) { if (typeof showDailyLimitUpgradeModal === "function") await showDailyLimitUpgradeModal(); return; }
    var r;
    try { r = await ChatFile.read(files, ((typeof getUser === "function" && getUser()) || {}).name); } catch (e) { complain("I couldn't open that file."); return; }
    if (r.error) { complain(r.error); return; }
    var body = { ask: "reply" };
    if (r.kind === "images") {
      var shots = await ChatFile.shrinkAll(r.files);
      if (!shots.length) { complain("Those pictures couldn't be opened."); return; }
      body.images = shots.map(function (s) { return { dataUrl: s.dataUrl }; });
    } else body.text = r.text;
    var chat = $(host.chatId);
    if (!chat) return;
    var card = document.createElement("div");
    card.className = "tr priv upload";
    var head = '<div class="tr-head"><span class="tr-kick">Your uploaded chat</span></div>';
    card.innerHTML = PRIV_LINE + head + '<div class="tr-busy" style="margin-top:14px"><span class="tr-spin"></span>Reading it carefully\u2026</div>';
    chat.appendChild(card);
    chat.scrollTop = chat.scrollHeight;
    busy = true;
    try {
      var res = await authFetch("/api/read-it", { method: "POST", body: JSON.stringify(body) });
      var d = await safeJson(res);
      if (!res.ok) failCard(card, "Your uploaded chat", d);
      else {
        var row = function (k, v, w) { return v ? "<div><b>" + k + "</b><span data-no-i18n>" + esc(v) + (w ? " \u00B7 " + esc(w) : "") + "</span></div>" : ""; };
        var h = PRIV_LINE + head + '<p class="tr-read" data-no-i18n>' + esc(d.headline) + "</p>";
        h += '<div class="tr-extra">' + row("What they likely need", d.theyNeed, d.theyNeedWhy) + row("What you can do", d.yourPart, d.yourPartWhy) + "</div>";
        h += '<div class="tr-vers">' + (d.replies || []).map(function (v, i) { return verHtml(v, i, true); }).join("") + "</div>";
        if (d.patternWhy) h += '<details class="tr-why"><summary><span>See why</span></summary><div class="tr-extra"><div><b data-no-i18n>' + esc(d.pattern || "") + "</b><span data-no-i18n>" + esc(d.patternWhy) + "</span></div></div></details>";
        card.innerHTML = h + HIDE;
        if (d.safety && window.HelpCard) { var hc = HelpCard.build("violence"); if (hc) card.appendChild(hc); }
        wireVersions(card, d.replies || []);
        if (typeof refreshPlanBadge === "function") refreshPlanBadge();
      }
    } catch (e) { failCard(card, "Your uploaded chat", {}); }
    busy = false;
    try { card.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) { chat.scrollTop = chat.scrollHeight; }
  }

  // A tool result that was saved in the conversation, drawn again when the chat is opened.
  function renderStored(msg) {
    var chat = $("chat");
    var t = TOOLS[msg.tool] || TOOLS.tone;
    var d = (msg.toolData && msg.toolData.result) || null;
    if (!chat || !d) return null;
    var card = document.createElement("div");
    card.className = "tr tool-row";
    card.dataset.messageId = msg.id;
    renderResult(card, d, t, (msg.toolData && msg.toolData.draft) || "", true);
    chat.appendChild(card);
    return card;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var btn = $("tools-btn"), menu = $("tools-menu");
    if (btn && menu) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var show = menu.hidden;
        menu.hidden = !show;
        btn.setAttribute("aria-expanded", String(show));
      });
      menu.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.tool) open(b.dataset.tool);
        closeMenu();
      });
      document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeMenu(); } });
    }
    var x = $("tool-chip-x");
    if (x) x.addEventListener("click", close);
    var tg = $("tool-theirs-toggle");
    if (tg) tg.addEventListener("click", function () {
      var th = $("tool-theirs"); th.classList.toggle("open");
      if (th.classList.contains("open")) { var t = $("tool-theirs-text"); if (t) t.focus(); }
    });
    // the cards on the empty screen
    document.addEventListener("click", function (e) {
      var c = e.target.closest && e.target.closest("[data-opentool]");
      if (c) { e.preventDefault(); open(c.dataset.opentool); }
    });
  });

  window.CoachTools = { setup: function (o) { Object.assign(host, o); }, isPrivate: function () { return host.isPrivate(); }, readPrivate: readPrivate, sent: sent, renderStored: renderStored, open: open, close: close, send: send, active: function () { return !!mode; } };
})();
