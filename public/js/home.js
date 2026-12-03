/* Home screen logic: one clear next action, a short "first week" path, a planned-talk reminder,
 * what the coach remembers, soft goals on tools that need history, and (after the first
 * conversation, free plan only) an honest look at what Pro adds. All rules, no AI call.
 * Reads data the app already has. */
(function () {
  "use strict";
  var R = window.RAI || { read: function () { return {}; }, write: function () {}, track: function () {}, esc: String };
  var $ = function (id) { return document.getElementById(id); };
  var DAY = 86400000;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  function greeting() {
    var h = new Date().getHours();
    return h < 5 ? "Still up," : h < 12 ? "Good morning," : h < 18 ? "Good afternoon," : "Good evening,";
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

  // ---------- "you and Sam" under the hero
  function renderPair(me, partners, state) {
    var el = $("hero-pair");
    if (!el) return;
    var p = Array.isArray(partners) && partners[0] ? partners[0] : null;
    var name = (p && p.name) || state.partner || "";
    if (!name) return;
    var mine = ((me && me.name) || "").trim().charAt(0).toUpperCase() || "Y";
    $("pair-me").textContent = mine;
    $("pair-them").textContent = name.trim().charAt(0).toUpperCase();
    var ctx = (p && p.context) || "";
    $("pair-text").textContent = "You and " + name + (ctx ? " · " + ctx : "");
    el.hidden = false;
  }

  // ---------- what the coach remembers
  function renderMemory(mem, partners, state, hasConvs) {
    var card = $("remember-card");
    if (!card) return;
    var body = $("rem-body");
    var p = (Array.isArray(partners) && partners[0] && partners[0].name) || state.partner || "";
    var items = [];
    var labels = { facts: "About you", patterns: "Pattern", themes: "Theme", preferences: "You prefer", openThreads: "Still open" };
    if (mem && mem.sections) {
      ["facts", "patterns", "themes", "preferences", "openThreads"].forEach(function (k) {
        (mem.sections[k] || []).slice(0, 2).forEach(function (it) { items.push({ k: labels[k], t: it.text }); });
      });
    }
    items = items.slice(0, 5);
    if (items.length) {
      body.innerHTML = '<ul class="rem-list">' + items.map(function (i, n) {
        return '<li style="--i:' + n + '"><span>' + R.esc(i.k) + "</span>" + R.esc(i.t) + "</li>";
      }).join("") + '</ul><p class="rem-foot">Your coach builds this from your chats so you never start from zero. <a href="#dash-settings" id="rem-manage">See or delete anything</a>.</p>';
      var m = $("rem-manage");
      if (m) m.addEventListener("click", function () { var d = $("dash-settings"); if (d) d.open = true; });
    } else {
      body.innerHTML = '<p class="rem-empty">Nothing yet. Tell your coach about ' + R.esc(p || "your partner") +
        " and what has been going on, and it remembers it here, privately. You can delete anything.</p>" +
        '<a class="btn btn-primary btn-sm" href="chat.html?new=1">Tell your coach</a>';
    }
    card.hidden = !hasConvs;
  }

  // ---------- first-week ring
  function ringHtml(done, total) {
    var C = 2 * Math.PI * 26;
    var off = C * (1 - done / total);
    return '<div class="fw-ring" aria-label="' + done + " of " + total + ' done"><svg viewBox="0 0 64 64" width="72" height="72"><circle cx="32" cy="32" r="26" class="fw-ring-bg"/><circle cx="32" cy="32" r="26" class="fw-ring-fg" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-off="' + off.toFixed(1) + '"/></svg><b>' + done + "<small>/" + total + "</small></b></div>";
  }
  function animateRing(root) {
    var fg = root.querySelector(".fw-ring-fg");
    if (!fg) return;
    var off = fg.getAttribute("data-off");
    if (reduce) { fg.style.strokeDashoffset = off; return; }
    requestAnimationFrame(function () { requestAnimationFrame(function () { fg.style.strokeDashoffset = off; }); });
  }

  // ---------- connection pulse: the daily ratings as one calm line (the "flourishing" view)
  function renderPulse(checkins) {
    var card = $("pulse-card");
    if (!card) return;
    var list = checkins && Array.isArray(checkins.entries) ? checkins.entries.filter(function (e) { return e && e.date && isFinite(Number(e.score)); }) : [];
    list.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
    list = list.slice(-21);
    var svg = $("pulse-svg");
    var W = 600, H = 120, padX = 14, padY = 16;
    if (list.length < 2) {
      $("pulse-title").textContent = "Watch your connection over time";
      $("pulse-sub").textContent = list.length ? "One more check-in and your line appears here." : "A one-minute check-in each day draws a line only you can see.";
      $("pulse-num").textContent = "";
      var dash = "";
      for (var d = 0; d < 7; d++) dash += '<circle cx="' + (padX + d * ((W - 2 * padX) / 6)) + '" cy="' + (H / 2 + Math.sin(d) * 10) + '" r="4" class="pulse-dot-empty"/>';
      svg.innerHTML = '<line x1="' + padX + '" y1="' + H / 2 + '" x2="' + (W - padX) + '" y2="' + H / 2 + '" class="pulse-guide"/>' + dash;
      $("pulse-cta").textContent = list.length ? "Add today" : "Do your first check-in";
      card.hidden = false;
      return;
    }
    var scores = list.map(function (e) { return Number(e.score); });
    var n = scores.length;
    var recent = scores.slice(-Math.min(7, n));
    var before = scores.slice(0, Math.max(0, n - recent.length));
    var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    var ra = avg(recent), delta = before.length ? ra - avg(before) : 0;
    $("pulse-title").textContent = delta >= 0.5 ? "You're feeling more connected" : delta <= -0.5 ? "A little less connected lately" : "Holding steady";
    $("pulse-sub").textContent = delta <= -0.5
      ? "That is useful to notice. A short talk with your coach can help you work out why."
      : "Average " + ra.toFixed(1) + " over your last " + recent.length + " check-ins. Only you can see this.";
    $("pulse-num").innerHTML = ra.toFixed(1) + "<small>/10</small>";
    var min = 1, max = 10;
    var pts = scores.map(function (v, i) {
      return [padX + (n === 1 ? 0 : i * ((W - 2 * padX) / (n - 1))), padY + (1 - (v - min) / (max - min)) * (H - 2 * padY)];
    });
    var path = pts.map(function (p, i) {
      if (i === 0) return "M" + p[0].toFixed(1) + " " + p[1].toFixed(1);
      var q = pts[i - 1], cx = (q[0] + p[0]) / 2;
      return "C" + cx.toFixed(1) + " " + q[1].toFixed(1) + " " + cx.toFixed(1) + " " + p[1].toFixed(1) + " " + p[0].toFixed(1) + " " + p[1].toFixed(1);
    }).join(" ");
    var last = pts[pts.length - 1];
    svg.innerHTML =
      '<defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ee8070" stop-opacity=".35"/><stop offset="1" stop-color="#ee8070" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + path + " L" + last[0].toFixed(1) + " " + H + " L" + pts[0][0].toFixed(1) + " " + H + ' Z" fill="url(#pg)"/>' +
      '<path d="' + path + '" class="pulse-line"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="6" class="pulse-dot"/>';
    var todayKey = ymd(new Date());
    $("pulse-cta").textContent = String(list[list.length - 1].date).slice(0, 10) === todayKey ? "Add a note" : "Check in today";
    card.hidden = false;
  }

  // ---------- daily ritual: last 7 days + streak, with a soft "relight" state (never guilt)
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function renderWeek(checkins) {
    var host = $("week-strip");
    if (!host) return;
    var entries = checkins && Array.isArray(checkins.entries) ? checkins.entries : [];
    var days = {};
    entries.forEach(function (e) { if (e && e.date) days[String(e.date).slice(0, 10)] = true; });
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var doneToday = !!days[ymd(today)];
    var streak = 0, cur = new Date(today);
    if (!doneToday) cur.setDate(cur.getDate() - 1);
    while (days[ymd(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var dots = "";
    var names = ["S", "M", "T", "W", "T", "F", "S"];
    for (var i = 6; i >= 0; i--) {
      var d = new Date(today); d.setDate(d.getDate() - i);
      var on = !!days[ymd(d)];
      dots += '<span class="ws-day' + (on ? " on" : "") + (i === 0 ? " today" : "") + '"><i>' + (on ? "&#10003;" : "") + "</i><em>" + names[d.getDay()] + "</em></span>";
    }
    var msg;
    if (doneToday) msg = streak > 1 ? "<b>" + streak + "-day streak.</b> Nice. See you tomorrow." : "<b>Done for today.</b> Nice work noticing.";
    else if (streak > 0) msg = "<b>Your " + streak + "-day streak is waiting.</b> One minute keeps it going.";
    else msg = "<b>Start a streak.</b> One rating and one question, once a day.";
    host.innerHTML = '<div class="ws-days" aria-hidden="true">' + dots + '</div><p class="ws-msg">' + msg + "</p>";
    host.hidden = false;
  }

  // ---------- "your space": you, your partner, and what the coach knows, floating around the orb
  function short(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function startHref(text) { return "chat.html?new=1&start=" + encodeURIComponent(text); }
  function renderSpace(me, partners, mem, state) {
    var stage = $("space-chips");
    if (!stage) return;
    var p = Array.isArray(partners) && partners[0] ? partners[0] : null;
    var name = (p && p.name) || state.partner || "";
    var mine = ((me && me.name) || "").trim().charAt(0).toUpperCase() || "Y";
    $("sp-me").querySelector("b").textContent = mine;
    if (name) {
      var them = $("sp-them");
      them.querySelector("b").textContent = name.trim().charAt(0).toUpperCase();
      $("sp-them-name").textContent = short(name, 14);
      them.hidden = false;
    }
    var labels = { facts: "About you", patterns: "Pattern", themes: "Theme", preferences: "You prefer", openThreads: "Still open" };
    var items = [];
    if (mem && mem.sections) {
      ["openThreads", "patterns", "facts", "themes", "preferences"].forEach(function (k) {
        (mem.sections[k] || []).slice(0, 2).forEach(function (it) {
          if (it && it.text) items.push({ k: labels[k], t: it.text, href: startHref("Let's talk about this: " + short(it.text, 120) + " ") });
        });
      });
    }
    items = items.slice(0, 6);
    var who = name || "my partner";
    var invites = [
      name ? { k: "Tell me", t: "What is " + name + " like when things are good?", href: startHref("When things are good, " + name + " is ") }
           : { k: "Tell me", t: "Who is this about?", href: startHref("I want to talk about my partner. ") },
      { k: "Tell me", t: "What keeps you up at night?", href: startHref("What keeps me up at night is ") },
      { k: "Tell me", t: "What do you want to change?", href: startHref("I want one thing to change between " + (name ? "me and " + name : "us") + ": ") },
      { k: "Tell me", t: "What happened last?", href: startHref("The last thing that happened between " + (name ? "me and " + name : "us") + " was ") },
    ];
    var chips = items.slice();
    var want = Math.max(4, Math.min(6, items.length + 2));
    for (var i = 0; chips.length < want && i < invites.length; i++) chips.push(Object.assign({ invite: true }, invites[i]));
    stage.innerHTML = chips.map(function (c, n) {
      var d = (n * 0.9 % 4).toFixed(1);
      return '<a class="sp-chip s' + (n + 1) + (c.invite ? " is-invite" : "") + '" style="--d:-' + d + 's" href="' + R.esc(c.href) + '"><small>' + R.esc(c.k) + "</small>" + R.esc(short(c.t, 78)) + "</a>";
    }).join("");
    var cap = $("space-cap");
    if (cap) {
      cap.innerHTML = items.length
        ? 'Private to you. This is what your coach remembers. <a href="#dash-settings" id="space-manage">See or delete anything</a>.'
        : "Private to you. Your coach remembers what you tell it, so you never start from zero.";
      var m = $("space-manage");
      if (m) m.addEventListener("click", function () { var dd = $("dash-settings"); if (dd) dd.open = true; });
    }
    var sits = $("space-sits");
    if (sits) {
      var w = name || "my partner";
      var list = [
        ["Gone quiet", startHref(w.charAt(0).toUpperCase() + w.slice(1) + " has gone quiet. ")],
        ["Same argument again", startHref("We keep having the same argument. ")],
        ["Something hard to say", startHref("I need to say something hard to " + w + ". ")],
        ["A message I might regret", "message.html"],
        ["We just had a fight", "sos.html"],
      ];
      sits.innerHTML = list.map(function (x) { return '<a href="' + R.esc(x[1]) + '" data-sit="' + R.esc(x[0]) + '">' + R.esc(x[0]) + "</a>"; }).join("");
      sits.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-sit]"); if (a) R.track("space_situation", a.getAttribute("data-sit")); });
    }
    var form = $("space-ask");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = ($("space-input").value || "").trim();
        R.track("space_ask", v ? "text" : "empty");
        location.href = v ? startHref(v + " ") : "chat.html?new=1";
      });
    }
  }

  function run(me, convs, checkins, playbook, partners, mem) {
    var state = R.read();
    var real = (Array.isArray(convs) ? convs : []).filter(function (c) {
      return !((c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation"));
    });
    var coachN = real.filter(function (c) { return (c.mode || "coach") === "coach"; }).length;
    var practiceN = real.filter(function (c) { return c.mode === "practice"; }).length;
    var partnerName = (Array.isArray(partners) && partners[0] && partners[0].name) || state.partner || "";

    try { renderWeek(checkins); } catch (e) { /* optional */ }
    try { renderPulse(checkins); } catch (e) { console.error(e); }

    var greet = $("hero-greet");
    if (greet) greet.textContent = greeting();

    // ---------- hero: one action, chosen by what is going on in this person's life
    var planned = state.planned && state.planned.ts ? state.planned : null;
    var now = Date.now();
    var last = real[0];
    var dash = document.querySelector(".dash-simple");
    if (dash && !real.length) dash.classList.add("home-new");
    var chosen = "";
    var who = partnerName || "your partner";
    if (planned && now <= planned.ts) {
      chosen = "planned";
      setHero({
        action: "rehearse-planned",
        title: "You're talking to " + who + " " + planned.label + ". Rehearse it first?",
        lead: "Ten minutes of practice now makes the real conversation feel much easier.",
        cta: "Rehearse it", href: "chat.html?mode=practice",
        secLabel: "Change the plan", secClick: function () { R.write({ planned: null }); location.reload(); },
      });
    } else if (planned && now - planned.ts < 3 * DAY) {
      chosen = "followup";
      setHero({
        action: "followup",
        title: "How did the talk with " + who + " go?",
        lead: "Tell your coach what happened. It will help you work out what to do next.",
        cta: "Tell your coach", href: "chat.html?new=1&start=" + encodeURIComponent("I had the talk with " + who + ". "),
        secLabel: "Not yet", secClick: function () { R.write({ planned: null }); location.reload(); },
      });
    } else if (!real.length) {
      chosen = "new";
      var plan = state.sit && state.sit !== "fight";
      setHero({
        action: "start",
        title: partnerName ? "Ready when you are. Let's start with " + partnerName + "." : "What's going on today?",
        lead: "Pick whatever fits, or just tell your coach in your own words. It stays private.",
        cta: "Start a conversation", href: "chat.html?new=1",
        secLabel: plan ? "See your starting plan" : "Or choose a situation", secHref: "welcome.html",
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
    renderPair(me, partners, state);
    try { renderSpace(me, partners, mem, state); } catch (e) { console.error(e); }
    R.track("home_view", chosen);
    $("home-hero").addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-home-action]");
      if (a) R.track("home_action", a.getAttribute("data-home-action"));
    });

    // ---------- plan a talk (shown only when nothing is planned yet)
    var planEl = $("plan-talk");
    if (planEl) {
      planEl.hidden = !!(planned && now - planned.ts < 3 * DAY) || !real.length;
      planEl.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-when]");
        if (!b) return;
        R.write({ planned: targetFor(b.getAttribute("data-when")) });
        R.track("plan_talk", b.getAttribute("data-when"));
        location.reload();
      });
    }

    // ---------- first week: one step at a time, with a progress ring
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
      fw.innerHTML =
        ringHtml(doneCount, STEPS.length) +
        '<div class="fw-main"><span class="fw-label">Your first week</span>' +
        '<h2 class="fw-title">' + R.esc(cur.title) + "</h2>" +
        '<p class="fw-why">' + R.esc(cur.why) + "</p>" +
        '<div class="fw-actions"><a class="btn btn-primary btn-sm" href="' + cur.href + '" data-fw="' + cur.key + '">' + R.esc(cur.cta) + '</a>' +
        '<button type="button" class="fw-skip" id="fw-skip">Not now</button></div></div>';
      fw.hidden = false;
      animateRing(fw);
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

    // ---------- what the coach remembers
    renderMemory(mem, partners, state, real.length > 0);

    // ---------- Pro: only for the free plan, only after the person has had a first real conversation
    var pro = $("pro-show");
    if (pro && me && me.plan === "free" && real.length >= 1) {
      var who2 = pro.querySelector(".pro-who");
      if (who2) who2.textContent = partnerName || "your partner";
      var btn = $("pro-trial");
      if (me.trialEligible === false) btn.textContent = "Upgrade to Pro";
      pro.hidden = false;
      R.track("pro_showcase_view", "home");
      btn.addEventListener("click", function () {
        R.track("pro_showcase_click", "home");
        var orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Redirecting to checkout…";
        if (typeof startCheckout === "function") {
          startCheckout("pro").finally(function () { btn.disabled = false; btn.textContent = orig; });
        }
      });
    }

    reveal();
  }

  // ---------- gentle entrance animation (content is visible without JS)
  function reveal() {
    if (reduce || !("IntersectionObserver" in window)) return;
    var sels = ["#home-hero", "#plan-talk", "#first-week", "#explore-card .modes-grid-core .mode-card", ".after-fight-strip", "#remember-card", "#pro-show", "#convos-card", "#checkin-card"];
    var els = [];
    sels.forEach(function (s) { document.querySelectorAll(s).forEach(function (e) { els.push(e); }); });
    document.body.classList.add("wow-ready");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    els.forEach(function (e, i) {
      e.classList.add("reveal");
      e.style.setProperty("--d", ((i % 4) * 90) + "ms");
      io.observe(e);
    });
    // safety net: never leave anything hidden
    setTimeout(function () { els.forEach(function (e) { e.classList.add("in"); }); }, 2800);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (typeof authFetch !== "function" || !$("home-hero")) return;
    Promise.all([
      json(authFetch("/api/me")),
      json(authFetch("/api/conversations")),
      json(authFetch("/api/checkin/history")),
      json(authFetch("/api/playbook")),
      json(authFetch("/api/partners")),
      json(authFetch("/api/memory")),
    ]).then(function (r) {
      try { run(r[0], r[1], r[2], r[3], r[4], r[5]); } catch (e) { console.error(e); }
    });
  });
})();
