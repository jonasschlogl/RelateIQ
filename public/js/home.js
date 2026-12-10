// Home: greeting, the one "Today" step, from /api/today. Everything else is static links.
(function () {
  function hello() {
    var h = new Date().getHours();
    return { greet: h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening", when: h < 12 ? "this morning" : h < 18 ? "today" : "tonight" };
  }
  document.addEventListener("DOMContentLoaded", function () {
    var t = hello();
    var title = document.getElementById("vh-title");
    if (title) { title.innerHTML = 'What do you need <em></em>?'; title.querySelector("em").textContent = t.when; }
    var kick = document.getElementById("vh-hello");
    var setName = function () {
      var n = (document.getElementById("hero-name") || {}).textContent || "";
      kick.textContent = t.greet + (n && n !== "there" ? ", " + n : "");
    };
    setName();
    // dashboard.js fills #hero-name after /api/me answers
    var heroName = document.getElementById("hero-name");
    if (heroName && window.MutationObserver) new MutationObserver(setName).observe(heroName, { childList: true, characterData: true, subtree: true });
    authFetch("/api/today")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.main) return;
        document.getElementById("vh-today-h").textContent = d.main.title;
        document.getElementById("vh-today-p").textContent = d.main.body;
        var cta = document.getElementById("vh-today-cta");
        cta.firstChild.textContent = d.main.cta + " ";
        cta.href = d.main.href;
      })
      .catch(function () {});
    if (location.hash === "#dash-settings") { var s = document.getElementById("dash-settings"); if (s) { s.open = true; s.scrollIntoView(); } }
  });
})();
