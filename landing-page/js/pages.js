/* Interactions for the content pages (feature pages, blog topics, blog articles).
   Ported from the old pop-up windows: feature tabs, blog filters, "show more", reveal on scroll, parallax, TOC, share. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* feature tabs */
  function pick(p, i) {
    $$('.tb-b', p).forEach(function (b) { var o = +b.getAttribute('data-i') === i; b.classList.toggle('on', o); b.setAttribute('aria-selected', o ? 'true' : 'false'); if (o) { var l = b.parentNode; if (l.scrollWidth > l.clientWidth + 4) l.scrollTo({ left: Math.max(0, b.offsetLeft - 20), behavior: 'smooth' }); } });
    $$('.tb-ex,.tb-cap', p).forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-i') === i); });
    var st = $('.tb-stage', p); if (st) st.setAttribute('data-i', i);
  }
  $$('.fm-panel').forEach(function (p) { pick(p, 0); $$('.bl-x', p).forEach(function (x) { x.hidden = true; }); });
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest) return;
    var tb = t.closest('.tb-b'); if (tb) { e.preventDefault(); pick(tb.closest('.fm-panel'), +tb.getAttribute('data-i')); return; }
    var fl = t.closest('.bl-fl');
    if (fl) {
      e.preventDefault(); var pp = fl.closest('.fm-panel'), kk = fl.getAttribute('data-t'), nn = 0;
      $$('.bl-fl', pp).forEach(function (b) { b.classList.toggle('on', b === fl); b.setAttribute('aria-pressed', b === fl ? 'true' : 'false'); });
      $$('.bl-card', pp).forEach(function (c) { var ok = kk === 'all' || (' ' + c.getAttribute('data-t') + ' ').indexOf(' ' + kk + ' ') > -1; c.hidden = !ok; if (ok) { nn++; c.classList.add('in'); c.classList.remove('bl-pop'); void c.offsetWidth; c.classList.add('bl-pop'); } });
      var ct = $('.bl-count', pp); if (ct) ct.textContent = nn + ' article' + (nn == 1 ? '' : 's'); return;
    }
    var sm = t.closest('.bl-sm');
    if (sm) { e.preventDefault(); var p2 = sm.closest('.fm-panel'); $$('.bl-x', p2).forEach(function (x, i) { x.hidden = false; x.classList.add('rv'); x.style.transitionDelay = (i * 90) + 'ms'; requestAnimationFrame(function () { requestAnimationFrame(function () { x.classList.add('in'); }); }); }); sm.hidden = true; }
  });
  /* reveal on scroll */
  var T = $$('.fm-panel .pg-sec>h3,.fm-panel .tbx,.fm-panel .mo-c,.fm-panel .mo-also,.fm-panel .pg-good li,.fm-panel .pg-end h3,.fm-panel .pg-end .fm-cta,.fm-panel .pg-end .fm-avail,.fm-panel .fm-meth,.fm-panel .bl-card:not(.bl-x),.fm-panel .bl-topics,.fm-panel .bl-cta,.fm-panel .su-h,.fm-panel .su-c,.fm-panel .su-t2,.fm-panel .su-note,.sp-end-card,.mt-f,.legal-summary,.method-block');
  if ('IntersectionObserver' in window && !rm) {
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { threshold: .1, rootMargin: '0px 0px -6% 0px' });
    T.forEach(function (e) { var li = e.matches('.pg-good li,.mo-c,.bl-card,.su-c,.su-t2') ? [].indexOf.call(e.parentNode.children, e) : 0; e.classList.add('rv'); e.style.transitionDelay = (li * (e.matches('.mo-c') ? 70 : e.matches('.bl-card') ? 90 : 50)) + 'ms'; io.observe(e); });
  }
  /* parallax on feature rows */
  var rows = $$('.pg-f'), tick = false;
  function par() { tick = false; var H = innerHeight; rows.forEach(function (f) { var r = f.getBoundingClientRect(); if (r.bottom < -200 || r.top > H + 200) return; var v = ((r.top + r.height / 2) - H / 2) / H; f.style.setProperty('--p', Math.max(-1, Math.min(1, v)).toFixed(3)); }); }
  if (rows.length && !rm && innerWidth > 700) { addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(par); } }, { passive: true }); par(); }
  /* article: table of contents highlight + share */
  var toc = $('.toc'), heads = $$('.article-body h2[id]');
  if (toc && heads.length) {
    var links = {}, order = [], ol = $('ol', toc), cur = null, tk = false;
    $$('a', toc).forEach(function (a) { var id = a.getAttribute('href').slice(1); links[id] = a; order.push(id); });
    var set = function (id) {
      if (id === cur || !links[id]) return; cur = id;
      order.forEach(function (k) { var on = k === id; links[k].classList.toggle('on', on); links[k].classList.toggle('active', on); });
      var a = links[id]; if (ol) ol.style.setProperty('--fill', (a.offsetTop + a.offsetHeight / 2) + 'px');
      if (toc.scrollHeight > toc.clientHeight + 2) { var tr = toc.getBoundingClientRect(), ar = a.getBoundingClientRect(); if (ar.top < tr.top + 24 || ar.bottom > tr.bottom - 24) toc.scrollTop += (ar.top - tr.top) - tr.height / 2 + ar.height / 2; }
    };
    var spy = function () { tk = false; if (innerWidth <= 1050) return; var line = innerHeight * .32, id = heads[0].id; heads.forEach(function (h) { if (h.getBoundingClientRect().top <= line) id = h.id; }); set(id); };
    addEventListener('scroll', function () { if (!tk) { tk = true; requestAnimationFrame(spy); } }, { passive: true });
    addEventListener('resize', function () { cur = null; spy(); });
    spy();
  }
  $$('[data-share]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = btn.getAttribute('data-share'), title = btn.getAttribute('data-title') || document.title;
      if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () { }); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { btn.classList.add('copied'); setTimeout(function () { btn.classList.remove('copied'); }, 1800); });
    });
  });
})();

/* copy buttons in articles (lines to say, share link) */
(function () {
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    e.preventDefault();
    var t = b.getAttribute('data-copy'), done = b.getAttribute('data-done') || 'Copied', old = b.textContent;
    function ok() { b.classList.add('done'); if (b.tagName === 'BUTTON') b.textContent = done; setTimeout(function () { b.classList.remove('done'); if (b.tagName === 'BUTTON') b.textContent = old; }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, ok); else ok();
    var toast = b.getAttribute('data-toast'), bar = b.closest('.share-bar'), el = bar && bar.querySelector('.sb-toast');
    if (toast && el) { el.textContent = toast; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, 2600); }
    try { if (window.umami) window.umami.track(b.classList.contains('sb-btn') ? (b.classList.contains('sb-ig') ? 'share-instagram' : 'share-copy-link') : 'blog-say-copy'); } catch (_) {}
  });
})();

/* Quick check blocks in blog posts: yes/no questions, result by score */
(function () {
  document.querySelectorAll(".chk").forEach(function (box) {
    var items = Array.prototype.slice.call(box.querySelectorAll("li"));
    var wait = box.querySelector(".chk-wait"), reset = box.querySelector(".chk-reset");
    var results = Array.prototype.slice.call(box.querySelectorAll(".chk-r"));
    function update() {
      var answered = 0, score = 0;
      items.forEach(function (li) {
        var on = li.querySelector('button[aria-pressed="true"]');
        if (on) { answered++; if (on.getAttribute("data-v") === li.getAttribute("data-flag")) score++; }
      });
      var done = answered === items.length;
      results.forEach(function (r) {
        r.hidden = !(done && score >= +r.getAttribute("data-min") && score <= +r.getAttribute("data-max"));
      });
      wait.hidden = done; reset.hidden = answered === 0;
      if (done) { box.classList.add("chk-done"); try { window.umami && umami.track("blog-check-done", { score: score }); } catch (e) {} }
      else box.classList.remove("chk-done");
    }
    items.forEach(function (li) {
      li.querySelectorAll("button").forEach(function (b) {
        b.addEventListener("click", function () {
          li.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
          update();
        });
      });
    });
    reset.addEventListener("click", function () {
      box.querySelectorAll("li button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
      update();
    });
  });
})();

/* Listen to this article: plays the pre-made narration when there is one,
   otherwise reads the article with the best voice the device offers */
(function () {
  var btn = document.querySelector(".listen-btn");
  if (!btn) return;
  var label = btn.querySelector(".lb-t"), icon = btn.querySelector(".lb-ic"), meta = btn.querySelector(".lb-m"), startText = label.textContent, startMeta = meta ? meta.textContent : "";
  var src = btn.getAttribute("data-audio"), state = "idle";
  function setUi(s) { state = s; icon.textContent = s === "playing" ? "❚❚" : "▶"; label.textContent = s === "playing" ? "Pause" : s === "paused" ? "Resume" : startText; btn.classList.toggle("is-on", s !== "idle"); }
  function track() { try { window.umami && umami.track("blog-listen-start"); } catch (e) {} }
  var probe = document.createElement("audio");
  if (src && probe.canPlayType && probe.canPlayType("audio/mpeg")) {
    var au = null, bar = btn.querySelector(".lb-bar i"), rateBtn = document.querySelector(".listen-rate"), rates = [1, 1.25, 1.5, 0.9], ri = 0;
    function fmt(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2); }
    btn.hidden = false;
    btn.addEventListener("click", function () {
      if (!au) {
        au = new Audio(src); au.preload = "auto";
        au.addEventListener("timeupdate", function () { if (au.duration) { if (bar) bar.style.width = (au.currentTime / au.duration * 100) + "%"; if (meta) meta.textContent = fmt(au.duration - au.currentTime); } });
        au.addEventListener("ended", function () { setUi("idle"); if (bar) bar.style.width = "0"; if (meta) meta.textContent = startMeta; au.currentTime = 0; });
        au.addEventListener("pause", function () { if (state === "playing" && !au.ended) setUi("paused"); });
        au.addEventListener("play", function () { setUi("playing"); });
        track();
      }
      if (state === "playing") au.pause(); else { au.playbackRate = rates[ri]; au.play().catch(function () { setUi("idle"); }); }
      if (rateBtn) rateBtn.hidden = false;
    });
    if (rateBtn) rateBtn.addEventListener("click", function () { ri = (ri + 1) % rates.length; if (au) au.playbackRate = rates[ri]; rateBtn.textContent = rates[ri] + "×"; });
    if ("mediaSession" in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: document.title.replace(/\s*\|.*$/, ""), artist: "RelationshipAI" }); } catch (e) {} }
    return;
  }
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
  var synth = window.speechSynthesis, lang = btn.getAttribute("data-lang") || "en-US";
  // only offer it when the device has a voice for this language
  function check() { var b = lang.slice(0, 2); if (synth.getVoices().some(function (v) { return v.lang && v.lang.slice(0, 2) === b; })) btn.hidden = false; }
  check(); if (synth.addEventListener) synth.addEventListener("voiceschanged", check);
  var queue = [], idx = 0;
  function collect() {
    var body = document.querySelector(".article-body"), out = [];
    var h1 = document.querySelector(".article-main h1"); if (h1) out.push(h1.innerText);
    body.querySelectorAll("h2, h3, p, li, blockquote").forEach(function (el) {
      if (el.closest("aside, figure, .chk, .say, .tool-card, .glance, .pref-src, .rb, .sources-box, details")) return;
      if (el.tagName === "LI" && el.querySelector("p")) return;
      var t = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (t && !/^https?:/.test(t)) out.push(t);
    });
    var chunks = [];
    out.forEach(function (t) { (t.match(/[^.!?]+[.!?]+["”’)]*|\S[^.!?]*$/g) || [t]).forEach(function (s) { s = s.trim(); if (s) chunks.push(s); }); });
    return chunks;
  }
  // prefer the natural-sounding neural voices most systems ship (Edge "Natural", Google, Apple Premium/Enhanced/Siri)
  var GOOD = /natural|neural|online|premium|enhanced|siri|google|samantha|ava|zoe|allison|aria|jenny|guy|daniel|karen|moira|tessa/i, BAD = /compact|espeak|robot|novelty|albert|bad news|bells|boing|bubbles|cellos|whisper|zarvox|trinoids|jester|organ|superstar|wobble|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
  var chosen = null;
  function pickVoice() {
    if (chosen) return chosen;
    var vs = synth.getVoices(), base = lang.slice(0, 2);
    var pool = vs.filter(function (v) { return v.lang && v.lang.replace("_", "-").slice(0, 2) === base && !BAD.test(v.name); });
    function score(v) { var n = v.name, s = 0; if (/natural|neural|online/i.test(n)) s += 50; if (/premium|enhanced/i.test(n)) s += 40; if (/google/i.test(n)) s += 30; if (GOOD.test(n)) s += 10; if (v.lang.replace("_", "-") === lang) s += 5; if (!v.localService) s += 3; return s; }
    pool.sort(function (a, b) { return score(b) - score(a); });
    chosen = pool[0] || null; return chosen;
  }
  function speakNext() {
    if (state !== "playing") return;
    if (idx >= queue.length) { stop(); return; }
    var u = new SpeechSynthesisUtterance(queue[idx]); u.lang = lang; u.rate = 0.98; u.pitch = 1;
    var v = pickVoice(); if (v) u.voice = v;
    u.onend = function () { idx++; speakNext(); };
    u.onerror = function () { idx++; speakNext(); };
    synth.speak(u);
  }
  function stop() { synth.cancel(); idx = 0; setUi("idle"); }
  btn.addEventListener("click", function () {
    if (state === "idle") { queue = collect(); idx = 0; setUi("playing"); synth.cancel(); speakNext(); track(); }
    else if (state === "playing") { synth.cancel(); setUi("paused"); }
    else { setUi("playing"); speakNext(); }
  });
  window.addEventListener("pagehide", function () { synth.cancel(); });
})();
