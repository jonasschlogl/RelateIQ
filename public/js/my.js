/* Us: the relationship profile. What the coach remembers (managed by dashboard.js), the patterns it noticed,
 * your connection pulse, your Playbook, your history, sharing, and your account. Everything is private to you. */
(function () {
  "use strict";
  var R = window.RAI || { esc: String, track: function () {} };
  var $ = function (id) { return document.getElementById(id); };
  function json(p) { return p.then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function short(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  function renderHero(me, partners, mem, realN, checkins) {
    var p = Array.isArray(partners) && partners[0] ? partners[0] : null;
    var name = (p && p.name) || (R.read && R.read().partner) || "";
    var mine = ((me && me.name) || "").trim().charAt(0).toUpperCase() || "Y";
    $("us-me").textContent = mine;
    if (name) {
      $("us-them").textContent = name.trim().charAt(0).toUpperCase();
      $("us-them").hidden = false;
      $("us-title").textContent = "You & " + name;
      var sn = $("us-share-name"); if (sn) sn.textContent = name;
    } else {
      $("us-title").textContent = me && me.name ? me.name.trim().split(/\s+/)[0] : "You";
    }
    var total = 0;
    if (mem && mem.sections) Object.keys(mem.sections).forEach(function (k) { total += (mem.sections[k] || []).length; });
    var days = {};
    ((checkins && checkins.entries) || []).forEach(function (e) { if (e && e.date) days[String(e.date).slice(0, 10)] = true; });
    var streak = 0, cur = new Date(); cur.setHours(12, 0, 0, 0);
    if (!days[ymd(cur)]) cur.setDate(cur.getDate() - 1);
    while (days[ymd(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var bits = [];
    bits.push("<span><b>" + total + "</b> remembered</span>");
    bits.push("<span><b>" + realN + "</b> " + (realN === 1 ? "conversation" : "conversations") + "</span>");
    if (streak > 0) bits.push("<span><b>" + streak + "</b>-day streak</span>");
    if (me && me.createdAt) bits.push("<span>with you since <b>" + new Date(me.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" }) + "</b></span>");
    $("us-stats").innerHTML = bits.join("");
    return name;
  }

  function renderPatterns(mem, name) {
    var host = $("us-patterns");
    var items = [];
    if (mem && mem.sections) {
      (mem.sections.patterns || []).forEach(function (it) { if (it && it.text) items.push({ k: "Pattern", t: it.text }); });
      (mem.sections.themes || []).forEach(function (it) { if (it && it.text) items.push({ k: "Keeps coming up", t: it.text }); });
    }
    if (!items.length) {
      host.innerHTML = '<p class="us-empty">No patterns yet. After a few conversations I start to notice how you two tend to react, and I show it here.</p>';
      return;
    }
    host.innerHTML = items.slice(0, 6).map(function (i) {
      var href = "chat.html?new=1&start=" + encodeURIComponent("Let's talk about this pattern: " + short(i.t, 120) + " ");
      return '<a class="us-pattern" href="' + R.esc(href) + '"><small>' + R.esc(i.k) + '</small><span data-no-i18n>' + R.esc(i.t) + "</span><em>Talk about it</em></a>";
    }).join("");
  }

  function renderPulse(checkins) {
    var card = $("pulse-card");
    var list = checkins && Array.isArray(checkins.entries) ? checkins.entries.filter(function (e) { return e && e.date && isFinite(Number(e.score)); }) : [];
    list.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
    list = list.slice(-30);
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
    var pts = scores.map(function (v, i) { return [padX + i * ((W - 2 * padX) / (n - 1)), padY + (1 - (v - 1) / 9) * (H - 2 * padY)]; });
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

  function renderPlaybook(pb) {
    var host = $("us-playbook");
    var active = pb && Array.isArray(pb.active) ? pb.active : [];
    var worked = pb && Array.isArray(pb.worked) ? pb.worked.length : 0;
    if (!active.length && !worked) {
      host.innerHTML = '<p class="us-empty">Nothing here yet. When your coach suggests something small to try, save it and I check in two days later to see if it helped.</p>';
      return;
    }
    var html = "";
    if (active.length) {
      html += '<h3 class="us-sub-h">Trying now</h3><ul class="us-pb">' + active.slice(0, 3).map(function (e) { return "<li data-no-i18n>" + R.esc(short(e.text, 140)) + "</li>"; }).join("") + "</ul>";
    }
    if (worked) html += '<p class="us-pb-foot"><b>' + worked + "</b> " + (worked === 1 ? "thing has" : "things have") + " worked for you two.</p>";
    host.innerHTML = html;
  }

  function softLocks(coachN) {
    document.querySelectorAll("[data-need]").forEach(function (card) {
      var need = Number(card.getAttribute("data-need"));
      if (coachN >= need) return;
      var tag = document.createElement("small");
      tag.className = "us-lock";
      tag.textContent = need === 1 ? "After your first conversation" : "Unlocks after " + need + " conversations (" + coachN + "/" + need + ")";
      card.appendChild(tag);
      card.classList.add("is-soft-locked");
    });
  }

  function tabs() {
    var links = Array.prototype.slice.call(document.querySelectorAll("#us-tabs a"));
    if (!links.length) return;
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute("data-t")); });
    function spy() {
      var y = window.scrollY + 140, cur = 0;
      secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top + window.scrollY <= y) cur = i; });
      links.forEach(function (a, i) { a.classList.toggle("is-on", i === cur); });
      var on = links[cur];
      if (on && on.scrollIntoView && window.innerWidth < 860) { var bar = $("us-tabs"); bar.scrollLeft = on.offsetLeft - 24; }
    }
    window.addEventListener("scroll", function () { window.requestAnimationFrame(spy); }, { passive: true });
    spy();
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (typeof authFetch !== "function") return;
    tabs();
    Promise.all([
      json(authFetch("/api/me")),
      json(authFetch("/api/conversations")),
      json(authFetch("/api/checkin/history")),
      json(authFetch("/api/playbook")),
      json(authFetch("/api/partners")),
      json(authFetch("/api/memory")),
    ]).then(function (r) {
      var real = (Array.isArray(r[1]) ? r[1] : []).filter(function (c) { return !((c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation")); });
      var coachN = real.filter(function (c) { return (c.mode || "coach") === "coach"; }).length;
      var name = "";
      try { name = renderHero(r[0], r[4], r[5], real.length, r[2]); } catch (e) { console.error(e); }
      try { renderPatterns(r[5], name); } catch (e) { console.error(e); }
      try { renderPulse(r[2]); } catch (e) { console.error(e); }
      try { renderPlaybook(r[3]); } catch (e) { console.error(e); }
      softLocks(coachN);
      if (location.hash) { var t = document.querySelector(location.hash); if (t && t.scrollIntoView) setTimeout(function () { t.scrollIntoView(); }, 350); }
    });
  });
})();
