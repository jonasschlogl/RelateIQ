/* Chat: makes the coach's memory and presence visible, so it never feels like a blank chat box.
 *  - mode tabs in the top bar (Coach, Practice, Message check)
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
    if (!bar || !acct || $(".chat-tabs", bar)) return;

    var tabs = document.createElement("div");
    tabs.className = "chat-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.innerHTML =
      '<button type="button" role="tab" data-go="coach">Coach</button>' +
      '<button type="button" role="tab" data-go="practice">Practice</button>' +
      '<a role="tab" href="message.html">Message check</a>';
    bar.insertBefore(tabs, acct);
    tabs.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-go]");
      if (!b) return;
      var t = document.querySelector('.mode-tab[data-mode="' + b.getAttribute("data-go") + '"]');
      if (t) t.click();
      setTimeout(syncTabs, 60);
    });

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

    var side = $("#sidebar-tools");
    if (side && window.MutationObserver) new MutationObserver(syncTabs).observe(side, { attributes: true, subtree: true, attributeFilter: ["class"] });
    syncTabs();
  }
  function syncTabs() {
    var active = $('.mode-tab.active');
    var mode = active ? active.getAttribute("data-mode") : "coach";
    document.querySelectorAll(".chat-tabs [data-go]").forEach(function (b) {
      var on = b.getAttribute("data-go") === mode;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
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
      '<a class="cp-foot" href="dashboard.html#dash-settings">See or delete anything</a>';
    document.body.appendChild(pop);
    var r = pill.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 10) + "px";
    pop.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + "px";
    pill.setAttribute("aria-expanded", "true");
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
    loadData().then(function () { paintPill(); decorateChat(); });
    var chat = $("#chat");
    if (chat && window.MutationObserver) {
      var t = null;
      new MutationObserver(function () { clearTimeout(t); t = setTimeout(decorateChat, 250); }).observe(chat, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    decorateChat();
  });
})();
