// Me: a small hub. Who you are, what the coach knows, settings, help, log out.
document.addEventListener("DOMContentLoaded", function () {
  requireAuth();
  var u = null;
  try { u = getUser(); } catch (e) {}
  if (u) {
    var name = String(u.name || u.email || "Your account");
    var set = function (id, t) { var el = document.getElementById(id); if (el) el.textContent = t; };
    set("me-name", name);
    set("me-mail", u.email || "");
    set("me-initial", name.trim().charAt(0).toUpperCase() || "?");
    set("me-plan", { free: "Free", pro: "Pro", premium: "Pro" }[u.plan] || "Free");
  }
  var st = document.getElementById("me-style");
  if (st && window.CoachStyle) CoachStyle.mount(st);
  var th = document.getElementById("me-theme");
  if (th && window.AppTheme) {
    var paint = function () { th.querySelectorAll("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themeSet === AppTheme.get())); }); };
    th.querySelectorAll("[data-theme-set]").forEach(function (b) { b.addEventListener("click", function () { AppTheme.set(b.dataset.themeSet); paint(); }); });
    paint();
  }
  var out = document.getElementById("me-logout");
  if (out) out.addEventListener("click", function () { logout(); });
});
