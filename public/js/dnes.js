/* Today: one thing your coach suggests right now, chosen from what is going on in your life,
 * plus your gentle weekly rhythm (Monday plan, daily check-in, Sunday look-back) and your pulse.
 * All rules, no AI call. Reads data the app already has. If anything fails the page still shows a start button. */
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
    { key: "daily", title: "Do your first daily check-in", why: "One rating and one question. It helps you notice how things really are.", cta: "Check in", href: "#checkin-card" },
    { key: "playbook", title: "Try one small thing", why: "Save a tip from your coach and see what actually works for you.", cta: "Open Playbook", href: "playbook.html" },
  ];

  // ---------- small helpers
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function json(p) { return p.then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function short(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }
  function startHref(text) { return "chat.html?new=1&start=" + encodeURIComponent(text); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function ago(iso) {
    var d = Date.now() - new Date(iso).getTime();
    if (!isFinite(d) || d < 0) return "";
    var h = Math.floor(d / 3600000);
    if (h < 1) return "just now";
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    var days = Math.floor(h / 24);
    return days === 1 ? "yesterday" : days + " days ago";
  }
  function endOfDay(offsetDays) { var d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime() + offsetDays * DAY; }
  function targetFor(when) {
    if (when === "today") return { ts: endOfDay(0), label: "tonight" };
    if (when === "tomorrow") return { ts: endOfDay(1), label: "tomorrow" };
    var d = new Date();
    var toSat = (6 - d.getDay() + 7) % 7;
    if (toSat === 0 && d.getHours() >= 20) toSat = 7;
    return { ts: endOfDay(toSat), label: toSat === 0 ? "today" : "this weekend" };
  }
  function greeting() {
    var h = new Date().getHours();
    return h < 5 ? "Still up," : h < 12 ? "Good morning," : h < 18 ? "Good afternoon," : "Good evening,";
  }
  function mondayKey(d) {
    var x = new Date(d); x.setHours(12, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return ymd(x);
  }

  // ---------- the check-ins, boiled down once
  function digest(checkins) {
    var entries = checkins && Array.isArray(checkins.entries) ? checkins.entries.filter(function (e) { return e && e.date; }) : [];
    entries.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
    var days = {};
    entries.forEach(function (e) { days[String(e.date).slice(0, 10)] = true; });
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var doneToday = !!days[ymd(today)];
    var streak = 0, cur = new Date(today);
    if (!doneToday) cur.setDate(cur.getDate() - 1);
    while (days[ymd(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var scores = entries.filter(function (e) { return isFinite(Number(e.score)); }).map(function (e) { return Number(e.score); });
    return { entries: entries, days: days, doneToday: doneToday, streak: streak, scores: scores };
  }

  // ---------- the one suggestion
  function candidates(c) {
    var out = [];
    var who = c.partnerName || "your partner";
    var Who = cap(who);
    var withW = c.solo ? "" : " with " + who;
    var now = Date.now();

    if (c.planned && now <= c.planned.ts) {
      out.push({
        id: "planned", kicker: "You have a talk coming up",
        title: "You're talking to " + who + " " + c.planned.label + ". Rehearse it first?",
        lead: "Ten minutes of practice now makes the real conversation feel much easier.",
        why: "Because you told me about it " + (c.planned.label === "tonight" ? "today" : "earlier") + ".",
        cta: "Rehearse it", href: "chat.html?mode=practice",
        sec: { label: "Change the plan", click: function () { R.write({ planned: null }); location.reload(); } },
      });
    } else if (c.planned && now - c.planned.ts < 3 * DAY) {
      out.push({
        id: "followup", kicker: "How did it go?",
        title: "How did the talk with " + who + " go?",
        lead: "Tell your coach what happened. It will help you work out what to do next.",
        why: "You planned this talk for " + c.planned.label + ".",
        cta: "Tell your coach", href: startHref("I had the talk with " + who + ". "),
        sec: { label: "Not yet", click: function () { R.write({ planned: null }); location.reload(); } },
      });
    }

    if (!c.real.length) {
      var plan = c.state.sit && c.state.sit !== "fight";
      out.push({
        id: "new", kicker: "Let's begin",
        title: c.partnerName ? "Ready when you are. Let's start with " + c.partnerName + "." : "What's going on today?",
        lead: "Pick whatever fits, or just tell your coach in your own words. It stays private.",
        why: "",
        cta: "Start a conversation", href: "chat.html?new=1",
        sec: { label: plan ? "See your starting plan" : "Or choose a situation", href: "welcome.html" },
      });
    }

    var s = c.ci.scores;
    if (s.length >= 3) {
      var last3 = s.slice(-3);
      var avg3 = last3.reduce(function (a, b) { return a + b; }, 0) / 3;
      var prev = s.slice(0, -3);
      var avgPrev = prev.length ? prev.reduce(function (a, b) { return a + b; }, 0) / prev.length : avg3;
      if (avg3 <= 4.5 || avgPrev - avg3 >= 1.5) {
        out.push({
          id: "lowpulse", kicker: "I noticed something",
          title: "The last few days have felt harder.",
          lead: "Want to talk through what has been going on" + (c.partnerName ? " with " + c.partnerName : "") + "?",
          why: "Your last three check-ins were " + last3.join(", ") + " out of 10.",
          cta: "Talk it through", href: startHref("The last few days have felt harder between us. "),
        });
      }
    }

    if (c.ci.entries.length && !c.ci.doneToday) {
      out.push({
        id: "checkin", kicker: "Your daily check-in",
        title: "How connected did you feel today?",
        lead: "One rating and one question. It takes about thirty seconds.",
        why: c.ci.streak > 0 ? "Your " + c.ci.streak + "-day streak is waiting. No pressure." : "",
        cta: "Check in", href: "#checkin-card", scroll: true,
      });
    }

    var dow = new Date().getDay();
    if (dow === 0 && !c.wk.review && c.real.length) {
      out.push({
        id: "review", kicker: "Sunday look-back",
        title: "Look back on your week" + (c.partnerName ? " with " + c.partnerName : "") + "?",
        lead: "Five minutes to see what worked, what didn't, and what to carry into Monday.",
        why: "Part of your weekly rhythm.",
        cta: "Look back", href: startHref("Let's look back on this week" + withW + ". What went well, and what should I do differently? "),
        mark: "review",
      });
    }
    if ((dow === 1 || dow === 2) && !c.wk.plan && c.real.length) {
      out.push({
        id: "plan", kicker: "New week",
        title: "Choose one small thing for this week.",
        lead: (c.solo ? "One small thing to work on." : "One thing to try with " + who + ".") + " Your coach will help you pick it and check in later.",
        why: "Part of your weekly rhythm.",
        cta: "Plan my week", href: startHref("Help me choose one small thing to focus on" + withW + " this week. "),
        mark: "plan",
      });
    }

    var doneMap = {
      coach: c.coachN >= 1, message: !!c.state.mc, practice: c.practiceN >= 1,
      daily: c.ci.entries.length > 0, playbook: c.playbookN >= 1,
    };
    var skipped = Array.isArray(c.state.skip) ? c.state.skip : [];
    var doneCount = STEPS.filter(function (x) { return doneMap[x.key]; }).length;
    var step = STEPS.filter(function (x) { return !doneMap[x.key] && skipped.indexOf(x.key) === -1; })[0];
    if (step && c.age <= 14 && doneCount < STEPS.length && c.real.length) {
      out.push({
        id: "firstweek", kicker: "Your first week · " + doneCount + " of " + STEPS.length,
        title: step.title, lead: step.why, why: "",
        cta: step.cta, href: step.href, scroll: step.href.charAt(0) === "#", step: step.key,
        sec: { label: "Not now", click: function () { R.write({ skip: skipped.concat([step.key]) }); R.track("firstweek_skip", step.key); location.reload(); } },
      });
    }

    var lastC = c.real[0];
    if (lastC && now - new Date(lastC.updatedAt).getTime() < 3 * DAY) {
      out.push({
        id: "continue", kicker: "Pick up where you left off",
        title: "“" + short(lastC.title || "your last conversation", 70) + "”",
        lead: "You talked " + ago(lastC.updatedAt) + ". Your coach remembers where you stopped.",
        why: "",
        cta: "Continue", href: "chat.html?c=" + encodeURIComponent(lastC.id),
        sec: { label: "Start something new", href: "chat.html?new=1" },
      });
    }

    var threads = c.mem && c.mem.sections && c.mem.sections.openThreads;
    if (threads && threads[0] && threads[0].text && c.real.length) {
      out.push({
        id: "thread", kicker: "Still open",
        title: "Want to pick this up again?",
        lead: "“" + short(threads[0].text, 110) + "”",
        why: "From what you told me earlier. Only you can see this.",
        cta: "Pick it up", href: startHref("Let's pick this up again: " + short(threads[0].text, 120) + " "),
      });
    }

    if (!c.wk.plan && c.real.length && !out.some(function (x) { return x.id === "plan"; })) {
      out.push({
        id: "plan", kicker: "This week",
        title: "Choose one small thing for this week.",
        lead: (c.solo ? "One small thing to work on." : "One thing to try with " + who + ".") + " Your coach will help you pick it.",
        why: "Part of your weekly rhythm.",
        cta: "Plan my week", href: startHref("Help me choose one small thing to focus on" + withW + " this week. "),
        mark: "plan",
      });
    }

    out.push({
      id: "talk", kicker: "Today",
      title: c.real.length ? (c.solo ? "How are you doing today?" : "How are things between you and " + who + "?") : "What's on your mind?",
      lead: "A minute is enough. Say what's on your mind and your coach takes it from there.",
      why: "",
      cta: "Start a conversation", href: "chat.html?new=1",
    });
    return out;
  }

  // ---------- paint the card
  var cards = [], idx = 0, ctxRef = null;
  function paint() {
    var o = cards[idx] || cards[0];
    var root = $("home-hero");
    root.setAttribute("data-state", o.id);
    $("tc-kicker").textContent = o.kicker;
    $("hero-title").textContent = o.title;
    $("hero-lead").textContent = o.lead || "";
    $("hero-lead").hidden = !o.lead;
    var why = $("tc-why");
    why.textContent = o.why || "";
    why.hidden = !o.why;
    var p = $("hero-primary");
    p.textContent = o.cta;
    p.setAttribute("href", o.href);
    p.setAttribute("data-home-action", o.id);
    p.onclick = function (e) {
      if (o.mark) { var wk = ctxRef.wk; wk[o.mark] = true; R.write({ wk: wk }); R.track(o.mark === "plan" ? "plan_week" : "week_review", "today"); }
      if (o.scroll) {
        e.preventDefault();
        var t = document.querySelector(o.href);
        if (t) { t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); t.classList.add("pulse-attn"); setTimeout(function () { t.classList.remove("pulse-attn"); }, 1800); }
      }
    };
    var s = $("hero-secondary");
    if (o.sec) {
      s.textContent = o.sec.label;
      s.hidden = false;
      if (o.sec.click) { s.setAttribute("href", "#"); s.onclick = function (e) { e.preventDefault(); o.sec.click(); }; }
      else { s.setAttribute("href", o.sec.href); s.onclick = null; }
    } else { s.hidden = true; }
    var el = $("tc-else");
    el.hidden = cards.length < 2;
  }

  // ---------- "what I remember": a few chips on the card
  function renderRemember(mem, partners, state, hasConvs) {
    var host = $("tc-mem");
    if (!host) return;
    var items = [];
    if (mem && mem.sections) {
      ["openThreads", "patterns", "facts", "themes", "preferences"].forEach(function (k) {
        (mem.sections[k] || []).slice(0, 1).forEach(function (it) { if (it && it.text) items.push(it.text); });
      });
    }
    items = items.slice(0, 3);
    if (!items.length) {
      if (hasConvs) { host.innerHTML = '<span class="tm-label">Remembering</span><span class="tm-empty">Nothing yet. As you talk, I keep a short private list so you never explain twice.</span>'; host.hidden = false; }
      return;
    }
    host.innerHTML = '<span class="tm-label"><i></i>I remember</span>' +
      items.map(function (t) { return '<a class="tm-chip" href="my.html#memory" data-no-i18n>' + R.esc(short(t, 52)) + "</a>"; }).join("") +
      '<a class="tm-all" href="my.html#memory">Everything</a>';
    host.hidden = false;
  }

  // ---------- quick ask + situations (the shortest path to a conversation)
  function renderAsk(partnerName, solo) {
    var form = $("space-ask");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = ($("space-input").value || "").trim();
        R.track("space_ask", v ? "text" : "empty");
        location.href = v ? startHref(v + " ") : "chat.html?new=1";
      });
    }
    var sits = $("space-sits");
    if (sits) {
      var w = partnerName || "my partner";
      var list = solo ? [
        ["I miss my ex", startHref("I can't stop thinking about my ex. ")],
        ["Dating feels confusing", startHref("Dating feels confusing right now. ")],
        ["Same pattern again", startHref("I keep repeating the same pattern in relationships. ")],
        ["A message I might regret", "message.html"],
      ] : [
        ["Gone quiet", startHref(cap(w) + " has gone quiet. ")],
        ["Same argument again", startHref("We keep having the same argument. ")],
        ["Something hard to say", startHref("I need to say something hard to " + w + ". ")],
        ["A message I might regret", "message.html"],
      ];
      sits.innerHTML = list.map(function (x) { return '<a href="' + R.esc(x[1]) + '" data-sit="' + R.esc(x[0]) + '">' + R.esc(x[0]) + "</a>"; }).join("");
      sits.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-sit]"); if (a) R.track("space_situation", a.getAttribute("data-sit")); });
    }
  }

  // ---------- the weekly rhythm
  function renderRhythm(c) {
    var host = $("rhythm");
    if (!host) return;
    var who = c.partnerName || "your partner";
    var withW = c.solo ? "" : " with " + who;
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var dow = today.getDay();
    var monday = new Date(today); monday.setDate(monday.getDate() - ((dow + 6) % 7));
    var names = ["M", "T", "W", "T", "F", "S", "S"];
    var dots = "", count = 0;
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday); d.setDate(d.getDate() + i);
      var on = !!c.ci.days[ymd(d)];
      if (on) count++;
      var isToday = ymd(d) === ymd(today);
      var future = d > today && !isToday;
      dots += '<span class="rh-dot' + (on ? " on" : "") + (isToday ? " is-today" : "") + (future ? " future" : "") + '"><i>' + (on ? "&#10003;" : "") + "</i><em>" + names[i] + "</em></span>";
    }
    var sunday = dow === 0, early = dow === 1 || dow === 2;
    var planDone = !!c.wk.plan, revDone = !!c.wk.review;
    function step(cls, state, tag, title, text, action) {
      return '<li class="rh-step ' + cls + (state ? " " + state : "") + '"><span class="rh-mark" aria-hidden="true">' + (state === "is-done" ? "&#10003;" : "") + '</span><div class="rh-main"><span class="rh-tag">' + tag + "</span><b>" + title + "</b>" + text + (action || "") + "</div></li>";
    }
    var html = "";
    html += step("rh-plan", planDone ? "is-done" : early ? "is-now" : "", "Start of the week", "Plan",
      "<p>" + (planDone ? "One small thing chosen. Ask your coach how it's going anytime." : (c.solo ? "Choose one small thing to work on." : "Choose one small thing to try with " + R.esc(who) + ".")) + "</p>",
      planDone ? "" : '<a class="rh-link" href="' + startHref("Help me choose one small thing to focus on" + withW + " this week. ") + '" data-rh="plan">Plan my week</a>');
    html += step("rh-daily", c.ci.doneToday ? "is-done" : "", "Every day", "Check in",
      '<div class="rh-dots" aria-label="' + count + ' of 7 days checked in">' + dots + "</div><p>" + (c.ci.doneToday ? (c.ci.streak > 1 ? "<b>" + c.ci.streak + "-day streak.</b> See you tomorrow." : "Done for today. Nice work noticing.") : c.ci.streak > 0 ? "Your " + c.ci.streak + "-day streak is waiting." : "One rating and one question, once a day.") + "</p>",
      c.ci.doneToday ? "" : '<a class="rh-link" href="#checkin-card" data-rh="daily">Check in</a>');
    html += step("rh-review", revDone ? "is-done" : sunday ? "is-now" : "", "End of the week", "Look back",
      "<p>" + (revDone ? "Looked back. Carry one thing into Monday." : "Five minutes to see what worked and what to carry into Monday.") + "</p>",
      revDone ? "" : '<a class="rh-link' + (sunday ? "" : " is-soft") + '" href="' + startHref("Let's look back on this week" + withW + ". What went well, and what should I do differently? ") + '" data-rh="review">Look back</a>');
    host.querySelector(".rh-steps").innerHTML = html;
    var range = $("rh-range");
    if (range) {
      var sun = new Date(monday); sun.setDate(sun.getDate() + 6);
      var fmt = function (d) { return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
      range.textContent = fmt(monday) + " – " + fmt(sun);
    }
    host.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-rh]");
      if (!a) return;
      var k = a.getAttribute("data-rh");
      R.track("rhythm_click", k);
      if (k === "plan" || k === "review") { var wk = c.wk; wk[k] = true; R.write({ wk: wk }); }
      if (k === "daily") {
        e.preventDefault();
        var t = $("checkin-card");
        if (t) { t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); t.classList.add("pulse-attn"); setTimeout(function () { t.classList.remove("pulse-attn"); }, 1800); }
      }
    });
    host.hidden = false;
  }

  // ---------- connection pulse: the daily ratings as one calm line
  function renderPulse(ci) {
    var card = $("pulse-card");
    if (!card || !ci.entries.length) return;
    var list = ci.entries.filter(function (e) { return isFinite(Number(e.score)); }).slice(-21);
    var svg = $("pulse-svg");
    var W = 600, H = 120, padX = 14, padY = 16;
    if (list.length < 2) {
      $("pulse-title").textContent = "Watch your connection over time";
      $("pulse-sub").textContent = list.length ? "One more check-in and your line appears here." : "A one-minute check-in each day draws a line only you can see.";
      $("pulse-num").textContent = "";
      var dash = "";
      for (var d = 0; d < 7; d++) dash += '<circle cx="' + (padX + d * ((W - 2 * padX) / 6)) + '" cy="' + (H / 2 + Math.sin(d) * 10) + '" r="4" class="pulse-dot-empty"/>';
      svg.innerHTML = '<line x1="' + padX + '" y1="' + H / 2 + '" x2="' + (W - padX) + '" y2="' + H / 2 + '" class="pulse-guide"/>' + dash;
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
    var pts = scores.map(function (v, i) {
      return [padX + (n === 1 ? 0 : i * ((W - 2 * padX) / (n - 1))), padY + (1 - (v - 1) / 9) * (H - 2 * padY)];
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
    card.hidden = false;
  }

  // ---------- daily check-in, inline (same form as the Daily page)
  var ciReady = Promise.resolve(false);

  // ---------- the daily question opens by itself the first time you land here each day
  var dqOpen = false, dqSaved = false, dqRestore = null;
  function dqKey() { try { return localStorage.getItem("rai_dq_day") || ""; } catch (e) { return ""; } }
  function closeDaily() {
    var m = $("dq-modal");
    if (!m || !dqOpen) return;
    dqOpen = false;
    document.documentElement.classList.remove("dq-lock");
    document.removeEventListener("keydown", dqKeys);
    var card = $("checkin-card");
    if (card && dqRestore && dqRestore.parent) {
      dqRestore.parent.insertBefore(card, dqRestore.next);
      card.style.display = dqRestore.inline && !dqSaved && $("checkin-save-btn") ? "block" : "none";
      var close = card.querySelector(".dq-close"); if (close) close.remove();
    }
    m.classList.remove("in");
    setTimeout(function () { m.remove(); if (dqSaved) location.reload(); }, 220);
  }
  function dqKeys(e) { if (e.key === "Escape") closeDaily(); }
  function openDaily(card, inline) {
    if (dqOpen || !card) return;
    dqOpen = true;
    dqRestore = { parent: card.parentNode, next: card.nextSibling, inline: inline };
    var m = document.createElement("div");
    m.id = "dq-modal"; m.className = "dq-modal";
    m.innerHTML = '<div class="dq-backdrop" data-dq-close></div><div class="dq-sheet" role="dialog" aria-modal="true" aria-label="Your daily question" tabindex="-1"><p class="dq-kicker">' + greeting() + ' ' + R.esc(((ctxRef && ctxRef.me && ctxRef.me.name) || "").trim().split(/\s+/)[0] || "there") + '</p></div>';
    var sheet = m.querySelector(".dq-sheet");
    sheet.appendChild(card);
    card.style.display = "block";
    var later = document.createElement("button");
    later.type = "button"; later.className = "dq-close"; later.textContent = "Not now";
    card.appendChild(later);
    m.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-dq-close]")) closeDaily(); });
    later.addEventListener("click", closeDaily);
    document.body.appendChild(m);
    document.documentElement.classList.add("dq-lock");
    document.addEventListener("keydown", dqKeys);
    requestAnimationFrame(function () { m.classList.add("in"); try { sheet.focus({ preventScroll: true }); } catch (e) { /* ignore */ } });
  }
  function maybeDaily(card, inline) {
    var today = ymd(new Date());
    if (dqKey() === today) return;
    try { localStorage.setItem("rai_dq_day", today); } catch (e) { /* ignore */ }
    if (!$("checkin-save-btn")) return; // already answered or skipped today
    if (new URLSearchParams(location.search).get("upgraded") === "1") return;
    setTimeout(function () { openDaily(card, inline); }, 700);
  }
  function loadCheckin() {
    var card = $("checkin-card");
    if (!card || typeof mountCheckin !== "function") return;
    ciReady = mountCheckin({ body: $("checkin-body"), streak: $("streak-badge"), onSaved: function () { dqSaved = true; if (dqOpen) setTimeout(closeDaily, 1700); } }).then(function (ok) { return !!ok; }).catch(function () { return false; });
  }

  function run(me, convs, checkins, playbook, partners, mem) {
    var state = R.read();
    var real = (Array.isArray(convs) ? convs : []).filter(function (c) {
      return !((c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation"));
    });
    var partnerName = (Array.isArray(partners) && partners[0] && partners[0].name) || state.partner || "";
    var now = Date.now();
    var thisWeek = mondayKey(new Date());
    var wk = state.wk && state.wk.k === thisWeek ? state.wk : { k: thisWeek };
    var ci = digest(checkins);
    var playbookN = playbook ? ["active", "worked", "didntHelp", "notTried"].reduce(function (n, k) { return n + (Array.isArray(playbook[k]) ? playbook[k].length : 0); }, 0) : 0;
    var c = {
      me: me, real: real, state: state, partnerName: partnerName, mem: mem, ci: ci, wk: wk, playbookN: playbookN,
      coachN: real.filter(function (x) { return (x.mode || "coach") === "coach"; }).length,
      practiceN: real.filter(function (x) { return x.mode === "practice"; }).length,
      planned: state.planned && state.planned.ts ? state.planned : null,
      profile: me && me.profile ? me.profile : null,
      solo: !!(me && me.profile && (me.profile.status === "single" || me.profile.status === "separated")),
      age: me && me.createdAt ? (now - new Date(me.createdAt).getTime()) / DAY : 0,
    };
    ctxRef = c;

    var greet = $("hero-greet");
    if (greet) greet.textContent = greeting();
    var dateEl = $("today-date");
    if (dateEl) dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    if (!real.length) { var m = document.querySelector(".today"); if (m) m.classList.add("home-new"); }

    try { cards = candidates(c); } catch (e) { console.error(e); cards = []; }
    if (!cards.length) cards = [{ id: "talk", kicker: "Today", title: "What's on your mind?", lead: "", why: "", cta: "Start a conversation", href: "chat.html?new=1" }];
    try { idx = Math.min(cards.length - 1, Number(sessionStorage.getItem("rai_today_i") || 0) || 0); } catch (e) { idx = 0; }
    paint();
    R.track("home_view", cards[idx].id);
    $("home-hero").addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-home-action]");
      if (a) { R.track("home_action", a.getAttribute("data-home-action")); var cur = cards[idx]; if (cur && cur.step) R.track("firstweek_step", cur.step); }
    });
    $("tc-else").addEventListener("click", function () {
      idx = (idx + 1) % cards.length;
      try { sessionStorage.setItem("rai_today_i", String(idx)); } catch (e) { /* ignore */ }
      R.track("today_else", cards[idx].id);
      var root = $("home-hero");
      root.classList.remove("swap"); void root.offsetWidth; root.classList.add("swap");
      paint();
    });

    renderRemember(mem, partners, state, real.length > 0);
    renderAsk(partnerName, c.solo);

    // plan a talk (only when nothing is planned yet)
    var planEl = $("plan-talk");
    if (planEl) {
      planEl.hidden = !!(c.planned && now - c.planned.ts < 3 * DAY) || !real.length || c.solo;
      planEl.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-when]");
        if (!b) return;
        R.write({ planned: targetFor(b.getAttribute("data-when")) });
        R.track("plan_talk", b.getAttribute("data-when"));
        location.reload();
      });
    }

    if (real.length) { try { renderRhythm(c); } catch (e) { console.error(e); } }
    // the check-in form only appears when it is useful: after a first conversation, until today's is done
    ciReady.then(function (ok) {
      var card = $("checkin-card");
      var inline = !!(ok && real.length && !ci.doneToday);
      if (card) card.style.display = inline ? "block" : "none";
      if (ok && card) maybeDaily(card, inline);
    });
    try { renderPulse(ci); } catch (e) { console.error(e); }

    // Pro: only for the free plan, only after a first real conversation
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
        if (typeof startCheckout === "function") startCheckout("pro").finally(function () { btn.disabled = false; btn.textContent = orig; });
      });
    }
    reveal();
  }

  function reveal() {
    if (reduce || !("IntersectionObserver" in window)) return;
    var els = [];
    ["#home-hero", "#rhythm", "#checkin-card", "#pulse-card", "#pro-show"].forEach(function (s) { document.querySelectorAll(s).forEach(function (e) { els.push(e); }); });
    document.body.classList.add("wow-ready");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    els.forEach(function (e, i) { e.classList.add("reveal"); e.style.setProperty("--d", ((i % 4) * 90) + "ms"); io.observe(e); });
    setTimeout(function () { els.forEach(function (e) { e.classList.add("in"); }); }, 2800);
  }

  // The optional quiz opens right after sign-in, once. Answering or skipping (here or on another device) ends it.
  // The quiz opens by itself only the first time a NEW account lands here (server decides: quizEligible).
  // Everyone else (existing users, people who saw it, skipped or answered it) never gets it pushed again.
  function quizGate(me) {
    var flag = "";
    try { flag = localStorage.getItem("rai_quiz_v1") || ""; } catch (e) { /* ignore */ }
    if (me && me.profile && me.profile.state) {
      try { localStorage.setItem("rai_quiz_v1", me.profile.state === "done" ? "done" : "skip"); } catch (e) { /* ignore */ }
      return false;
    }
    if (!me || new URLSearchParams(location.search).get("upgraded") === "1") return false;
    if (me.quizEligible !== true) {
      if (me.quizEligible === false) { try { localStorage.setItem("rai_quiz_v1", flag || "skip"); } catch (e) { /* ignore */ } }
      return false;
    }
    return !flag;
  }

  document.addEventListener("DOMContentLoaded", function () {
    setTimeout(function () { document.documentElement.classList.remove("quiz-pending"); }, 3500);
    if (typeof requireAuth === "function") requireAuth();
    if (typeof authFetch !== "function" || !$("home-hero")) return;
    if (new URLSearchParams(location.search).get("upgraded") === "1") {
      var b = document.createElement("p");
      b.className = "success-banner today-banner";
      b.textContent = "You're upgraded! It may take a few seconds to show up under Us.";
      var main = document.querySelector(".today");
      if (main) main.insertBefore(b, main.firstChild);
      try { history.replaceState({}, "", "dashboard.html"); } catch (e) { /* ignore */ }
    }
    loadCheckin();
    Promise.all([
      json(authFetch("/api/me")),
      json(authFetch("/api/conversations")),
      json(authFetch("/api/checkin/history")),
      json(authFetch("/api/playbook")),
      json(authFetch("/api/partners")),
      json(authFetch("/api/memory")),
    ]).then(function (r) {
      var me = r[0];
      if (quizGate(me)) { location.replace("welcome.html?from=login"); return; }
      document.documentElement.classList.remove("quiz-pending");
      if (me) {
        var hn = $("hero-name");
        if (hn) hn.textContent = (me.name || "").trim().split(/\s+/)[0] || "there";
        if (me.isAdmin) { var ad = $("nav-admin"); if (ad) ad.style.display = "inline"; }
      }
      try { run(me, r[1], r[2], r[3], r[4], r[5]); } catch (e) { console.error(e); }
    });
  });
})();
