// Home: one question ("what conversation are you dreading?"), the rehearsals waiting for a "did you say it?", and the talks that need you.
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
    wireDread();
    if (/[?&]focus=dread/.test(location.search)) { var fb = document.getElementById("vh-dread"); if (fb) fb.focus(); }
    loadCheckins();
    loadTalks();
    if (location.hash === "#dash-settings") { var s = document.getElementById("dash-settings"); if (s) { s.open = true; s.scrollIntoView(); } }
  });


  var CHIPS = [
    "Asking for more help at home without it turning into a fight",
    "Telling them I am hurt by something they did",
    "Talking about money",
    "Saying I need more space",
    "Bringing up something that keeps happening",
    "Telling them what I really want from us"
  ];

  function rehearseUrl(text) {
    return "chat.html?mode=practice" + (text ? "&s=" + encodeURIComponent(String(text).slice(0, 300)) : "");
  }

  // The main action: one sentence goes straight into the rehearsal setup.
  function wireDread() {
    var form = document.getElementById("vh-dread-form"), box = document.getElementById("vh-dread"), chips = document.getElementById("vh-chips");
    if (!form || !box) return;
    CHIPS.forEach(function (t) {
      var b = el("button", "vh-chip", t);
      b.type = "button";
      b.addEventListener("click", function () { box.value = t; box.focus(); });
      chips.appendChild(b);
    });
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true })); }
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var t = box.value.trim();
      if (!t) { box.focus(); return; }
      window.location.href = rehearseUrl(t);
    });
  }

  // Two days after a rehearsal: did you say it, and how did it go?
  function loadCheckins() {
    var box = document.getElementById("vh-checkins");
    if (!box || typeof authFetch !== "function") return;
    authFetch("/api/rehearsals/due").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.items || !d.items.length) return;
      d.items.forEach(function (it) { box.appendChild(checkinCard(it, box)); });
      box.classList.remove("v2-hidden");
    }).catch(function () {});
  }

  function checkinCard(it, box) {
    var card = el("div", "v2-card vh-ck");
    var who = it.withName ? " with " + it.withName : "";
    function done() {
      if (card.parentNode) card.parentNode.removeChild(card);
      if (!box.children.length) box.classList.add("v2-hidden");
    }
    function send(outcome, note) {
      return authFetch("/api/rehearsals/" + encodeURIComponent(it.id) + "/outcome", { method: "POST", body: JSON.stringify({ outcome: outcome, note: note || "" }) });
    }
    function actions() { var a = el("div", "vh-ck-actions"); return a; }
    function btn(label, cls, fn) { var b = el("button", "v2-btn " + cls, label); b.type = "button"; b.addEventListener("click", fn); return b; }
    function coachUrl(how) {
      var t = "I rehearsed a hard talk" + (it.topic ? " (" + it.topic + ")" : "") + who + " and then had it for real. It " + how + ". ";
      return "chat.html?new=1&say=" + encodeURIComponent(t.slice(0, 380));
    }

    function stepAsk() {
      card.innerHTML = "";
      card.appendChild(el("p", "v2-kicker on-col", "How did it go?"));
      var h = el("h2", "v2-h2");
      h.appendChild(document.createTextNode("You rehearsed "));
      h.appendChild(el("em", "", it.topic ? "“" + it.topic + "”" : "a hard talk"));
      h.appendChild(document.createTextNode(who + ". Did you have the real one?"));
      card.appendChild(h);
      var a = actions();
      a.appendChild(btn("Yes, I said it", "dk", stepHow));
      a.appendChild(btn("Not yet", "gh", function () {
        send("not_yet").then(function () { stepLater(); }).catch(function () { done(); });
      }));
      var skip = el("button", "vh-ck-skip", "Skip");
      skip.type = "button";
      skip.addEventListener("click", function () { send("skip").catch(function () {}); done(); });
      a.appendChild(skip);
      card.appendChild(a);
    }

    function stepLater() {
      card.innerHTML = "";
      card.appendChild(el("p", "v2-kicker on-col", "No rush"));
      card.appendChild(el("h2", "v2-h2", "I will ask again in two days. Want to rehearse it once more first?"));
      var a = actions();
      var go = el("a", "v2-btn dk", "Rehearse it again");
      go.href = rehearseUrl(it.topic);
      a.appendChild(go);
      a.appendChild(btn("Not now", "gh", done));
      card.appendChild(a);
    }

    function stepHow() {
      card.innerHTML = "";
      card.appendChild(el("p", "v2-kicker on-col", "Good for you"));
      card.appendChild(el("h2", "v2-h2", "How did it go?"));
      var note = el("textarea", "vh-ck-note");
      note.rows = 2; note.maxLength = 600;
      note.setAttribute("aria-label", "What happened (optional)");
      note.placeholder = "What happened? (optional)";
      card.appendChild(note);
      var a = actions();
      [["Well", "went_well", "went well"], ["So-so", "mixed", "went so-so"], ["Not well", "didnt_go_well", "did not go well"]].forEach(function (o) {
        a.appendChild(btn(o[0], "dk", function () {
          send(o[1], note.value.trim()).then(function (r) { if (!r.ok) throw 0; stepResult(o[1], o[2]); }).catch(function () { stepResult(o[1], o[2]); });
        }));
      });
      card.appendChild(a);
    }

    function stepResult(outcome, how) {
      card.innerHTML = "";
      var msg = outcome === "went_well" ? "That is great. Remember what worked, it is yours now."
        : outcome === "mixed" ? "Thank you for telling me. Mixed is common with a first real try."
        : "Thank you for telling me. That is hard, and one talk does not decide anything.";
      card.appendChild(el("p", "v2-kicker on-col", "Saved"));
      card.appendChild(el("h2", "v2-h2", msg));
      var a = actions();
      if (outcome === "went_well") {
        var nx = btn("Rehearse the next one", "dk", function () { done(); var b = document.getElementById("vh-dread"); if (b) { b.scrollIntoView({ behavior: "smooth", block: "center" }); b.focus(); } });
        a.appendChild(nx);
        a.appendChild(btn("Done", "gh", done));
      } else {
        var c = el("a", "v2-btn dk", "Talk it through with Coach");
        c.href = coachUrl(how);
        a.appendChild(c);
        var r = el("a", "v2-btn gh", "Rehearse another try");
        r.href = rehearseUrl(it.topic);
        a.appendChild(r);
      }
      card.appendChild(a);
    }

    stepAsk();
    return card;
  }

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
