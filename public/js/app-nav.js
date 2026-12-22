// The app menu, one place for every page: a light sidebar on desktop, a bottom tab bar on phones.
// Four places, same as the landing: Coach (chat, plus the three small tools), Practice, Together, Me.
// chat.html puts the conversation history into #v2-hist-slot (see its inline script).
(function () {
  if (window.V2_EMBED) return; // embedded pages (the rehearsal inside Practice) run without a menu
  var ICO = {
    coach: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    practice: '<path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3z"/><path d="M19 11a7 7 0 01-14 0M12 18v3"/>',
    together: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
    sos: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
    admin: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
  };
  var svg = function (k, size) {
    return '<svg class="v2-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"' + (size ? ' width="' + size + '" height="' + size + '"' : "") + ">" + ICO[k] + "</svg>";
  };
  var ITEMS = [
    ["coach", "chat.html", "Coach"],
    ["practice", "practice.html", "Practice"],
    ["together", "together.html", "Together"],
    ["me", "me.html", "Me"]
  ];
  var SECTION = {
    "chat.html": "coach", "read.html": "coach", "summary.html": "coach",
    "practice.html": "practice",
    "together.html": "together",
    "me.html": "me", "know.html": "me", "account.html": "me", "admin.html": "me"
  };
  var page = (location.pathname.split("/").pop() || "").toLowerCase();
  var current = SECTION[page] || "";

  // ---- bottom tab bar (phones) ----
  var tabs = ITEMS.map(function (it) {
    var on = it[0] === current;
    return '<a class="v2-tab' + (on ? " on" : "") + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : "") + ">" + svg(it[0]) + "<span>" + it[2] + "</span></a>";
  }).join("");
  var tabBar = '<nav class="v2-tabs no-print" aria-label="Main">' + tabs + "</nav>";

  // ---- desktop sidebar ----
  var links = ITEMS.map(function (it) {
    var on = it[0] === current;
    return '<a class="v2-si' + (on ? " on" : "") + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : "") + ">" + svg(it[0]) + "<span>" + it[2] + "</span></a>";
  }).join("");
  var side =
    '<aside class="v2-side no-print" id="v2-side">' +
    '<a class="v2-brand" href="chat.html"><img src="logo-tile.svg" alt="" width="36" height="36" /><span>Relationship<b>AI</b></span></a>' +
    '<nav class="v2-side-nav" aria-label="Main">' + links +
    '<a href="admin.html" id="nav-admin" class="v2-si" style="display:none">' + svg("admin") + "<span>Admin</span></a></nav>" +
    '<div class="v2-hist-slot" id="v2-hist-slot"></div>' +
    '<div class="v2-side-foot">' +
    '<a class="v2-si v2-help" href="help.html">' + svg("sos") + "<span>Need help now?</span></a>" +
    '<div class="v2-lang-slot"></div>' +
    "</div></aside>";

  document.body.classList.add("v2-app", "ui", "app-side");
  document.body.insertAdjacentHTML("afterbegin", side);
  document.body.insertAdjacentHTML("beforeend", tabBar);

  // ---- admin link ----
  try {
    if (localStorage.getItem("relateiq_token")) {
      var u = JSON.parse(localStorage.getItem("relateiq_user") || "null");
      if (u && u.isAdmin) { var a = document.getElementById("nav-admin"); if (a) a.style.display = ""; }
    }
  } catch (e) {}
})();
