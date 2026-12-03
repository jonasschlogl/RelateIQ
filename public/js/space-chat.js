/* Chat: makes the coach's memory and presence visible, so it never feels like a blank chat box.
 *  - a "+" menu in the composer: Rehearse, Message check, After a fight, Daily check-in
 *  - inline cards under the coach's reply when a tool fits ("Want to rehearse this?")
 *  - "You & Sam" pill with a living mini orb; opens "what I remember" (private, from /api/memory)
 *  - an orb in the empty state, and an orb that "thinks" while a reply is being written
 *  - a quiet line under the latest reply: personalised from what the coach remembers
 * Pure add-on: if anything here fails, the chat itself still works. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = (window.RAI && window.RAI.esc) || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var mem = { total: 0, groups: [] };
  var partnerName = "";
  var LABELS = { openThreads: "Still open", patterns: "Patterns", facts: "About you", themes: "Themes", preferences: "You prefer" };

  function orbHtml(cls) {
    return '<span class="orb ' + (cls || "") + '" aria-hidden="true"><span class="orb-glow"></span><span class="orb-ripple"></span><span class="orb-core"><img src="logo-mark.svg" alt="" width="40" height="40"></span></span>';
  }

  function loadData() {
    if (typeof authFetch !== "function") return Promise.resolve();
    var a = authFetch("/api/memory").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    var b = authFetch("/api/partners").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return Promise.all([a, b]).then(function (res) {
      var m = res[0], p = res[1];
      if (Array.isArray(p) && p[0] && p[0].name) partnerName = String(p[0].name);
      var secs = (m && m.sections) || {};
      mem.groups = [];
      mem.total = 0;
      ["openThreads", "patterns", "facts", "themes", "preferences"].forEach(function (k) {
        var list = (secs[k] || []).filter(function (it) { return it && it.text; });
        if (list.length) { mem.groups.push({ k: k, items: list }); mem.total += list.length; }
      });
    });
  }

  // ---------- top bar: tabs + context pill
  function buildTopbar() {
    var bar = $(".chat-topbar");
    var acct = bar && $(".topbar-account", bar);
    if (!bar || !acct || $("#ctx-pill", bar)) return;

    var pill = document.createElement("button");
    pill.type = "button";
    pill.className = "ctx-pill";
    pill.id = "ctx-pill";
    pill.setAttribute("aria-haspopup", "dialog");
    pill.setAttribute("aria-expanded", "false");
    acct.insertBefore(pill, acct.firstChild);
    paintPill();
    pill.addEventListener("click", function (e) { e.stopPropagation(); togglePop(); });
    document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("#ctx-pop, #ctx-pill")) closePop(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closePop(); });

  }
  function paintPill() {
    var pill = $("#ctx-pill");
    if (!pill) return;
    var label = partnerName ? "You &amp; " + esc(partnerName) : "Your coach";
    var sub = mem.total ? mem.total + " remembered" : "Learning about you";
    pill.innerHTML = orbHtml("mini") + '<span class="ctx-pill-t"><b>' + label + "</b><small>" + sub + "</small></span>";
  }
  function togglePop() { var p = $("#ctx-pop"); if (p) closePop(); else openPop(); }
  function closePop() {
    var p = $("#ctx-pop");
    if (p) p.remove();
    var pill = $("#ctx-pill");
    if (pill) pill.setAttribute("aria-expanded", "false");
  }
  function openPop() {
    var pill = $("#ctx-pill");
    if (!pill) return;
    var pop = document.createElement("div");
    pop.id = "ctx-pop";
    pop.className = "ctx-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "What your coach remembers");
    var body;
    if (mem.total) {
      body = mem.groups.map(function (g) {
        return '<div class="cp-group"><h4>' + esc(LABELS[g.k]) + "</h4>" + g.items.slice(0, 4).map(function (it) { return "<p>" + esc(it.text) + "</p>"; }).join("") + "</div>";
      }).join("");
    } else {
      body = '<p class="cp-empty">Nothing yet. As you talk, your coach keeps a short private list here, so you never have to explain things twice.</p>';
    }
    pop.innerHTML =
      '<div class="cp-head">' + orbHtml("mini") + "<div><b>What I remember</b><small>Private to you. Never shown to " + esc(partnerName || "your partner") + ".</small></div></div>" +
      '<div class="cp-body">' + body + "</div>" +
      '<a class="cp-foot" href="my.html#memory">See or delete anything</a>';
    document.body.appendChild(pop);
    var r = pill.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 10) + "px";
    pop.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + "px";
    pill.setAttribute("aria-expanded", "true");
  }

  // ---------- "+" menu in the composer: every tool, one tap away, without leaving the conversation's context
  var TOOLS = [
    { id: "rehearse", t: "Rehearse a hard talk", s: "I play your partner. You try it out loud.", href: "chat.html?mode=practice", i: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" },
    { id: "message", t: "Check a message", s: "See how it may land before you send it.", href: "message.html", i: "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2zM8 9h8M8 13h5" },
    { id: "fight", t: "We just fought", s: "A calm plan for the next hour.", href: "sos.html", i: "M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" },
    { id: "checkin", t: "Daily check-in", s: "One rating, one question. Thirty seconds.", href: "dashboard.html#checkin-card", i: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2" },
  ];
  function icon(path) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>'; }
  function track(n, w) { try { if (window.RAI) window.RAI.track(n, w); } catch (e) { /* ignore */ } }

  function buildToolsMenu() {
    var row = $("#composer");
    if (!row || $("#tools-btn")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "tools-btn";
    btn.className = "tools-btn";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Bring in a tool");
    btn.title = "Bring in a tool";
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    row.insertBefore(btn, row.firstChild);
    btn.addEventListener("click", function (e) { e.stopPropagation(); if ($("#tools-pop")) closeTools(); else openTools(); });
    document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("#tools-pop, #tools-btn")) closeTools(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeTools(); });
  }
  function closeTools() {
    var p = $("#tools-pop");
    if (p) p.remove();
    var b = $("#tools-btn");
    if (b) { b.setAttribute("aria-expanded", "false"); b.classList.remove("is-open"); }
  }
  function openTools() {
    var area = $("#input-area");
    var btn = $("#tools-btn");
    if (!area || !btn) return;
    var pop = document.createElement("div");
    pop.id = "tools-pop";
    pop.className = "tools-pop";
    pop.setAttribute("role", "menu");
    var who = partnerName ? "Rehearse with " + esc(partnerName) : "Rehearse a hard talk";
    pop.innerHTML = '<p class="tp-title">Bring in a tool</p>' + TOOLS.map(function (t) {
      return '<a role="menuitem" class="tp-item" href="' + t.href + '" data-tool="' + t.id + '"><span class="tp-ico">' + icon(t.i) + '</span><span class="tp-txt"><b>' + (t.id === "rehearse" ? who : esc(t.t)) + "</b><small>" + esc(t.s) + "</small></span></a>";
    }).join("");
    pop.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-tool]"); if (a) track("tool_menu_click", a.getAttribute("data-tool")); });
    area.appendChild(pop);
    btn.setAttribute("aria-expanded", "true");
    btn.classList.add("is-open");
    track("tools_menu_open", "chat");
  }

  // ---------- inline cards: the right tool, at the moment it makes sense
  function dismissed() { try { return JSON.parse(sessionStorage.getItem("rai_tc_x") || "[]"); } catch (e) { return []; } }
  function dismiss(id) { try { var d = dismissed(); if (d.indexOf(id) === -1) d.push(id); sessionStorage.setItem("rai_tc_x", JSON.stringify(d)); } catch (e) { /* ignore */ } }
  function convoTitle() {
    try {
      if (typeof conversations !== "undefined" && typeof currentConversationId !== "undefined") {
        var c = conversations.find(function (x) { return x.id === currentConversationId; });
        if (c && c.title && c.title !== "New conversation") return c.title;
      }
    } catch (e) { /* ignore */ }
    return "";
  }
  function pickTools(userText, aiText) {
    var u = userText.toLowerCase(), a = aiText.toLowerCase(), out = [];
    var who = partnerName || "your partner";
    var fight = /\b(fight|fought|argu(e|ed|ment)|yell(ed|ing)?|shout(ed|ing)?|screamed|blew up|stormed|slammed|just now|an hour ago|tonight we)\b/.test(u);
    var talk = /(rehears|practi[sc]e|bring (it|this) up|raise (it|this)|have (this|that|the) (talk|conversation)|talk to (him|her|them)|talk with|tell (him|her|them)|confront|ask (him|her|them) (about|to))/.test(a);
    var msg = /\b(text(ed|ing)?|message|send|reply|respond|whatsapp|dm|email)\b/.test(u) && /\b(he|she|they|him|her|them)\b/.test(u + " " + (partnerName || "").toLowerCase());
    var title = convoTitle();
    if (fight) out.push({ id: "fight", t: "Just had a fight?", s: "A calm plan for the next hour, before anything else gets said.", go: "Open", href: "sos.html", i: TOOLS[2].i });
    if (talk) out.push({ id: "rehearse", t: "Want to rehearse this?", s: "I'll play " + who + ". You'll try the first sentence out loud and I'll tell you how it lands.", go: "Rehearse", href: "chat.html?mode=practice" + (title ? "&scenario=" + encodeURIComponent(title) : ""), i: TOOLS[0].i });
    if (msg) out.push({ id: "message", t: "Sending something?", s: "Paste it here first. I'll show how it may land, with calmer versions.", go: "Check it", href: "message.html", i: TOOLS[1].i });
    return out.slice(0, 2);
  }
  function ensureCards(chat, last, rows) {
    chat.querySelectorAll(".tool-cards").forEach(function (n) { if (n.closest(".message-row") !== last) n.remove(); });
    if (!last || last.dataset.cardsDone || $(".tool-cards", last)) return;
    if (chat.querySelector(".message-row.partner")) return;
    var bubble = $(".ai-msg", last);
    var text = bubble ? (bubble.innerText || "") : "";
    if (!bubble || text.length < 160 || last.classList.contains("is-thinking") || $(".is-thinking", last)) return;
    var users = chat.querySelectorAll(".message-row.user");
    if (!users.length) return;
    var userText = Array.prototype.slice.call(users, -3).map(function (r) { return r.innerText || ""; }).join(" \n ");
    var gone = dismissed();
    var list = pickTools(userText, text).filter(function (t) { return gone.indexOf(t.id) === -1; });
    last.dataset.cardsDone = "1";
    if (!list.length) return;
    var wrap = document.createElement("div");
    wrap.className = "tool-cards";
    wrap.innerHTML = list.map(function (t) {
      return '<div class="tool-card" data-tool="' + t.id + '"><span class="tc-ico">' + icon(t.i) + '</span><div class="tc-txt"><b>' + esc(t.t) + "</b><small>" + esc(t.s) + '</small></div><a class="tc-go" href="' + t.href + '">' + esc(t.go) + '</a><button type="button" class="tc-x" aria-label="Not now" title="Not now">\u00d7</button></div>';
    }).join("");
    wrap.addEventListener("click", function (e) {
      var card = e.target.closest && e.target.closest(".tool-card");
      if (!card) return;
      var id = card.getAttribute("data-tool");
      if (e.target.closest(".tc-go")) { track("tool_card_click", id); return; }
      if (e.target.closest(".tc-x")) { dismiss(id); track("tool_card_dismiss", id); card.remove(); if (!wrap.children.length) wrap.remove(); }
    });
    var note = $(".mem-note", last);
    if (note) last.insertBefore(wrap, note); else last.appendChild(wrap);
    list.forEach(function (t) { track("tool_card_view", t.id); });
    var nearBottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 320;
    if (nearBottom) chat.scrollTop = chat.scrollHeight;
  }

  // ---------- orb in the empty state, thinking state, note under the latest reply
  function decorateChat() {
    var chat = $("#chat");
    if (!chat) return;
    var empty = $(".empty-chat", chat);
    if (empty && !$(".orb", empty)) {
      var holder = document.createElement("div");
      holder.className = "empty-orb";
      holder.innerHTML = orbHtml("hero");
      empty.insertBefore(holder, empty.firstChild);
    }
    var mini = $("#ctx-pill .orb");
    if (mini) mini.classList.toggle("is-thinking", !!$(".is-thinking", chat));

    var rows = chat.querySelectorAll(".message-row.ai");
    chat.querySelectorAll(".mem-note").forEach(function (n) { if (n.closest(".message-row") !== rows[rows.length - 1]) n.remove(); });
    var last = rows[rows.length - 1];
    try { ensureCards(chat, last, rows); } catch (e) { console.error(e); }
    if (!last || !mem.total || $(".mem-note", last) || chat.querySelector(".message-row.partner")) return;
    var bubble = $(".ai-msg", last);
    if (!bubble || (bubble.innerText || "").length < 60 || last.classList.contains("is-thinking") || $(".is-thinking", last)) return;
    var note = document.createElement("button");
    note.type = "button";
    note.className = "mem-note";
    note.innerHTML = '<i></i>Personalised from ' + mem.total + " thing" + (mem.total === 1 ? "" : "s") + " I remember" + (partnerName ? " about you and " + esc(partnerName) : "");
    note.addEventListener("click", function (e) { e.stopPropagation(); openPop(); });
    last.appendChild(note);
  }

  document.addEventListener("DOMContentLoaded", function () {
    buildTopbar();
    buildToolsMenu();
    loadData().then(function () { paintPill(); decorateChat(); });
    var chat = $("#chat");
    if (chat && window.MutationObserver) {
      var t = null;
      new MutationObserver(function () { clearTimeout(t); t = setTimeout(decorateChat, 250); }).observe(chat, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    decorateChat();
  });
})();
