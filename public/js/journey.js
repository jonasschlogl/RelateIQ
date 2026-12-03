/* RelationshipAI journey layer: small, shared helpers that connect the tools to each other.
 * - dropdowns in the app navigation
 * - which tools a person has used in this visit (event "second_feature" = the key activation signal)
 * - "what next?" chips under the coach's last reply
 * - goal card on Insights / Review while there is not enough history yet
 * Loaded after shared.js on app pages. Everything here is optional: if it fails, the page still works. */
(function () {
  "use strict";

  var page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "");
  var params = new URLSearchParams(location.search);
  var LS = "rai_journey_v1";

  function read() {
    try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; }
  }
  function write(patch) {
    try {
      var s = read();
      Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete s[k]; else s[k] = patch[k]; });
      localStorage.setItem(LS, JSON.stringify(s));
    } catch (e) { /* storage may be blocked */ }
  }
  function track(name, where) {
    try { if (window.umami && window.umami.track) window.umami.track(name, where ? { where: where } : undefined); } catch (e) { /* ignore */ }
    try { if (typeof trackEvent === "function") trackEvent(name, where); } catch (e) { /* ignore */ }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  window.RAI = { read: read, write: write, track: track, esc: esc };

  // ---------------------------------------------------------------- feature usage in this visit
  var FEATURE = {
    chat: params.get("mode") === "practice" ? "practice" : "coach",
    message: "message", sos: "sos", daily: "daily", playbook: "playbook",
    insights: "insights", review: "review", share: "share", pack: "pack",
  }[page];
  if (FEATURE) {
    try {
      var used = JSON.parse(sessionStorage.getItem("rai_feat") || "[]");
      if (used.indexOf(FEATURE) === -1) {
        used.push(FEATURE);
        sessionStorage.setItem("rai_feat", JSON.stringify(used));
        if (used.length === 2) track("second_feature", FEATURE);
      }
    } catch (e) { /* ignore */ }
  }

  // "Message check" step of the first week: counted once the person actually runs a check.
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("#mc-go")) write({ mc: 1 });
  });

  document.addEventListener("DOMContentLoaded", function () {
    // ------------------------------------------------------------ nav dropdowns (Prepare, My progress)
    var dds = Array.prototype.slice.call(document.querySelectorAll(".nav-dd"));
    function closeAll(except) {
      dds.forEach(function (d) {
        if (d === except) return;
        d.classList.remove("open");
        var b = d.querySelector(".nav-more-btn");
        if (b) b.setAttribute("aria-expanded", "false");
      });
    }
    dds.forEach(function (dd) {
      var btn = dd.querySelector(".nav-more-btn");
      if (!btn) return;
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var open = !dd.classList.contains("open");
        closeAll(dd);
        dd.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
      });
      if (dd.classList.contains("has-current") && window.innerWidth <= 1060) {
        dd.classList.add("open");
        btn.setAttribute("aria-expanded", "true");
      }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest(".nav-dd")) closeAll(null);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeAll(null); });

    if (page === "chat") initNextSteps();
    if (page === "insights" || page === "review") initUnlockCard();
  });

  // ---------------------------------------------------------------- next steps under the coach's reply
  function initNextSteps() {
    var chat = document.getElementById("chat");
    if (!chat || !window.MutationObserver) return;
    var timer = null;

    function lastRow() {
      var rows = chat.querySelectorAll(".message-row");
      return rows.length ? rows[rows.length - 1] : null;
    }
    function currentTitle() {
      try {
        if (typeof conversations !== "undefined" && typeof currentConversationId !== "undefined") {
          var c = conversations.find(function (x) { return x.id === currentConversationId; });
          if (c && c.title && c.title !== "New conversation") return c.title;
        }
      } catch (e) { /* ignore */ }
      return "";
    }
    function ensure() {
      var row = lastRow();
      // coach conversations only (no partner roleplay), and only when the coach spoke last
      var isCoachReply = row && row.classList.contains("ai") && !chat.querySelector(".message-row.partner");
      chat.querySelectorAll(".next-steps").forEach(function (el) {
        if (!isCoachReply || el.closest(".message-row") !== row) el.remove();
      });
      if (!isCoachReply || row.querySelector(".next-steps")) return;
      var bubble = row.querySelector(".ai-msg");
      var text = row.dataset.rawText || (bubble ? bubble.innerText : "");
      if (!bubble || text.length < 160 || chat.querySelectorAll(".message-row.user").length < 1) return;
      var title = currentTitle();
      var practiceHref = "chat.html?mode=practice" + (title ? "&scenario=" + encodeURIComponent(title) : "");
      var wrap = document.createElement("div");
      wrap.className = "next-steps";
      wrap.innerHTML =
        '<span class="next-steps-label">What next?</span>' +
        '<a class="next-chip" href="' + practiceHref + '" data-step="practice">Rehearse this conversation</a>' +
        '<a class="next-chip" href="message.html" data-step="message">Check a message before you send it</a>';
      wrap.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("a[data-step]");
        if (a) track("next_step_click", a.dataset.step);
      });
      var nearBottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 260;
      bubble.appendChild(wrap);
      if (nearBottom) chat.scrollTop = chat.scrollHeight;
    }
    new MutationObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(ensure, 900);
    }).observe(chat, { childList: true, subtree: true, characterData: true });
    timer = setTimeout(ensure, 1400);
  }

  // ---------------------------------------------------------------- goal card instead of an empty page
  function initUnlockCard() {
    var NEED = 3;
    var host = document.querySelector(".summary-shell") || document.querySelector("main");
    if (!host || typeof authFetch !== "function") return;
    authFetch("/api/conversations")
      .then(function (r) { return r.json(); })
      .then(function (list) {
        if (!Array.isArray(list)) return;
        var n = list.filter(function (c) { return (c.mode || "coach") === "coach" && c.title && c.title !== "New conversation"; }).length;
        if (n >= NEED) return;
        var what = page === "insights" ? "Insights" : "Your monthly review";
        var why = page === "insights"
          ? "Patterns only show up once the coach has seen a few different situations."
          : "The review looks back over your chats and check-ins, so it needs a little history first.";
        var card = document.createElement("section");
        card.className = "unlock-card no-print";
        var dots = "";
        for (var i = 0; i < NEED; i++) dots += '<i class="' + (i < n ? "on" : "") + '"></i>';
        card.innerHTML =
          '<div class="unlock-dots" aria-hidden="true">' + dots + "</div>" +
          "<div><h2>" + esc(what) + " unlocks after " + NEED + " conversations</h2>" +
          "<p>" + esc(why) + " You have " + n + " of " + NEED + " so far.</p>" +
          '<a class="btn btn-gradient btn-sm" href="chat.html?new=1">Start a conversation</a></div>';
        var tabs = host.querySelector(".pb-tabs");
        if (tabs && tabs.parentNode === host) tabs.insertAdjacentElement("afterend", card);
        else host.insertBefore(card, host.firstChild);
        track("unlock_card_view", page);
      })
      .catch(function () { /* the page still works without it */ });
  }
})();
