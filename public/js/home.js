// Home: a greeting, the one main action (start a talk), and the talks that need you.
(function () {
  function hello() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  document.addEventListener("DOMContentLoaded", function () {
    var greet = hello();
    var kick = document.getElementById("vh-hello");
    var setName = function () {
      var n = (document.getElementById("hero-name") || {}).textContent || "";
      kick.textContent = greet + (n && n !== "there" ? ", " + n : "");
    };
    setName();
    // dashboard.js fills #hero-name after /api/me answers
    var heroName = document.getElementById("hero-name");
    if (heroName && window.MutationObserver) new MutationObserver(setName).observe(heroName, { childList: true, characterData: true, subtree: true });
    loadTalks();
    if (location.hash === "#dash-settings") { var s = document.getElementById("dash-settings"); if (s) { s.open = true; s.scrollIntoView(); } }
  });

  // Talks that are waiting for you: your turn, a check-in, an invitation you sent, a paused talk.
  function loadTalks() {
    var box = document.getElementById("vh-talks");
    if (!box || typeof authFetch !== "function") return;
    authFetch("/api/together").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.talks) return;
      var rows = [];
      d.talks.forEach(function (t) {
        var label = null, rank = 9;
        if (t.status === "active" && t.myTurn) { label = (t.other ? t.other.name + " is waiting for you" : "Your turn"); rank = 0; }
        else if (t.needsCheck) { label = "How did it go? Check in"; rank = 1; }
        else if (t.status === "waiting") { label = "Invitation sent, waiting for your partner"; rank = 2; }
        else if (t.status === "active") { label = "In progress with " + (t.other ? t.other.name : "your partner"); rank = 3; }
        else if (t.status === "paused") { label = "Paused"; rank = 4; }
        if (label) rows.push({ t: t, label: label, rank: rank });
      });
      rows.sort(function (a, b) { return a.rank - b.rank; });
      rows = rows.slice(0, 3);
      if (!rows.length) return;
      box.innerHTML = "";
      rows.forEach(function (r) {
        var a = el("a", "vh-talk" + (r.rank === 0 ? " now" : ""));
        a.href = "together.html?t=" + encodeURIComponent(r.t.id);
        var txt = el("span", "vh-talk-t");
        txt.appendChild(el("b", "", r.label));
        txt.appendChild(el("small", "", r.t.topic));
        a.appendChild(txt);
        a.appendChild(el("span", "vh-talk-go", "Open"));
        box.appendChild(a);
      });
      box.classList.remove("v2-hidden");
    }).catch(function () {});
  }
})();
