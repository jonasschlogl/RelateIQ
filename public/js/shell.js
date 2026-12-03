/* App shell: the whole logged-in app is three places, plus one always-visible button.
 *   Today  (dashboard.html)  one thing your coach suggests now, your week, your pulse
 *   Coach  (chat.html)       the conversation; practice, message check etc. appear there when they make sense
 *   Us     (my.html)         your relationship profile: what the coach remembers, patterns, playbook, history, account
 *   "We just fought"  (sos.html)  always one tap away
 * This script replaces the old tool menus on every app page. If it fails, the old links still work. */
(function () {
  "use strict";
  var page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "");
  var MAP = {
    dashboard: "today", daily: "today",
    chat: "coach", message: "coach",
    sos: "sos",
    my: "us", playbook: "us", insights: "us", review: "us", share: "us", pack: "us",
  };
  var place = MAP[page];
  if (!place) return;

  var ICON = {
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    coach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>',
    us: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/></svg>',
    sos: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2 0 3.5 1 4.4 2.5.9-1.5 2.4-2.5 4.4-2.5 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>',
  };
  var PLACES = [
    ["today", "dashboard.html", "Today"],
    ["coach", "chat.html", "Coach"],
    ["us", "my.html", "Us"],
  ];

  function track(name, where) { try { if (window.RAI) window.RAI.track(name, where); } catch (e) { /* ignore */ } }
  function link(p, cls) {
    return '<a class="' + cls + (p[0] === place ? " is-on" : "") + '" href="' + p[1] + '" data-place="' + p[0] + '"' + (p[0] === place ? ' aria-current="page"' : "") + ">" + ICON[p[0]] + "<span>" + p[2] + "</span></a>";
  }
  function sosHtml(cls) {
    return '<a class="sos-btn ' + (cls || "") + (place === "sos" ? " is-on" : "") + '" href="sos.html" data-sos>' + ICON.sos + "<span>We just fought</span></a>";
  }
  function onSos(root) {
    root.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-sos]")) track("sos_click", page); });
  }

  function buildHeader(nav) {
    var links = nav.querySelector(".nav-links");
    if (!links) return;
    var lang = links.querySelector(".lang-switch");
    var toggle = nav.querySelector("#nav-toggle");
    if (toggle) toggle.remove();
    var brand = nav.querySelector(".brand");
    if (brand) brand.setAttribute("href", "dashboard.html");
    links.classList.add("places-nav");
    links.innerHTML =
      '<div class="places-group" role="group" aria-label="Main">' + PLACES.map(function (p) { return link(p, "place"); }).join("") + "</div>" +
      sosHtml("") +
      '<a href="admin.html" id="nav-admin" class="place-admin" style="display:none;">Admin</a>';
    if (lang) links.appendChild(lang);
    onSos(links);
  }

  function buildSidebar(side) {
    var top = side.querySelector(".sidebar-top");
    if (!top) return;
    var box = document.createElement("nav");
    box.className = "sidebar-places";
    box.setAttribute("aria-label", "Main");
    box.innerHTML = PLACES.map(function (p) { return link(p, "sp-link"); }).join("") + sosHtml("sos-side");
    top.parentNode.insertBefore(box, top.nextSibling);
    onSos(box);
  }

  function buildBottomBar() {
    var bar = document.createElement("nav");
    bar.className = "bottom-places";
    bar.setAttribute("aria-label", "Main");
    bar.innerHTML = PLACES.map(function (p) { return link(p, "bp-link"); }).join("");
    document.body.appendChild(bar);
  }

  function buildTopbarSos() {
    var acct = document.querySelector(".chat-topbar .topbar-account");
    if (!acct || acct.querySelector(".sos-btn")) return;
    var w = document.createElement("span");
    w.innerHTML = sosHtml("sos-mini");
    var a = w.firstChild;
    acct.insertBefore(a, acct.firstChild);
    onSos(acct);
  }

  function init() {
    document.body.classList.add("has-places", "place-" + place);
    try {
      var nav = document.querySelector(".site-nav-app");
      if (nav) buildHeader(nav);
      var side = document.getElementById("sidebar");
      if (side) { buildSidebar(side); buildTopbarSos(); } else if (nav) { buildBottomBar(); }
    } catch (e) { console.error(e); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
