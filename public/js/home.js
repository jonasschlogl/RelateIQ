/* Home screen logic: one clear next action, a short "first week" path, a planned-talk reminder,
 * and soft goals on tools that need some history. All rules, no AI. Reads data the app already has. */
(function () {
  "use strict";
  var R = window.RAI || { read: function () { return {}; }, write: function () {}, track: function () {}, esc: String };
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;

  var STEPS = [
    { key: "coach", title: "Tell your coach what's going on", why: "A minute is enough. It remembers your story from here on.", cta: "Start talking", href: "chat.html?new=1" },
    { key: "message", title: "Check a message before you send it", why: "See how it may land, with calmer versions you can send as they are.", cta: "Check a message", href: "message.html" },
    { key: "practice", title: "Rehearse a hard talk", why: "The AI plays your partner, then tells you what went well.", cta: "Start a rehearsal", href: "chat.html?mode=practice" },
    { key: "daily", title: "Do your first daily check-in", why: "One rating and one question. It helps you notice how things really are.", cta: "Check in", href: "daily.html" },
    { key: "playbook", title: "Try one small thing", why: "Save a tip from your coach and see what actually works for you.", cta: "Open Playbook", href: "playbook.html" },
  ];

  function ago(iso) {
    var d = Date.now() - new Date(iso).getTime();
    if (!isFinite(d) || d < 0) return "";
    var h = Math.floor(d / 3600000);
    if (h < 1) return "just now";
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    var days = Math.floor(h / 24);
    return days === 1 ? "yesterday" : days + " days ago";
  }
  function json(p) {
    return p.then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function endOfDay(offsetDays) {
    var d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime() + offsetDays * DAY;
  }
  function targetFor(when) {
    if (when === "today") return { ts: endOfDay(0), label: "tonight" };
    if (when === "tomorrow") return { ts: endOfDay(1), label: "tomorrow" };
    var d = new Date();
    var toSat = (6 - d.getDay() + 7) % 7;
    if (toSat === 0 && d.getHours() >= 20) toSat = 7; // late Saturday: next one
    return { ts: endOfDay(toSat), label: toSat === 0 ? "today" : "this weekend" };
  }

  function setHero(o) {
    if (o.title) $("hero-title").textContent = o.title;
    if (o.lead !== undefined) $("hero-lead").textContent = o.lead;
    var p = $("hero-primary");
    p.textContent = o.cta;
    p.href = o.href;
    p.setAttribute("data-home-action", o.action);
    var s = $("hero-secondary");
    if (o.secLabel) {
      s.textContent = o.secLabel;
      s.hidden = false;
      if (o.secHref) { s.href = o.secHref; s.onclick = null; }
      if (o.secClick) { s.href = "#"; s.onclick = function (e) { e.preventDefault(); o.secClick(); }; }
    } else {
      s.hidden = true;
    }
  }

  function run(me, convs, checkins, playbook) {
    var state = R.read();
    var real = (Array.isArray(convs) ? convs : []).filter(function (c) {
      return !((c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation"));
    });
    var coachN = real.filter(function (c) { return (c.mode || "coach") === "coach"; }).length;
    var practiceN = real.filter(function (c) { return c.mode === "practice"; }).length;

    // ---------- hero: one action, chosen by what is going on in this person's life
    var planned = state.planned && state.planned.ts ? state.planned : null;
    var now = Date.now();
    var last = real[0];
    var dash = document.querySelector(".dash-simple");
    if (dash && !real.length) dash.classList.add("home-new");
    var chosen = "";
    if (planned && now <= planned.ts) {
      chosen = "planned";
      setHero({
        action: "rehearse-planned",
        title: "You're talking " + planned.label + ". Rehearse it first?",
        lead: "Ten minutes of practice now makes the real conversation feel much easier.",
        cta: "Rehearse it", href: "chat.html?mode=practice",
        secLabel: "Change the plan", secClick: function () { R.write({ planned: null }); location.reload(); },
      });
    } else if (planned && now - planned.ts < 3 * DAY) {
      chosen = "followup";
      setHero({
        action: "followup",
        title: "How did the talk go?",
        lead: "Tell your coach what happened. It will help you work out what to do next.",
        cta: "Tell your coach", href: "chat.html?new=1&start=" + encodeURIComponent("I had the talk with my partner. "),
        secLabel: "Not yet", secClick: function () { R.write({ planned: null }); location.reload(); },
      });
    } else if (!real.length) {
      chosen = "new";
      setHero({
        action: "start",
        title: "What's going on today?",
        lead: "Pick whatever fits, or just tell your coach in your own words. It stays private.",
        cta: "Start a conversation", href: "chat.html?new=1",
        secLabel: "Or choose a situation", secHref: "welcome.html",
      });
    } else if (last && now - new Date(last.updatedAt).getTime() < 3 * DAY) {
      chosen = "continue";
      var t = last.title || "your last conversation";
      setHero({
        action: "continue",
        title: "Pick up where you left off",
        lead: "“" + t + "” · " + ago(last.updatedAt),
        cta: "Continue", href: "chat.html?c=" + encodeURIComponent(last.id),
        secLabel: "Start something new", secHref: "chat.html?new=1",
      });
    } else {
      chosen = "checkin";
      setHero({
        action: "start",
        title: "How are things today?",
        lead: "A minute is enough. Say what's on your mind and your coach takes it from there.",
        cta: "Start a conversation", href: "chat.html?new=1",
      });
    }
    $("home-hero").setAttribute("data-state", chosen);
    R.track("home_view", chosen);
    $("home-hero").addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-home-action]");
      if (a) R.track("home_action", a.getAttribute("data-home-action"));
    });

    // ---------- plan a talk (shown only when nothing is planned yet)
    var plan = $("plan-talk");
    if (plan) {
      plan.hidden = !!(planned && now - planned.ts < 3 * DAY) || !real.length;
      plan.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-when]");
        if (!b) return;
        R.write({ planned: targetFor(b.getAttribute("data-when")) });
        R.track("plan_talk", b.getAttribute("data-when"));
        location.reload();
      });
    }

    // ---------- first week: one step at a time
    var playbookN = playbook ? ["active", "worked", "didntHelp", "notTried"].reduce(function (n, k) { return n + (Array.isArray(playbook[k]) ? playbook[k].length : 0); }, 0) : 0;
    var done = {
      coach: coachN >= 1,
      message: !!state.mc,
      practice: practiceN >= 1,
      daily: !!(checkins && Array.isArray(checkins.entries) && checkins.entries.length),
      playbook: playbookN >= 1,
    };
    var skipped = Array.isArray(state.skip) ? state.skip : [];
    var age = me && me.createdAt ? (now - new Date(me.createdAt).getTime()) / DAY : 0;
    var doneCount = STEPS.filter(function (s) { return done[s.key]; }).length;
    var cur = STEPS.filter(function (s) { return !done[s.key] && skipped.indexOf(s.key) === -1; })[0];
    var fw = $("first-week");
    if (fw && cur && age <= 14 && doneCount < STEPS.length) {
      var idx = STEPS.indexOf(cur) + 1;
      var dots = STEPS.map(function (s) {
        return '<i class="' + (done[s.key] ? "done" : s === cur ? "now" : "") + '"></i>';
      }).join("");
      fw.innerHTML =
        '<div class="fw-top"><span class="fw-label">Your first week</span><span class="fw-dots" aria-label="' + doneCount + ' of ' + STEPS.length + ' done">' + dots + "</span></div>" +
        '<h2 class="fw-title">' + R.esc(cur.title) + "</h2>" +
        '<p class="fw-why">' + R.esc(cur.why) + "</p>" +
        '<div class="fw-actions"><a class="btn btn-primary btn-sm" href="' + cur.href + '" data-fw="' + cur.key + '">' + R.esc(cur.cta) + '</a>' +
        '<button type="button" class="fw-skip" id="fw-skip">Not now</button></div>';
      fw.hidden = false;
      R.track("firstweek_view", cur.key);
      fw.querySelector("[data-fw]").addEventListener("click", function () { R.track("firstweek_step", cur.key); });
      $("fw-skip").addEventListener("click", function () {
        R.write({ skip: skipped.concat([cur.key]) });
        R.track("firstweek_skip", cur.key);
        location.reload();
      });
    }

    // ---------- soft goals on tools that need some history
    document.querySelectorAll("[data-need]").forEach(function (card) {
      var need = Number(card.getAttribute("data-need"));
      if (coachN >= need) return;
      var tag = document.createElement("span");
      tag.className = "mode-card-lock";
      tag.textContent = need === 1 ? "After your first conversation" : "Unlocks after " + need + " conversations (" + coachN + "/" + need + ")";
      card.appendChild(tag);
      card.classList.add("is-soft-locked");
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (typeof authFetch !== "function" || !$("home-hero")) return;
    Promise.all([
      json(authFetch("/api/me")),
      json(authFetch("/api/conversations")),
      json(authFetch("/api/checkin/history")),
      json(authFetch("/api/playbook")),
    ]).then(function (r) {
      try { run(r[0], r[1], r[2], r[3]); } catch (e) { console.error(e); }
    });
  });
})();
