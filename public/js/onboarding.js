/* First-run onboarding: situation -> about you two -> goal -> a personal starting plan.
 * Rules only (no AI call), so it is instant and free. The answers are used to
 *   - compose the first message for the coach (editable, nothing is sent automatically),
 *   - set up a private partner profile when a name is given,
 *   - personalise Home ("you and Sam").
 * Everything is optional and skippable. */
(function () {
  "use strict";
  if (typeof requireAuth === "function") requireAuth();
  var R = window.RAI || { read: function () { return {}; }, write: function () {}, track: function () {}, esc: String };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // greeting name
  try {
    var u = getUser();
    var first = u && u.name ? String(u.name).trim().split(/\s+/)[0] : "";
    var local = u && u.email ? String(u.email).split("@")[0].toLowerCase() : "";
    if (first && first.toLowerCase() !== local) $("#welcome-name").textContent = ", " + first;
  } catch (e) { /* ignore */ }

  var LENGTH = {
    dating: { label: "Just started dating", sentence: "We've just started dating." },
    under1: { label: "Under a year", sentence: "We've been together under a year." },
    "1to5": { label: "1 to 5 years", sentence: "We've been together 1 to 5 years." },
    over5: { label: "Over 5 years", sentence: "We've been together over 5 years." },
    married: { label: "Married", sentence: "We're married." },
    apart: { label: "Separated", sentence: "We're separated." },
  };
  var GOAL = {
    understand: { sentence: "I want to understand what's going on.", line: "work out what is really going on" },
    stop: { sentence: "I want the fights to stop.", line: "break the pattern of the same fights" },
    say: { sentence: "I need to know what to say.", line: "know exactly what to say" },
    decide: { sentence: "I need to decide something.", line: "think clearly about a decision" },
  };

  var state = { sit: null, name: "", len: null, goal: null };
  var steps = $$(".wz-step");
  var order = ["1", "2", "3"];

  function show(id, focusHeading) {
    steps.forEach(function (s) { s.classList.toggle("is-active", s.getAttribute("data-step") === id); });
    var idx = order.indexOf(id);
    var bar = $("#wz-progress-bar");
    var prog = $("#wz-progress");
    if (idx >= 0) {
      bar.style.width = ((idx + 1) / 3 * 100) + "%";
      prog.setAttribute("aria-valuenow", String(idx + 1));
      prog.style.visibility = "visible";
    } else {
      bar.style.width = "100%";
    }
    if (id === "build" || id === "plan") $("#wz-skip").style.visibility = "hidden";
    else $("#wz-skip").style.visibility = "visible";
    window.scrollTo(0, 0);
    if (focusHeading !== false) {
      var h = $('.wz-step[data-step="' + id + '"] h1');
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    R.track("onboard_step", id);
  }

  // ---- step 1: situation
  $$(".sit-card").forEach(function (b) {
    b.addEventListener("click", function () {
      state.sit = b.getAttribute("data-sit");
      R.write({ sit: state.sit });
      b.classList.add("is-picked");
      if (state.sit === "fight") {
        // urgent: no questions, straight to the calming guide
        R.track("onboard_done", "fight");
        setTimeout(function () { location.href = "sos.html"; }, reduce ? 0 : 220);
        return;
      }
      setTimeout(function () { show("2"); }, reduce ? 0 : 200);
    });
  });

  // ---- step 2: about you two
  $$("#wz-lens .wz-chip").forEach(function (c) {
    c.addEventListener("click", function () {
      var on = !c.classList.contains("is-on");
      $$("#wz-lens .wz-chip").forEach(function (x) { x.classList.remove("is-on"); x.setAttribute("aria-pressed", "false"); });
      if (on) { c.classList.add("is-on"); c.setAttribute("aria-pressed", "true"); }
      state.len = on ? c.getAttribute("data-len") : null;
    });
  });
  function toStep3(skip) {
    if (!skip) state.name = ($("#wz-name").value || "").trim().replace(/\s+/g, " ").slice(0, 40);
    else { state.name = ""; state.len = null; }
    show("3");
  }
  $("#wz-next-2").addEventListener("click", function () { toStep3(false); });
  $("#wz-skip-2").addEventListener("click", function () { toStep3(true); });
  $("#wz-name").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); toStep3(false); } });
  $$("[data-back]").forEach(function (b) { b.addEventListener("click", function () { show(b.getAttribute("data-back")); }); });

  // ---- step 3: goal -> build -> plan
  $$(".wz-goal").forEach(function (g) {
    g.addEventListener("click", function () {
      state.goal = g.getAttribute("data-goal");
      g.classList.add("is-picked");
      setTimeout(build, reduce ? 0 : 200);
    });
  });

  function partnerLabel() { return state.name || "your partner"; }
  function composeStart() {
    var p = state.name;
    var sit = {
      quiet: (p || "My partner") + " has gone quiet.",
      argument: "We keep having the same argument.",
      hardtalk: "I need to say something hard to " + (p || "my partner") + ".",
      message: "I'm about to send " + (p ? p + " " : "my partner ") + "a message I might regret.",
      other: "",
    }[state.sit] || "";
    var parts = [sit];
    if (state.len) parts.push(LENGTH[state.len].sentence);
    if (state.goal) parts.push(GOAL[state.goal].sentence);
    return parts.filter(Boolean).join(" ").slice(0, 290) + " ";
  }

  function plan() {
    var p = partnerLabel();
    var coachHref = "chat.html?new=1&start=" + encodeURIComponent(composeStart());
    var scenario = {
      quiet: "Bringing up that " + p + " has gone quiet",
      argument: "Having a calmer version of the argument with " + p,
      hardtalk: "Saying something hard to " + p,
      message: "Talking things through with " + p,
      other: "",
    }[state.sit] || "";
    var practiceHref = "chat.html?mode=practice" + (scenario ? "&scenario=" + encodeURIComponent(scenario) : "");
    var S = {
      coach: { t: "Talk it through with your coach", m: "2 min", w: "Say what happened in your own words. It remembers " + p + " from here on.", href: coachHref },
      practice: { t: "Rehearse the first sentence", m: "5 min", w: "Practise it with an AI playing " + p + ", then get feedback on what landed.", href: practiceHref },
      message: { t: "Check what you would send", m: "1 min", w: "Paste a draft text and see how it may land before " + p + " reads it.", href: "message.html" },
      playbook: { t: "Pick one small thing to try", m: "1 min", w: "A tiny experiment for this week. You tell us how it went.", href: "playbook.html" },
      daily: { t: "Do a one-minute check-in", m: "1 min", w: "One rating and one question, to notice how things really are.", href: "daily.html" },
    };
    var seq = {
      quiet: ["coach", "practice", "message"],
      argument: ["coach", "practice", "playbook"],
      hardtalk: ["practice", "coach", "message"],
      message: ["message", "coach", "practice"],
      other: ["coach", "message", "daily"],
    }[state.sit] || ["coach", "message", "daily"];
    // the first step the person actually takes: coach steps use the composed message, others their own page
    return seq.map(function (k) { return S[k]; });
  }

  var built = false;
  function build() {
    if (built) return;
    built = true;
    show("build", true);
    R.write({ partner: state.name || null, len: state.len, goal: state.goal });

    // set up the private partner profile quietly in the background (free plan allows one)
    if (state.name && typeof authFetch === "function") {
      try {
        authFetch("/api/partners", {
          method: "POST",
          body: JSON.stringify({ name: state.name, context: state.len ? LENGTH[state.len].label.slice(0, 190) : "" }),
        }).catch(function () { /* optional */ });
      } catch (e) { /* optional */ }
    }

    var items = $$("#wz-checks li");
    var delay = reduce ? 0 : 520;
    items.forEach(function (li, i) { setTimeout(function () { li.classList.add("is-done"); }, delay * (i + 1)); });
    setTimeout(renderPlan, reduce ? 0 : delay * (items.length + 1) + 150);
  }

  function renderPlan() {
    var p = state.name;
    var goal = state.goal ? GOAL[state.goal].line : "get clarity";
    var title = p ? "Here’s your plan for you and " + R.esc(p) : "Here’s your starting plan";
    $("#wz-hp").innerHTML = title;
    $("#wz-plan-lead").textContent = "Three small steps to " + goal + ". Start with the first, the others are there when you want them.";
    var list = plan();
    $("#wz-plan-list").innerHTML = list.map(function (s, i) {
      return '<li style="--i:' + i + '"><span class="wz-plan-n">' + (i + 1) + '</span><div><b>' + R.esc(s.t) + '</b><em>' + R.esc(s.m) + '</em><span>' + R.esc(s.w) + '</span></div></li>';
    }).join("");
    var go = $("#wz-go");
    go.href = list[0].href;
    go.textContent = "Start step 1";
    show("plan");
    R.track("onboard_done", state.sit);
    go.addEventListener("click", function () { R.track("onboard_start", state.sit); });
  }
})();
