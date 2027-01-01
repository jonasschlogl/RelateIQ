// Free quick check on the tool pages (/tools/...). Looks like the tools inside the app: the composer with a tool chip,
// and the answer as the same result card (see public/js/coachtools.js + public/css/ui.css). No account, nothing saved.
// A teaser: how it lands, the subtext and the checklist with one explained problem. The rewrites, the other notes,
// their likely reply and the tip are shown locked; they live in the app.
(function () {
  var card = document.getElementById("try-card");
  if (!card) return;
  var local = /^(localhost|127\.)/.test(location.hostname);
  var API = local ? "http://localhost:3010" : "https://app.relationshipaiadvice.com";
  var WHERE = card.getAttribute("data-where") || "landing";
  var MODE = card.getAttribute("data-mode") || "tone";
  var KICK = card.getAttribute("data-kick") || "Message check";
  var REG = "https://app.relationshipaiadvice.com/register.html?src=try-" + WHERE;
  var draftEl = document.getElementById("try-draft"), go = document.getElementById("try-go"), err = document.getElementById("try-err"),
      msgs = document.getElementById("try-msgs"), left = document.getElementById("try-left");
  var busy = false, remaining = null, perDay = 2;
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  function anon() {
    try {
      var id = localStorage.getItem("relateiq_anon");
      if (!id) { id = "a" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem("relateiq_anon", id); }
      return id;
    } catch (e) { return null; }
  }
  function beacon(name, where) {
    try { fetch(API + "/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true, body: JSON.stringify({ name: name, where: where || WHERE, anonId: anon() }) }).catch(function () {}); } catch (e) {}
  }
  function umami(name, data) { try { if (window.umami && window.umami.track) window.umami.track(name, data || {}); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function setErr(msg) { err.textContent = msg || ""; err.hidden = !msg; }
  function showLeft() {
    if (remaining === null) return;
    left.hidden = false;
    left.classList.toggle("none", remaining <= 0);
    left.textContent = remaining <= 0 ? "No free checks left today" : remaining + " of " + perDay + " free checks left today";
  }
  function autosize() { draftEl.style.height = "auto"; draftEl.style.height = Math.min(draftEl.scrollHeight, 180) + "px"; }
  function riskInfo(risk) {
    if (risk === "low") return { text: "Likely to land well", n: 1 };
    if (risk === "high") return { text: "Likely to escalate", n: 3 };
    return { text: "Could land badly", n: 2 };
  }
  function meter(n) { var h = ""; for (var i = 1; i <= 3; i++) h += "<i" + (i <= n ? ' class="on"' : "") + "></i>"; return '<span class="tr-meter" aria-hidden="true">' + h + "</span>"; }
  var lockTag = '<span class="tr-lock">' + LOCK + "Free account</span>";

  var seen = false;
  function onView() { if (seen) return; seen = true; beacon("try_view"); umami("try-" + WHERE + "-view"); }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es, o) { es.forEach(function (e) { if (e.isIntersecting) { onView(); o.disconnect(); } }); }, { threshold: 0.3 }).observe(card);
  } else onView();

  fetch(API + "/api/public/message-check").then(function (r) { return r.json(); }).then(function (d) {
    if (typeof d.perDay === "number") perDay = d.perDay;
    if (typeof d.remaining === "number") { remaining = d.remaining; showLeft(); }
  }).catch(function () {});

  function newCard(draft) {
    var c = document.createElement("div");
    c.className = "tr";
    c.innerHTML = '<div class="tr-head"><span class="tr-kick">' + esc(KICK) + '</span></div><p class="tr-draft">' + esc(draft) +
      '</p><div class="tr-busy" style="margin-top:14px"><span class="tr-spin"></span>Reading it carefully\u2026</div>';
    msgs.appendChild(c);
    return c;
  }
  function cta(where) {
    return '<a class="go" href="' + REG + '" data-cta="' + where + '">Unlock the full review free</a>';
  }
  function wire(c) {
    [].forEach.call(c.querySelectorAll("[data-cta]"), function (a) {
      a.addEventListener("click", function () { beacon("try_cta_click", WHERE + "-" + a.getAttribute("data-cta")); umami("try-" + WHERE + "-unlock"); });
    });
    var again = c.querySelector('[data-act="again"]');
    if (again) again.addEventListener("click", function () { draftEl.value = ""; autosize(); draftEl.focus(); });
  }

  function render(c, d, draft) {
    var r = riskInfo(d.risk), l = d.locked || {};
    var h = '<div class="tr-head"><span class="tr-kick">' + esc(KICK) + '</span><span class="tr-tag ' + esc(d.risk) + '">' + meter(r.n) + esc(r.text) + "</span></div>";
    h += '<p class="tr-draft">' + esc(draft) + "</p>";
    h += '<p class="tr-read">' + esc(d.read) + "</p>";
    if (d.subtext) h += '<p class="tr-sub"><b>They may hear:</b> \u201C' + esc(d.subtext) + "\u201D</p>";
    // The rewrites are not generated here: shown locked, like the versions in the app card.
    var labels = (l.versions && l.versions.length ? l.versions : ["Better version"]);
    h += '<div class="tr-vers">' + labels.map(function (lab) {
      return '<div class="tr-ver locked" aria-label="' + esc(lab) + ': available with a free account"><div class="top"><span class="lab">' + esc(lab) + "</span>" + lockTag + "</div><p>Your message rewritten so it is easy to send as it is, in your own words.</p></div>";
    }).join("") + "</div>";
    var checks = d.checks || [], bad = checks.filter(function (x) { return !x.ok; }), good = checks.filter(function (x) { return x.ok; });
    var why = "";
    if (bad.length) why += '<ul class="tr-checks">' + bad.map(function (x) {
      return '<li class="no"><span class="m">\u2715</span><span>' + esc(x.label) + (x.note ? "<small>" + esc(x.note) + "</small>" : '<small class="lk">Why, and how to fix it: in the app</small>') + "</span></li>";
    }).join("") + "</ul>";
    if (good.length) why += '<ul class="tr-checks">' + good.map(function (x) { return '<li class="ok"><span class="m">\u2713</span><span>' + esc(x.label) + "</span></li>"; }).join("") + "</ul>";
    why += '<div class="tr-extra"><div class="locked"><div class="top"><b>They would probably answer</b>' + lockTag + "</div><span class=\"bl\">What they would most likely text back, so you know what you are walking into.</span></div>" +
      '<div class="locked"><div class="top"><b>Tip</b>' + lockTag + "</div><span class=\"bl\">Whether to send it now, wait, or say it in person.</span></div></div>";
    if (checks.length) h += '<details class="tr-why" open><summary><span>See why</span><span class="tr-score">' + good.length + "/" + checks.length + "</span></summary>" + why + "</details>";
    if (d.help) h += '<p class="tr-help">If you feel afraid of someone, please talk to a person you trust or a local helpline. In the US: 1-800-799-7233.</p>';
    h += '<div class="tr-foot">' + cta("unlock") + '<button type="button" data-act="again">Check another</button><p class="sm">Free account, no card: rewrites, every point explained, their likely reply and a tip, right inside Coach.</p></div>';
    c.innerHTML = h;
    wire(c);
  }
  function renderMsg(c, draft, text, gate) {
    c.innerHTML = '<div class="tr-head"><span class="tr-kick">' + esc(KICK) + '</span></div><p class="tr-draft">' + esc(draft) + '</p><p class="tr-read">' + esc(text) + "</p>" +
      (gate ? '<div class="tr-foot">' + cta("gate") + '<p class="sm">The free account has the full check with rewrites, every day.</p></div>' : "");
    wire(c);
  }

  function submit(text) {
    if (busy) return;
    text = (text || draftEl.value).trim();
    if (text.length < 3) { setErr("Paste the message you're thinking of sending."); return; }
    setErr(""); busy = true; go.disabled = true; umami("try-" + WHERE + "-check", { mode: MODE });
    draftEl.value = ""; autosize();
    var c = newCard(text);
    c.scrollIntoView({ behavior: "smooth", block: "nearest" });
    fetch(API + "/api/public/message-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft: text, anonId: anon(), mode: MODE }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        var d = res.d || {};
        if (typeof d.remaining === "number") { remaining = d.remaining; showLeft(); }
        if (!res.ok) { renderMsg(c, text, d.error || "Couldn't check that right now. Please try again.", !!d.needAccount); return; }
        render(c, d, text);
        umami("try-" + WHERE + "-result", { risk: d.risk || "" });
      })
      .catch(function () { renderMsg(c, text, "Couldn't connect. Please try again.", false); })
      .then(function () { busy = false; go.disabled = false; });
  }

  go.addEventListener("click", function () { submit(); });
  draftEl.addEventListener("input", autosize);
  draftEl.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
  [].forEach.call(card.querySelectorAll(".uit-ex button"), function (b) {
    b.addEventListener("click", function () { submit(b.getAttribute("data-ex")); });
  });
})();
