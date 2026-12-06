// The app menu: the same dark left panel that Coach Chat has, on every other
// page of the app. One place to edit the menu for all those pages. Loaded as the
// first thing inside <body> so the panel is there before the page paints.
(function () {
  var ICO = {
    chat: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    program: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    prep: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
    practice: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
    message: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/><path d="M8 9h8M8 13h5"/>',
    fight: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
    playbook: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/><path d="M9 8h7M9 12h5"/>',
    focus: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    insights: '<path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/>',
    daily: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    share: '<path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>',
    review: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    know: '<path d="M12 3a6 6 0 00-6 6c0 2.2 1.2 3.2 2 4.3.6.8 1 1.6 1 2.7h6c0-1.1.4-1.9 1-2.7.8-1.1 2-2.1 2-4.3a6 6 0 00-6-6z"/><path d="M9 21h6"/>',
    ask: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
    admin: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  };
  var svg = function (k) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICO[k] + "</svg>";
  };

  var MAIN = [
    ["chat.html", "chat", "Coach Chat"],
    ["program.html", "program", "Your program"],
    ["prep.html", "prep", "Prepare a talk"],
    ["chat.html?mode=practice", "practice", "Partner Practice"],
    ["message.html", "message", "Message check"],
  ];
  var MORE = [
    ["sos.html", "fight", "After a fight"],
    ["playbook.html", "playbook", "Playbook"],
    ["playbook.html#focus-card", "focus", "Weekly focus and ideas"],
    ["insights.html", "insights", "Insights"],
    ["know.html", "know", "What your coach knows"],
    ["daily.html", "daily", "Daily check-in and question"],
    ["ask.html", "ask", "Ask your partner"],
    ["share.html", "share", "Share with your partner"],
    ["review.html", "review", "Monthly review and your year"],
  ];

  var page = (location.pathname.split("/").pop() || "").toLowerCase();
  var isCurrent = function (href) {
    if (href.indexOf("#") !== -1 || href.indexOf("?") !== -1) return false; // only whole pages
    return href === page;
  };
  var link = function (row) {
    var cur = isCurrent(row[0]);
    return '<a href="' + row[0] + '" class="sidebar-link' + (cur ? " active" : "") + '"' + (cur ? ' aria-current="page"' : "") + ">" + svg(row[1]) + " " + row[2] + "</a>";
  };
  var moreHasCurrent = MORE.some(function (r) { return isCurrent(r[0]); });

  var html =
    '<div class="sidebar-backdrop app-sidenav-backdrop no-print" id="sidebar-backdrop"></div>' +
    '<button class="sidebar-toggle app-sidenav-toggle no-print" id="sidebar-toggle" type="button" aria-label="Open menu">☰</button>' +
    '<aside class="sidebar app-sidenav no-print" id="sidebar">' +
    '<div class="sidebar-top"><div class="sidebar-top-row">' +
    '<a href="chat.html" class="brand"><img class="brand-mark" src="logo-mark.svg" alt="" width="28" height="28" style="display:inline-block;vertical-align:middle;margin:-4px 8px 0 0" />Relationship<span>AI</span></a>' +
    '<button class="sidebar-close-btn" id="sidebar-close-btn" type="button" aria-label="Close menu">✕</button>' +
    '</div><a class="btn btn-primary btn-block" href="chat.html?new=1">+ New chat</a></div>' +
    '<nav class="sidebar-tools" id="sidebar-tools">' +
    MAIN.map(link).join("") +
    '<details class="sidebar-more" id="sidebar-more"' + (moreHasCurrent ? " open" : "") + '>' +
    '<summary class="sidebar-link sidebar-more-summary">More <svg class="ico nav-more-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><path d="M6 9l6 6 6-6"/></svg></summary>' +
    MORE.map(link).join("") +
    "</details>" +
    '<a href="admin.html" id="nav-admin" class="sidebar-link" style="display:none;">' + svg("admin") + " Admin</a>" +
    "</nav>" +
    '<div class="sidebar-bottom"><a href="dashboard.html" class="sidebar-link' + (page === "dashboard.html" ? " active" : "") + '">Home &amp; settings</a></div>' +
    "</aside>";

  document.body.classList.add("app-side");
  document.body.insertAdjacentHTML("afterbegin", html);

  var sb = document.getElementById("sidebar");
  var bd = document.getElementById("sidebar-backdrop");
  var open = function (on) {
    sb.classList.toggle("open", on);
    bd.classList.toggle("open", on);
  };
  document.getElementById("sidebar-toggle").addEventListener("click", function () { open(true); });
  document.getElementById("sidebar-close-btn").addEventListener("click", function () { open(false); });
  bd.addEventListener("click", function () { open(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") open(false); });
})();
