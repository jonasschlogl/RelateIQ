// "I'm upset right now": breathe, get it out, wait an hour. Steps 1 and 2 are
// private and never leave the device. The only AI part is the optional message at
// the end, and it says so before it sends anything.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var HOUR = 3600 * 1000, KEY = "relateiq_sos_until";
  var breathe = { timer: null, tick: null, started: 0 };
  var sosState = { plan: "free", usage: null };
  var want = "reconnect", busy = false;

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    startBreathing();
    $("s1-next").addEventListener("click", function () { go(2); });
    $("s2-next").addEventListener("click", function () { go(3); });
    $("s2-skip").addEventListener("click", function () { go(3); });
    buildTodo();
    wireTimer();
    loadPlan();
  });

  function go(n) {
    [1, 2, 3].forEach(function (i) { $("sos-s" + i).classList.toggle("v2-hidden", i !== n); });
    document.body.classList.toggle("v2-dark", n === 1);
    if (n !== 1) stopBreathing();
    if (n === 2) $("sos-letter").focus();
    if (n === 3) {
      var l = $("sos-letter").value.trim();
      if (l && !$("sos-what").value) $("sos-what").value = l;
    }
    window.scrollTo(0, 0);
  }

  // ---- step 1: 6 breaths, 4 seconds in, 6 out = 60 seconds ----
  function startBreathing() {
    var orb = $("orb"), text = $("orb-text"), sub = $("orb-sub"), ring = $("orb-ring");
    var total = 60, t0 = Date.now(), CIRC = 302.9;
    breathe.started = t0;
    var phaseOf = function (s) {
      var m = s % 10;
      return m < 4 ? { in: true, left: 4 - Math.floor(m) } : { in: false, left: 10 - Math.floor(m) };
    };
    var last = null;
    var tick = function () {
      var el = (Date.now() - t0) / 1000;
      if (el >= total) {
        orb.classList.remove("in", "out");
        text.textContent = "Well done";
        sub.textContent = "Take one more if you like";
        ring.setAttribute("stroke-dashoffset", "0");
        clearInterval(breathe.tick); breathe.tick = null;
        return;
      }
      var p = phaseOf(el);
      var left = Math.max(0, Math.ceil(total - el));
      ring.setAttribute("stroke-dashoffset", String(CIRC * (1 - el / total)));
      sub.textContent = p.left + " · " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") + " left";
      if (last !== p.in) {
        last = p.in;
        text.textContent = p.in ? "Breathe in" : "Slowly out";
        orb.classList.toggle("in", p.in);
        orb.classList.toggle("out", !p.in);
      }
    };
    tick();
    breathe.tick = setInterval(tick, 250);
  }
  function stopBreathing() {
    if (breathe.tick) { clearInterval(breathe.tick); breathe.tick = null; }
  }

  // ---- step 3: the hour, the checklist, the optional words ----
  function buildTodo() {
    var box = $("s3-todo");
    ["Drink a glass of water", "Walk outside for 10 minutes", "Put your phone in another room"].forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "td"; b.setAttribute("aria-pressed", "false");
      b.innerHTML = '<i><svg class="v2-ico" viewBox="0 0 24 24" style="width:14px;height:14px;stroke-width:3;display:none"><path d="M5 12l5 5L20 7"/></svg></i><span></span>';
      b.querySelector("span").textContent = t;
      b.addEventListener("click", function () {
        var on = !b.classList.contains("ok");
        b.classList.toggle("ok", on); b.setAttribute("aria-pressed", on ? "true" : "false");
        b.querySelector("svg").style.display = on ? "block" : "none";
      });
      box.appendChild(b);
    });
  }

  function until() { try { return parseInt(localStorage.getItem(KEY) || "0", 10) || 0; } catch (e) { return 0; } }
  function wireTimer() {
    var btn = $("s3-start"), label = btn.querySelector("span");
    var timer = null;
    function paint() {
      var u = until(), left = u - Date.now();
      if (!u) { $("s3-time").textContent = "60:00"; return; }
      if (left <= 0) {
        $("s3-time").textContent = "0:00";
        $("s3-sub").textContent = "The hour is up. Now you can answer.";
        label.textContent = "Start again";
        clearInterval(timer); timer = null;
        try { localStorage.removeItem(KEY); } catch (e) {}
        if (window.Notification && Notification.permission === "granted") {
          try { new Notification("Your hour is up", { body: "Take a breath, then answer when you feel ready." }); } catch (e) {}
        }
        return;
      }
      var s = Math.ceil(left / 1000);
      $("s3-time").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      $("s3-sub").textContent = "Take your time. Nothing is urgent.";
      label.textContent = "Restart the hour";
    }
    function begin() { if (timer) clearInterval(timer); paint(); timer = setInterval(paint, 1000); }
    btn.addEventListener("click", function () {
      try { localStorage.setItem(KEY, String(Date.now() + HOUR)); } catch (e) {}
      if (window.Notification && Notification.permission === "default") { try { Notification.requestPermission(); } catch (e) {} }
      begin();
    });
    if (until() > Date.now()) begin();
  }

  async function loadPlan() {
    var box = $("s3-words");
    try {
      var res = await authFetch("/api/sos");
      var d = await safeJson(res);
      if (!res.ok) throw new Error();
      sosState = { plan: d.plan, usage: d.usage, partners: d.partners || [] };
    } catch (e) {
      box.innerHTML = "<h3>When the hour is up</h3><p>Come back and take one slow breath before you answer.</p>";
      return;
    }
    renderWords();
  }

  function usageLine() {
    var u = sosState.usage;
    if (!u || sosState.plan !== "pro") return "";
    return Math.max(0, u.limit - u.used) + " of " + u.limit + " messages left this month";
  }

  function renderWords() {
    var box = $("s3-words");
    if (sosState.plan === "free") {
      box.innerHTML = '<h3>When the hour is up</h3><p>Pro turns what happened into a short message you can send, kind and clear, and checks in with you the next day.</p><button type="button" class="v2-btn dk sm" id="s3-up" style="margin-top:14px">See Pro</button>';
      $("s3-up").addEventListener("click", function () { startCheckout("pro"); });
      return;
    }
    box.innerHTML =
      '<h3>When the hour is up</h3><p>I can turn this into a message you can actually send, kind and clear. This sends the text below to the AI, nothing else.</p>' +
      '<label class="v2-sr" for="sos-what">What happened</label>' +
      '<textarea class="v2-field" id="sos-what" rows="3" maxlength="800" placeholder="A sentence or two about what happened (optional)" style="margin-top:12px;border-radius:18px;font-size:15px"></textarea>' +
      '<div class="sos-want" id="sos-want"><button type="button" class="v2-opt on" data-w="reconnect">Reconnect</button><button type="button" class="v2-opt" data-w="apologize">Say sorry</button><button type="button" class="v2-opt" data-w="space">Ask for space</button></div>' +
      '<div class="v2-error v2-hidden" id="sos-error"></div>' +
      '<div style="display:flex;align-items:center;gap:14px;margin-top:16px;flex-wrap:wrap"><button type="button" class="v2-btn dk sm" id="sos-go">Write it with me</button><span class="v2-small" id="sos-usage"></span></div>' +
      '<div class="sos-out" id="sos-out"></div>';
    $("sos-usage").textContent = usageLine();
    if ($("s3-todo")) { var l = $("sos-letter").value.trim(); if (l) $("sos-what").value = l.slice(0, 800); }
    $("sos-want").addEventListener("click", function (e) {
      var b = e.target.closest("[data-w]"); if (!b) return;
      want = b.dataset.w;
      Array.prototype.forEach.call($("sos-want").children, function (x) { x.classList.toggle("on", x === b); });
    });
    $("sos-go").addEventListener("click", run);
  }

  function err(msg) { var e = $("sos-error"); e.textContent = msg || ""; e.classList.toggle("v2-hidden", !msg); }

  async function run() {
    if (busy) return;
    busy = true; err("");
    var btn = $("sos-go"); btn.disabled = true; btn.textContent = "Thinking…";
    try {
      var res = await authFetch("/api/sos", { method: "POST", body: JSON.stringify({ what: $("sos-what").value.trim(), want: want, partnerProfileId: null }) });
      var d = await safeJson(res);
      if (d.usage) { sosState.usage = d.usage; $("sos-usage").textContent = usageLine(); }
      if (!res.ok) {
        err(d.error || "Couldn't put that together right now.");
        if (d.sosLimit) {
          var go = await showAppConfirm("You've used your messages for now. Pro has no monthly limit and checks in with you the next day. Try it free for 7 days.", { confirmLabel: "Try Pro free", cancelLabel: "Not now" });
          if (go) startCheckout("pro");
        }
        return;
      }
      result(d);
    } catch (e) { err("Couldn't connect to the server."); }
    finally { busy = false; btn.disabled = false; btn.textContent = "Write it with me"; }
  }

  function ver(title, text) {
    var w = document.createElement("div"); w.className = "ver";
    var b = document.createElement("b"); b.textContent = title;
    var p = document.createElement("p"); p.textContent = text;
    var c = document.createElement("button"); c.type = "button"; c.className = "v2-btn gh sm"; c.textContent = "Copy";
    c.addEventListener("click", function () {
      var done = function () { c.textContent = "Copied"; setTimeout(function () { c.textContent = "Copy"; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); 
    });
    w.appendChild(b); w.appendChild(p); w.appendChild(c);
    return w;
  }
  function result(d) {
    var out = $("sos-out"); out.innerHTML = "";
    if (d.first) { var f = document.createElement("p"); f.style.cssText = "margin:0;font:600 16px/1.45 'DM Sans',sans-serif;color:var(--cocoa)"; f.textContent = d.first; out.appendChild(f); }
    if (d.say) out.appendChild(ver("You could say", d.say));
    if (d.alsoOk) out.appendChild(ver("Or, shorter", d.alsoOk));
    if (d.dontDo && d.dontDo.length) {
      var u = document.createElement("p"); u.className = "v2-small"; u.style.color = "var(--cocoa)";
      u.textContent = "Not right now: " + d.dontDo.join(" · "); out.appendChild(u);
    }
    if (d.followUp) { var fu = document.createElement("p"); fu.className = "v2-small"; fu.style.color = "var(--cocoa)"; fu.textContent = "Tomorrow I'll check in to see how things are."; out.appendChild(fu); }
  }
})();
