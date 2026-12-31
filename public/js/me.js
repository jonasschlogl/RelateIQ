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
  progress();
  var out = document.getElementById("me-logout");
  if (out) out.addEventListener("click", function () { logout(); });
});

// "Your progress": what was practiced, which talks really happened and how they went. Nothing to compare with anyone, no streaks.
function progress() {
  var box = document.getElementById("me-prog");
  if (!box) return;
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var OUT = { went_well: ["It went well", "good"], mixed: ["So-so", "mid"], didnt_go_well: ["Not well", "low"] };
  authFetch("/api/progress").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d) { box.replaceChildren(el("p", "me-style-n", "Couldn't load that. Try again in a moment.")); return; }
    if (!d.practiced) {
      var go = el("a", "out-b on", "Practice a talk"); go.href = "practice.html";
      box.replaceChildren(el("p", "me-prog-e", "Here you will see the talks you practiced, the ones you had, and how they went."), go);
      return;
    }
    var nums = el("div", "me-nums");
    [[d.practiced, "Talks practiced"], [d.talked, "Had for real"], [d.well, "Went well"]].forEach(function (n) { var c = el("div"); c.appendChild(el("b", "", String(n[0]))); c.appendChild(el("span", "", n[1])); nums.appendChild(c); });
    var list = el("ul", "me-talks"), all = false;
    var draw = function () {
      list.replaceChildren();
      (all ? d.items : d.items.slice(0, 4)).forEach(function (it) {
        var li = el("li");
        var tx = el("div", "mt-x");
        var b = el("b", "", it.topic || (it.withName ? "" : "A talk")); if (it.topic) b.setAttribute("data-no-i18n", ""); if (!it.topic && it.withName) b.textContent = "A talk with " + it.withName;
        tx.appendChild(b);
        var sub = el("small");
        var bits = [];
        if (it.topic && it.withName) bits.push(["with " + it.withName, false]);
        if (it.scores.length === 2) bits.push(["Score " + it.scores[0] + " \u2192 " + it.scores[1] + " of 10", false]);
        else if (it.scores.length) bits.push(["Score " + it.scores[0] + " of 10", false]);
        bits.forEach(function (x) { sub.appendChild(el("span", "", x[0])); });
        var day = el("span", "", new Date(it.at).toLocaleDateString(window.appLocale, { day: "numeric", month: "short" })); day.setAttribute("data-no-i18n", ""); sub.appendChild(day);
        tx.appendChild(sub);
        if (it.note) { var q = el("p", "mt-n", it.note); q.setAttribute("data-no-i18n", ""); tx.appendChild(q); }
        li.appendChild(tx);
        if (it.outcome) li.appendChild(el("span", "mt-o " + OUT[it.outcome][1], OUT[it.outcome][0]));
        else {
          var ask = el("button", "mt-ask", "How did it go?"); ask.type = "button";
          ask.addEventListener("click", function () {
            li.replaceChildren(TalkOutcome.card(it, { keep: true, onClose: progress }));
            li.classList.add("open");
          });
          li.appendChild(ask);
        }
        list.appendChild(li);
      });
    };
    draw();
    box.replaceChildren(nums, list);
    if (d.items.length > 4) {
      var more = el("button", "me-more", "Show all"); more.type = "button";
      more.addEventListener("click", function () { all = true; more.remove(); draw(); });
      box.appendChild(more);
    }
  }).catch(function () { box.replaceChildren(el("p", "me-style-n", "Couldn't load that. Try again in a moment.")); });
}
