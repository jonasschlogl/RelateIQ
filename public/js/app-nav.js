// The app menu, one place for every page: a cocoa sidebar on desktop, a bottom tab
// bar on phones. Five places only: Home, Coach, Read it, Prepare, Me. Everything
// else lives under Me. Chat sets window.V2_TABS_ONLY = true because it has its own
// sidebar with the conversation history.
(function () {
  var ICO = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    coach: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    read: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="M21 15l-5-5L5 21"/>',
    prep: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
    sos: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
    together: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
    admin: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
  };
  var svg = function (k, size) {
    return '<svg class="v2-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (size ? ' width="' + size + '" height="' + size + '"' : "") + ">" + ICO[k] + "</svg>";
  };
  var ITEMS = [
    ["home", "dashboard.html", "Home"],
    ["together", "together.html", "Together"],
    ["coach", "chat.html", "Coach"],
    ["read", "read.html", "Read it"],
    ["prep", "practice.html", "Prepare"],
    ["me", "me.html", "Me"]
  ];
  var SECTION = {
    "dashboard.html": "home",
    "together.html": "together",
    "chat.html": "coach",
    "read.html": "read", "message.html": "read",
    "practice.html": "prep", "prep.html": "prep",
    "me.html": "me", "wrapped.html": "me", "program.html": "me", "playbook.html": "me", "insights.html": "me",
    "know.html": "me", "daily.html": "me", "ask.html": "me", "share.html": "me", "review.html": "me",
    "summary.html": "me", "pack.html": "me", "invite.html": "me", "admin.html": "me"
  };
  var page = (location.pathname.split("/").pop() || "").toLowerCase();
  var current = SECTION[page] || "";
  var tabsOnly = !!window.V2_TABS_ONLY;

  // ---- bottom tab bar (phones) ----
  var TAB_KEYS = ["home", "coach", "together", "read", "me"];
  var tabs = TAB_KEYS.map(function (k) {
    var it = ITEMS.filter(function (x) { return x[0] === k; })[0];
    var on = it[0] === current;
    if (k === "together") {
      return '<a class="v2-tabc' + (on ? " on" : "") + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : "") + "><i>" + svg("together", 26) + "</i>" + it[2] + "</a>";
    }
    return '<a class="v2-tab' + (on ? " on" : "") + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : "") + ">" + svg(it[0]) + it[2] + "</a>";
  }).join("");
  var tabBar = '<nav class="v2-tabs no-print" aria-label="Main">' + tabs + "</nav>";

  // ---- desktop sidebar ----
  var links = ITEMS.map(function (it) {
    var on = it[0] === current;
    var label = it[0] === "read" ? "Read it for me" : it[2];
    return '<a class="v2-si' + (on ? " on" : "") + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : "") + ">" + svg(it[0]) + label + "</a>";
  }).join("");
  var side =
    '<aside class="v2-side no-print" id="v2-side">' +
    '<a class="v2-brand" href="dashboard.html"><img src="logo-mark.svg" alt="" width="34" height="34" /><span>Relationship<b>AI</b></span></a>' +
    '<nav class="v2-side-nav" aria-label="Main">' + links +
    '<a href="admin.html" id="nav-admin" class="v2-si" style="display:none">' + svg("admin") + "Admin</a></nav>" +
    '<div class="v2-side-foot">' +
    '<a class="v2-garden" href="me.html"><span class="v2-kick">Your garden</span><span id="v2-garden-line">Plant your first flower today.</span></a>' +
    '<a class="v2-si v2-help" href="help.html">' + svg("sos") + "Need help now?</a>" +
    '<div class="v2-lang-slot"></div>' +
    "</div></aside>";

  document.body.classList.add("v2-app");
  if (!tabsOnly) {
    document.body.classList.add("app-side");
    document.body.insertAdjacentHTML("afterbegin", side);
  }
  document.body.insertAdjacentHTML("beforeend", tabBar);

  // ---- small live bits: garden line, admin link ----
  function token() {
    try { return localStorage.getItem("relateiq_token"); } catch (e) { return null; }
  }
  var t = token();
  if (t) {
    var H = { Authorization: "Bearer " + t };
    fetch("/api/progress", { headers: H })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (p) {
        var el = document.getElementById("v2-garden-line");
        if (!p || !el) return;
        el.textContent = p.streak > 0 ? p.streak + (p.streak === 1 ? " day" : " days") + " in a row. Keep it growing." : "Plant your first flower today.";
      })
      .catch(function () {});
    try {
      var u = JSON.parse(localStorage.getItem("relateiq_user") || "null");
      if (u && u.isAdmin) { var a = document.getElementById("nav-admin"); if (a) a.style.display = ""; }
    } catch (e) {}
  }
})();
