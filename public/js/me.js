// Me: garden (from /api/progress), today's check-in, links to every tool.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PETAL = "M50 88C20 64 6 46 6 30C6 16 17 8 29 8C38 8 46 13 50 21C54 13 62 8 71 8C83 8 94 16 94 30C94 46 80 64 50 88Z";
  var COLORS = ["#f58fab", "#f9d98a", "#f4b8c4", "#f58fab", "#f9d98a", "#f4b8c4"];
  // 12 spots: x, stem top y, scale
  var SPOTS = [[60, 190, .62], [130, 150, .74], [200, 205, .52], [265, 135, .82], [335, 195, .58], [400, 150, .7], [470, 200, .55],
               [96, 232, .38], [232, 248, .36], [300, 244, .34], [366, 240, .36], [436, 246, .34]];
  var GROUND = 268;

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    $("me-logout").addEventListener("click", function () { logout(); });
    loadProgress();
    loadCheckin();
  });

  function loadProgress() {
    authFetch("/api/progress").then(safeJson).then(function (p) {
      if (!p || p.error) { drawGarden(0, 0); return; }
      $("st-p").textContent = p.practiced;
      $("st-c").textContent = p.checked;
      $("st-s").textContent = p.streak;
      if (p.streak > 0) $("me-day").textContent = "Day " + p.streak; else $("me-day").classList.add("v2-hidden");
      drawGarden(p.flowers, p.buds);
      var t = $("me-title");
      if (p.streak >= 2) t.innerHTML = (numWord(p.streak)) + ' days in a <em>row</em>.';
      else if (p.flowers > 0) t.innerHTML = 'Your garden is <em>growing</em>.';
      else t.innerHTML = 'Plant your first <em>flower</em>.';
      $("me-note").textContent = p.flowers > 0
        ? "A new flower grows each day you check in, practise or read a chat." + (p.buds ? " " + p.buds + (p.buds === 1 ? " bud is" : " buds are") + " waiting." : "")
        : "Check in, practise a talk or read a chat. Each day you do, a flower grows.";
      $("me-wrap-k").textContent = p.monthLabel || "This month";
      renderDays(p.week || []);
    }).catch(function () { drawGarden(0, 0); });
  }
  function numWord(n) {
    var w = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
    return n <= 10 ? w[n] : String(n);
  }
  function renderDays(week) {
    var box = $("me-days");
    box.innerHTML = "";
    week.forEach(function (d) {
      var s = document.createElement("span");
      var i = document.createElement("i");
      if (d.done) { i.className = "on"; i.innerHTML = '<svg class="v2-ico" viewBox="0 0 24 24" style="width:16px;height:16px;stroke-width:3"><path d="M5 12l5 5L20 7"/></svg>'; }
      else if (d.today) i.className = "td";
      s.appendChild(i);
      s.appendChild(document.createTextNode(d.label));
      box.appendChild(s);
    });
  }
  function drawGarden(flowers, buds) {
    var ns = "http://www.w3.org/2000/svg", svg = $("me-svg");
    var h = '<path d="M0 ' + (GROUND - 14) + ' Q135 ' + (GROUND - 34) + ' 270 ' + (GROUND - 18) + ' T540 ' + (GROUND - 24) + ' V300 H0Z" fill="#e9cdb8"/>';
    var n = Math.min(flowers, SPOTS.length);
    for (var i = 0; i < SPOTS.length; i++) {
      var s = SPOTS[i], x = s[0], top = s[1], sc = s[2];
      if (i < n) {
        h += '<path d="M' + x + ' ' + top + ' Q' + (x - 3) + ' ' + ((top + GROUND) / 2) + ' ' + x + ' ' + (GROUND - 6) + '" stroke="#8a4a30" stroke-width="3" stroke-linecap="round" fill="none"/>';
        h += '<g transform="translate(' + x + ' ' + top + ') scale(' + sc + ') translate(-50 -88)"><path d="' + PETAL + '" fill="' + COLORS[i % COLORS.length] + '"/></g>';
      } else if (i < n + buds) {
        h += '<path d="M' + x + ' ' + (GROUND - 40) + ' V' + (GROUND - 6) + '" stroke="#8a4a30" stroke-width="3" stroke-linecap="round"/><ellipse cx="' + x + '" cy="' + (GROUND - 46) + '" rx="7" ry="10" fill="#b78d74"/>';
      }
    }
    for (var k = 0; k < 6; k++) h += '<circle cx="' + (40 + k * 92) + '" cy="' + (GROUND - 4 + (k % 2) * 6) + '" r="4" fill="#8a4a30" opacity=".6"/>';
    svg.innerHTML = h;
    svg.setAttribute("aria-label", n === 0 ? "An empty garden, ready for its first flower" : n + (n === 1 ? " flower" : " flowers") + " growing in your garden");
  }

  // ---- check-in ----
  function loadCheckin() {
    authFetch("/api/checkin/today").then(safeJson).then(function (d) {
      if (!d || d.error) { $("ci-body").innerHTML = '<p class="q">Check-in is not available right now.</p>'; return; }
      renderCheckin(d);
    }).catch(function () { $("ci-body").innerHTML = '<p class="q">Check-in is not available right now.</p>'; });
  }
  function renderCheckin(d) {
    var b = $("ci-body");
    b.innerHTML = "";
    var q = document.createElement("p"); q.className = "q"; q.textContent = d.question || "How connected do you feel today?";
    b.appendChild(q);
    if (d.answered || d.skipped) {
      var done = document.createElement("p"); done.className = "done";
      done.textContent = d.skipped ? "Skipped for today. No pressure." : "✓ Checked in today" + (typeof d.score === "number" ? " · " + d.score + "/10" : "");
      b.appendChild(done);
      if (d.skipped) {
        var again = document.createElement("button"); again.type = "button"; again.className = "skip"; again.textContent = "Answer it instead";
        again.addEventListener("click", function () { renderCheckin({ question: d.question }); });
        b.appendChild(again);
      }
      return;
    }
    var row = document.createElement("div"); row.className = "score-row";
    row.innerHTML = '<input type="range" id="ci-score" min="1" max="10" step="1" value="5" aria-label="How connected do you feel today, 1 to 10"><b id="ci-val">–</b>';
    b.appendChild(row);
    var ends = document.createElement("div"); ends.className = "ends"; ends.innerHTML = "<span>Distant</span><span>Close</span>"; b.appendChild(ends);
    var ta = document.createElement("textarea"); ta.id = "ci-text"; ta.rows = 2; ta.maxLength = 2000; ta.placeholder = "Optional: a few words. This is just for you.";
    b.appendChild(ta);
    var err = document.createElement("div"); err.className = "err v2-hidden"; b.appendChild(err);
    var r2 = document.createElement("div"); r2.className = "row";
    r2.innerHTML = '<button type="button" class="v2-btn sm" id="ci-save">Save</button><button type="button" class="skip" id="ci-skip">Skip today</button>';
    b.appendChild(r2);
    var touched = false, sc = $("ci-score");
    var touch = function () { touched = true; $("ci-val").textContent = sc.value + "/10"; };
    sc.addEventListener("input", touch); sc.addEventListener("click", touch);
    var submit = function (skip) {
      var payload = {};
      if (skip) payload.skip = true;
      else {
        var v = ta.value.trim();
        if (!v && !touched) { err.textContent = "Move the slider or write a few words, or skip today."; err.classList.remove("v2-hidden"); return; }
        if (v) payload.answer = v;
        if (touched) payload.score = Number(sc.value);
      }
      $("ci-save").disabled = true;
      authFetch("/api/checkin", { method: "POST", body: JSON.stringify(payload) })
        .then(function (r) { return safeJson(r).then(function (x) { return { ok: r.ok, d: x }; }); })
        .then(function (x) {
          if (!x.ok) { $("ci-save").disabled = false; err.textContent = x.d.error || "Couldn't save that."; err.classList.remove("v2-hidden"); return; }
          renderCheckin(x.d); loadProgress();
        }).catch(function () { $("ci-save").disabled = false; err.textContent = "Couldn't save that."; err.classList.remove("v2-hidden"); });
    };
    $("ci-save").addEventListener("click", function () { submit(false); });
    $("ci-skip").addEventListener("click", function () { submit(true); });
  }
})();
