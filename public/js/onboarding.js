/* First-run quiz: a few optional questions about the person's situation, one per screen.
 * Every question can be skipped, and the whole quiz can be skipped at any time.
 * Answers are saved to the account (POST /api/me/profile) so the coach can use them,
 * and they are used here to
 *   - compose the first message for the coach (editable, nothing is sent automatically),
 *   - set up a private partner profile when a name is given,
 *   - personalise Today ("you and Sam").
 * Opened right after sign-in until the person has answered or skipped it once.
 * "?edit=1" re-opens it from the Us page with the saved answers filled in and no plan at the end. */
(function () {
  "use strict";
  if (typeof requireAuth === "function") requireAuth();
  var R = window.RAI || { read: function () { return {}; }, write: function () {}, track: function () {}, esc: String };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EDIT = new URLSearchParams(location.search).get("edit") === "1";
  var LS_FLAG = "rai_quiz_v1";

  // greeting name
  var firstName = "";
  try {
    var u = getUser();
    var first = u && u.name ? String(u.name).trim().split(/\s+/)[0] : "";
    var local = u && u.email ? String(u.email).split("@")[0].toLowerCase() : "";
    if (first && first.toLowerCase() !== local) firstName = first;
  } catch (e) { /* ignore */ }

  // ---------- what we ask
  var ICON = {
    quiet: '<path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>',
    argument: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
    hardtalk: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
    message: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/><path d="M8 9h8M8 13h5"/>',
    fight: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
    other: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>',
    ex: '<path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    dating: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
    pattern: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
  };
  function partnered(a) { return a.status === "together" || a.status === "married" || a.status === "complicated"; }
  function solo(a) { return a.status === "single" || a.status === "separated"; }

  var QUESTIONS = [
    {
      id: "status", type: "single", when: function () { return true; },
      title: function () { return "Where are you in love right now?"; },
      help: "Every question is optional. Skip anything you would rather not say.",
      opts: [["together", "In a relationship"], ["married", "Married or engaged"], ["complicated", "It’s complicated"], ["separated", "Recently separated"], ["single", "Single"]],
    },
    {
      id: "partner", type: "partner", when: partnered,
      title: function () { return "Who is your partner?"; },
      help: "A first name is enough. It lets your coach talk about them, not about “your partner”.",
    },
    {
      id: "length", type: "single", when: partnered,
      title: function (a) { return a.partnerName ? "How long have you and " + a.partnerName + " been together?" : "How long have you been together?"; },
      help: "",
      opts: [["dating", "Just started dating"], ["under1", "Under a year"], ["1to5", "1 to 5 years"], ["over5", "Over 5 years"]],
    },
    {
      id: "shape", type: "multi", when: partnered,
      title: function () { return "Anything that shapes your situation?"; },
      help: "Pick any that fit, or none.",
      opts: [["cohabit", "We live together"], ["distance", "Long distance"], ["kids", "We have children"], ["change", "A big life change lately"]],
    },
    {
      id: "you", type: "you", when: function () { return true; },
      title: function () { return "A little about you"; },
      help: "Helps your coach use the right words for you. Never used to guess what you are like.",
    },
    {
      id: "style", type: "single", when: function () { return true; },
      title: function (a) { return solo(a) ? "When a relationship gets tense, you usually…" : "When things get tense, you usually…"; },
      help: "There is no wrong answer.",
      opts: [["withdraw", "Go quiet and pull back"], ["pursue", "Get upset and want to talk now"], ["fix", "Try to fix it right away"], ["avoid", "Avoid the topic"], ["depends", "It depends on the day"]],
    },
    {
      id: "goal", type: "single", when: function () { return true; },
      title: function () { return "What would help most?"; },
      help: "Pick the closest one. You can change your mind any time.",
      opts: function (a) {
        return solo(a)
          ? [["understand", "Understand my patterns"], ["heal", "Heal and move forward"], ["dating", "Feel clear about dating"], ["say", "Say things better"]]
          : [["understand", "Understand what is going on"], ["stop", "Stop the same fights"], ["say", "Know what to say"], ["closer", "Feel close again"], ["decide", "Think through a decision"]];
      },
    },
    {
      id: "sit", type: "cards", when: function () { return true; },
      title: function () { return "What is going on right now?"; },
      help: "Your coach starts here. You can always talk about something else.",
      opts: function (a) {
        return solo(a)
          ? [["ex", "I can’t stop thinking about my ex", "Make sense of it and move forward."], ["dating", "Dating feels confusing", "Work out what you want and what to say."], ["pattern", "I keep repeating the same pattern", "See it clearly and find a way out."], ["other", "Something else", "Tell your coach in your own words."]]
          : [["quiet", "My partner has gone quiet", "Work out what is going on and how to bring it up."], ["argument", "We keep having the same argument", "See the pattern and find a way out of it."], ["hardtalk", "I need to say something hard", "Rehearse it first. The AI plays your partner."], ["message", "I am about to send a message I might regret", "Paste it and see how it may land."], ["fight", "We just had a fight", "A calm guide first. No questions."], ["other", "Something else", "Just tell your coach in your own words."]];
      },
    },
  ];
  var GENDERS = [["woman", "Woman"], ["man", "Man"], ["nonbinary", "Non-binary"], ["private", "Prefer not to say"]];
  var AGES = [["18-24", "18–24"], ["25-34", "25–34"], ["35-44", "35–44"], ["45-54", "45–54"], ["55+", "55+"]];
  var PRONOUNS = [["she", "She / her"], ["he", "He / him"], ["they", "They / them"], ["name", "Just use their name"]];

  var LENGTH_LABEL = { dating: "Just started dating", under1: "Under a year", "1to5": "1 to 5 years", over5: "Over 5 years" };
  var LENGTH_SENT = { dating: "We’ve just started dating.", under1: "We’ve been together under a year.", "1to5": "We’ve been together 1 to 5 years.", over5: "We’ve been together over 5 years." };
  var GOAL = {
    understand: { sentence: "I want to understand what’s going on.", line: "work out what is really going on" },
    stop: { sentence: "I want the fights to stop.", line: "break the pattern of the same fights" },
    say: { sentence: "I need to know what to say.", line: "know exactly what to say" },
    decide: { sentence: "I need to decide something.", line: "think clearly about a decision" },
    closer: { sentence: "I want us to feel close again.", line: "feel close again" },
    heal: { sentence: "I want to heal and move forward.", line: "heal and move forward" },
    dating: { sentence: "I want to feel clear about dating.", line: "feel clear and confident about dating" },
  };
  var KEYS = ["status", "partnerName", "partnerPronouns", "length", "shape", "gender", "age", "style", "goal", "sit"];

  // ---------- state
  var ans = {};
  var idx = 0;
  var list = [];
  var saveTimer = null;
  var finished = false;
  var steps = $$(".wz-step");
  function applicable() { return QUESTIONS.filter(function (q) { return q.when(ans); }); }
  function optsOf(q) { return typeof q.opts === "function" ? q.opts(ans) : q.opts || []; }

  function payload(extra) {
    var b = {};
    KEYS.forEach(function (k) { if (ans[k] !== undefined && ans[k] !== "" && !(Array.isArray(ans[k]) && !ans[k].length)) b[k] = ans[k]; });
    if (!partnered(ans)) { b.partnerName = null; b.partnerPronouns = null; b.length = null; b.shape = null; }
    return Object.assign(b, extra || {});
  }
  function save(extra, now) {
    if (typeof authFetch !== "function") return;
    clearTimeout(saveTimer);
    var go = function () { try { authFetch("/api/me/profile", { method: "POST", keepalive: true, body: JSON.stringify(payload(extra)) }).catch(function () { /* optional */ }); } catch (e) { /* optional */ } };
    if (now) go(); else saveTimer = setTimeout(go, 250);
  }
  function flag(v) { try { localStorage.setItem(LS_FLAG, v); } catch (e) { /* ignore */ } }

  function show(id, focus) {
    steps.forEach(function (s) { s.classList.toggle("is-active", s.getAttribute("data-step") === id); });
    var hide = id === "build" || id === "plan";
    $("#wz-skip").style.visibility = hide ? "hidden" : "visible";
    $("#wz-progress").style.visibility = hide ? "hidden" : "visible";
    window.scrollTo(0, 0);
    if (focus !== false) {
      var h = $('.wz-step[data-step="' + id + '"] h1');
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }

  // ---------- render one question
  function chips(name, items, selected) {
    return '<div class="qz-chips" data-group="' + name + '">' + items.map(function (o) {
      var on = selected === o[0];
      return '<button type="button" class="qz-chip' + (on ? " is-on" : "") + '" data-val="' + o[0] + '" aria-pressed="' + on + '">' + R.esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }
  function render() {
    list = applicable();
    if (idx >= list.length) { done(); return; }
    var q = list[idx];
    // until the first answer is known, count as if the person is in a relationship (the longest path)
    var total = ans.status ? list.length : QUESTIONS.filter(function (x) { return x.when({ status: "together" }); }).length;
    $("#wz-progress-bar").style.width = Math.round(((idx + 1) / (total + 1)) * 100) + "%";
    $("#wz-progress").setAttribute("aria-valuenow", String(idx + 1));
    $("#wz-progress").setAttribute("aria-valuemax", String(total));

    var title = q.title(ans);
    var html = "";
    html += idx > 0 ? '<button type="button" class="wz-back" id="qz-back">&larr; Back</button>' : '<div class="wz-orb-wrap" aria-hidden="true"><div class="orb"><span class="orb-glow"></span><span class="orb-ripple"></span><span class="orb-core"><img src="logo-mark.svg" alt="" width="60" height="60"></span></div></div>';
    html += '<p class="qz-count">' + (idx === 0 && firstName && !EDIT ? "Hi " + R.esc(firstName) + ". " : "") + "Question " + (idx + 1) + " of " + total + "</p>";
    html += '<h1 id="qz-h" tabindex="-1">' + R.esc(title) + "</h1>";
    html += q.help ? '<p class="wz-lead qz-help">' + R.esc(q.help) + "</p>" : '<p class="wz-lead qz-help"></p>';

    var opts = optsOf(q);
    if (q.type === "single") {
      html += '<div class="qz-opts' + (opts.length > 4 ? " is-wide" : "") + '">' + opts.map(function (o, i) {
        var on = ans[q.id] === o[0];
        return '<button type="button" class="qz-opt' + (on ? " is-on" : "") + '" data-val="' + o[0] + '" style="--i:' + i + '" aria-pressed="' + on + '"><b>' + R.esc(o[1]) + "</b></button>";
      }).join("") + "</div>";
    } else if (q.type === "cards") {
      html += '<div class="sit-grid qz-cards">' + opts.map(function (o, i) {
        var on = ans[q.id] === o[0];
        return '<button type="button" class="sit-card' + (on ? " is-picked" : "") + '" data-val="' + o[0] + '" style="--i:' + i + '"><span class="sit-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[o[0]] || ICON.other) + '</svg></span><span class="sit-txt"><b>' + R.esc(o[1]) + "</b><small>" + R.esc(o[2] || "") + "</small></span></button>";
      }).join("") + "</div>";
    } else if (q.type === "multi") {
      var cur = Array.isArray(ans[q.id]) ? ans[q.id] : [];
      html += '<div class="qz-opts is-multi">' + opts.map(function (o, i) {
        var on = cur.indexOf(o[0]) !== -1;
        return '<button type="button" class="qz-opt' + (on ? " is-on" : "") + '" data-val="' + o[0] + '" style="--i:' + i + '" aria-pressed="' + on + '"><b>' + R.esc(o[1]) + "</b></button>";
      }).join("") + "</div>";
    } else if (q.type === "partner") {
      html += '<div class="qz-field"><label for="qz-name">Their first name</label><input id="qz-name" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Sam" value="' + R.esc(ans.partnerName || "") + '" /></div>';
      html += '<div class="qz-field"><label>How should I refer to them?</label>' + chips("partnerPronouns", PRONOUNS, ans.partnerPronouns) + "</div>";
    } else if (q.type === "you") {
      html += '<div class="qz-field"><label>I am</label>' + chips("gender", GENDERS, ans.gender) + "</div>";
      html += '<div class="qz-field"><label>My age</label>' + chips("age", AGES, ans.age) + "</div>";
    }

    var needsContinue = q.type === "multi" || q.type === "partner" || q.type === "you";
    html += '<div class="wz-actions qz-actions">' + (needsContinue ? '<button type="button" class="btn btn-gradient btn-lg" id="qz-next">Continue</button>' : "") + '<button type="button" class="wz-link" id="qz-skip">Skip this question</button></div>';
    html += '<p class="wz-note qz-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>Private to you. Only used to tailor your coaching. Change or delete it anytime under Us.</p>';
    $("#qz-body").innerHTML = html;
    show("q");
    R.track("onboard_step", q.id);

    var back = $("#qz-back");
    if (back) back.addEventListener("click", function () { idx = Math.max(0, idx - 1); render(); });
    $("#qz-skip").addEventListener("click", function () { R.track("quiz_skip_step", q.id); next(); });

    if (q.type === "single" || q.type === "cards") {
      $$("[data-val]", $("#qz-body")).forEach(function (b) {
        b.addEventListener("click", function () {
          var v = b.getAttribute("data-val");
          ans[q.id] = v;
          $$("[data-val]", $("#qz-body")).forEach(function (x) { x.classList.remove("is-on", "is-picked"); x.setAttribute("aria-pressed", "false"); });
          b.classList.add(q.type === "cards" ? "is-picked" : "is-on");
          b.setAttribute("aria-pressed", "true");
          save({ state: "partial" });
          if (q.id === "sit" && v === "fight") {
            // urgent: no more questions, straight to the calming guide
            finished = true;
            save({ state: "done" }, true);
            flag("done");
            R.write({ sit: v });
            R.track("onboard_done", "fight");
            setTimeout(function () { location.href = "sos.html"; }, reduce ? 0 : 220);
            return;
          }
          setTimeout(next, reduce ? 0 : 220);
        });
      });
    } else if (q.type === "multi") {
      $$(".qz-opt", $("#qz-body")).forEach(function (b) {
        b.addEventListener("click", function () {
          var on = !b.classList.contains("is-on");
          b.classList.toggle("is-on", on);
          b.setAttribute("aria-pressed", String(on));
          ans.shape = $$(".qz-opt.is-on", $("#qz-body")).map(function (x) { return x.getAttribute("data-val"); });
        });
      });
      $("#qz-next").addEventListener("click", function () { save({ state: "partial" }); next(); });
    } else if (q.type === "partner" || q.type === "you") {
      $$(".qz-chips", $("#qz-body")).forEach(function (g) {
        var key = g.getAttribute("data-group");
        $$(".qz-chip", g).forEach(function (c) {
          c.addEventListener("click", function () {
            var on = !c.classList.contains("is-on");
            $$(".qz-chip", g).forEach(function (x) { x.classList.remove("is-on"); x.setAttribute("aria-pressed", "false"); });
            if (on) { c.classList.add("is-on"); c.setAttribute("aria-pressed", "true"); ans[key] = c.getAttribute("data-val"); } else { delete ans[key]; }
          });
        });
      });
      var collect = function () {
        if (q.type === "partner") ans.partnerName = ($("#qz-name").value || "").trim().replace(/\s+/g, " ").slice(0, 40);
        save({ state: "partial" });
        next();
      };
      $("#qz-next").addEventListener("click", collect);
      var nm = $("#qz-name");
      if (nm) nm.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); collect(); } });
    }
  }
  function next() { idx += 1; render(); }

  // ---------- skip everything / cancel
  $("#wz-skip").addEventListener("click", function (e) {
    e.preventDefault();
    if (finished) return;
    finished = true;
    R.track("quiz_skip_all", String(idx));
    if (EDIT) { location.href = "my.html#about"; return; }
    flag("skip");
    save({ state: "skipped" }, true);
    setTimeout(function () { location.href = "dashboard.html"; }, 120);
  });

  // ---------- finish: build -> plan (or back to Us when editing)
  function partnerLabel() { return ans.partnerName || "your partner"; }
  function composeStart() {
    var p = ans.partnerName;
    var sit = {
      quiet: (p || "My partner") + " has gone quiet.",
      argument: "We keep having the same argument.",
      hardtalk: "I need to say something hard to " + (p || "my partner") + ".",
      message: "I’m about to send " + (p ? p + " " : "my partner ") + "a message I might regret.",
      ex: "I can’t stop thinking about my ex.",
      dating: "Dating feels confusing right now.",
      pattern: "I keep repeating the same pattern in relationships.",
      other: "",
    }[ans.sit] || "";
    var parts = [sit];
    if (ans.length && partnered(ans)) parts.push(LENGTH_SENT[ans.length]);
    if (ans.goal) parts.push(GOAL[ans.goal].sentence);
    return parts.filter(Boolean).join(" ").slice(0, 290) + " ";
  }
  function planList() {
    var p = partnerLabel();
    var coachHref = "chat.html?new=1&start=" + encodeURIComponent(composeStart());
    var scenario = {
      quiet: "Bringing up that " + p + " has gone quiet",
      argument: "Having a calmer version of the argument with " + p,
      hardtalk: "Saying something hard to " + p,
      message: "Talking things through with " + p,
    }[ans.sit] || "";
    var practiceHref = "chat.html?mode=practice" + (scenario ? "&scenario=" + encodeURIComponent(scenario) : "");
    var S = {
      coach: { t: "Talk it through with your coach", m: "2 min", w: solo(ans) ? "Say what is on your mind in your own words. It remembers from here on." : "Say what happened in your own words. It remembers " + p + " from here on.", href: coachHref },
      practice: { t: "Rehearse the first sentence", m: "5 min", w: "Practise it with an AI playing " + p + ", then get feedback on what landed.", href: practiceHref },
      message: { t: "Check what you would send", m: "1 min", w: solo(ans) ? "Paste a draft text and see how it may land before you send it." : "Paste a draft text and see how it may land before " + p + " reads it.", href: "message.html" },
      playbook: { t: "Pick one small thing to try", m: "1 min", w: "A tiny experiment for this week. You tell us how it went.", href: "playbook.html" },
      daily: { t: "Do a one-minute check-in", m: "1 min", w: "One rating and one question, to notice how things really are.", href: "daily.html" },
    };
    var seq = {
      quiet: ["coach", "practice", "message"],
      argument: ["coach", "practice", "playbook"],
      hardtalk: ["practice", "coach", "message"],
      message: ["message", "coach", "practice"],
      ex: ["coach", "playbook", "daily"],
      dating: ["coach", "message", "daily"],
      pattern: ["coach", "playbook", "daily"],
      other: ["coach", "message", "daily"],
    }[ans.sit] || ["coach", "message", "daily"];
    return seq.map(function (k) { return S[k]; });
  }

  function done() {
    if (finished) return;
    finished = true;
    flag("done");
    save({ state: "done" }, true);
    R.write({
      sit: ans.sit || null, partner: ans.partnerName || null, len: ans.length || null, goal: ans.goal || null,
    });
    R.track("quiz_done", ans.status || "none");
    if (EDIT) { show("build"); setTimeout(function () { location.href = "my.html#about"; }, 600); return; }

    show("build", true);
    // set up the private partner profile quietly in the background (the free plan allows one)
    if (ans.partnerName && partnered(ans) && typeof authFetch === "function") {
      authFetch("/api/partners").then(function (r) { return r.ok ? r.json() : []; }).then(function (ps) {
        if (Array.isArray(ps) && ps.length) return null;
        return authFetch("/api/partners", { method: "POST", body: JSON.stringify({ name: ans.partnerName, context: ans.length ? LENGTH_LABEL[ans.length] : "" }) });
      }).catch(function () { /* optional */ });
    }
    var items = $$("#wz-checks li");
    var delay = reduce ? 0 : 520;
    items.forEach(function (li, i) { setTimeout(function () { li.classList.add("is-done"); }, delay * (i + 1)); });
    setTimeout(renderPlan, reduce ? 0 : delay * (items.length + 1) + 150);
  }

  function renderPlan() {
    var p = ans.partnerName;
    var goal = ans.goal ? GOAL[ans.goal].line : "get clarity";
    $("#wz-hp").innerHTML = p && partnered(ans) ? "Here’s your plan for you and " + R.esc(p) : "Here’s your starting plan";
    $("#wz-plan-lead").textContent = "Three small steps to " + goal + ". Start with the first, the others are there when you want them.";
    var l = planList();
    $("#wz-plan-list").innerHTML = l.map(function (s, i) {
      return '<li style="--i:' + i + '"><span class="wz-plan-n">' + (i + 1) + '</span><div><b>' + R.esc(s.t) + "</b><em>" + R.esc(s.m) + "</em><span>" + R.esc(s.w) + "</span></div></li>";
    }).join("");
    var go = $("#wz-go");
    go.href = l[0].href;
    go.textContent = "Start step 1";
    show("plan");
    R.track("onboard_done", ans.sit || "none");
    go.addEventListener("click", function () { R.track("onboard_start", ans.sit || "none"); });
  }

  // ---------- start: fill in saved answers first (so editing shows what you said before)
  function start() {
    R.track(EDIT ? "quiz_edit" : "quiz_open", "welcome");
    if (!EDIT) { try { authFetch("/api/me/profile", { method: "POST", keepalive: true, body: JSON.stringify({ offered: true }) }).catch(function () { /* optional */ }); } catch (e) { /* optional */ } }
    if (EDIT) { $("#wz-skip").textContent = "Cancel"; }
    var brand = $(".welcome-brand");
    if (EDIT && brand) brand.setAttribute("href", "my.html#about");
    render();
  }
  var started = false;
  function go() { if (started) return; started = true; start(); }
  if (typeof authFetch === "function") {
    var t = setTimeout(go, 1200);
    authFetch("/api/me").then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
      var p = me && me.profile;
      if (p && !started) KEYS.forEach(function (k) { if (p[k] !== undefined && p[k] !== null) ans[k] = p[k]; });
    }).catch(function () { /* ignore */ }).then(function () { clearTimeout(t); go(); });
  } else { go(); }
})();
