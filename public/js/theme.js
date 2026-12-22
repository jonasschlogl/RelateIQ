// Light / dark / auto for the app. Runs in <head> so there is no flash. Choice is kept in this browser only.
(function () {
  var KEY = "relateiq_theme";
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function pref() { try { var v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "auto"; } catch (e) { return "auto"; } }
  function apply() {
    var p = pref();
    var dark = p === "dark" || (p === "auto" && mq && mq.matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", dark ? "#17110e" : "#fffaf4");
  }
  apply();
  if (mq) { var cb = function () { if (pref() === "auto") apply(); }; if (mq.addEventListener) mq.addEventListener("change", cb); else if (mq.addListener) mq.addListener(cb); }
  document.addEventListener("DOMContentLoaded", apply);
  window.AppTheme = {
    get: pref,
    set: function (v) { try { if (v === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) { /* ignore */ } apply(); }
  };
})();
