/* RelationshipAI analytics helpers for Umami (no personal data, no text people type).
   1. First touch: remembers where a visitor first came from (landing page, referrer, UTM) in a cookie shared with the app
      (app.relationshipaiadvice.com reads it when someone signs up), and attaches it to the Umami session.
   2. Blog reading depth: blog-read events at 50% and 90% of the article, plus blog-engaged after 30 s on the page.
   3. Which page sends people to the app or onboarding: go-app / go-start with the page path and the button's event name.
   4. Outbound links: outbound with the host.
   5. 404 pages: page-404 with the missing path. */
(function () {
  var ROOT = "relationshipaiadvice.com";
  function track(name, data) {
    var tries = 0;
    (function go() {
      if (window.umami && window.umami.track) { try { window.umami.track(name, data || {}); } catch (e) {} return; }
      if (++tries < 40) setTimeout(go, 250);
    })();
  }
  function getCookie(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; }
  function setCookie(n, v, days) {
    var d = location.hostname.slice(-ROOT.length) === ROOT ? "; domain=." + ROOT : "";
    document.cookie = n + "=" + encodeURIComponent(v) + "; path=/; max-age=" + days * 86400 + "; samesite=lax" + d + (location.protocol === "https:" ? "; secure" : "");
  }
  function refHost() {
    try { var h = new URL(document.referrer).hostname.replace(/^www\./, ""); return h && h.slice(-ROOT.length) !== ROOT ? h : ""; } catch (e) { return ""; }
  }
  function channel(ref, q) {
    var s = (q.get("utm_source") || "").toLowerCase(), m = (q.get("utm_medium") || "").toLowerCase(), r = ref;
    var all = s + " " + r;
    if (/chatgpt|openai|perplexity|claude|gemini|copilot|you\.com/.test(all)) return "ai";
    if (m === "cpc" || m === "paid" || q.get("gclid")) return "paid";
    if (/instagram|facebook|fb|tiktok|pinterest|youtube|reddit|threads|twitter|x\.com|t\.co|linkedin/.test(all)) return "social";
    if (/google|bing|duckduckgo|ecosia|yahoo|yandex|brave|qwant|baidu|startpage/.test(all)) return "search";
    if (m === "email" || /mail|newsletter/.test(all)) return "email";
    if (s) return "other";
    return r ? "referral" : "direct";
  }

  var q = new URLSearchParams(location.search), ref = refHost();
  var ft = getCookie("rai_ft"), touch;
  if (!ft) {
    touch = { p: location.pathname.slice(0, 80), r: ref.slice(0, 60), s: (q.get("utm_source") || "").slice(0, 40), m: (q.get("utm_medium") || "").slice(0, 40), c: (q.get("utm_campaign") || "").slice(0, 60), ch: channel(ref, q), d: new Date().toISOString().slice(0, 10) };
    setCookie("rai_ft", JSON.stringify(touch), 180);
    ft = JSON.stringify(touch);
  }
  try { touch = JSON.parse(ft); } catch (e) { touch = {}; }
  // Attach first touch to the Umami session once per browser session, so later events (sign-up included) can be split by it.
  try {
    if (!sessionStorage.getItem("rai_id")) {
      sessionStorage.setItem("rai_id", "1");
      var tries = 0;
      (function idn() {
        if (window.umami && window.umami.identify) { try { window.umami.identify({ ft_channel: touch.ch || "", ft_page: touch.p || "", ft_ref: touch.r || "", ft_source: touch.s || "", ft_campaign: touch.c || "", ft_date: touch.d || "" }); } catch (e) {} return; }
        if (++tries < 40) setTimeout(idn, 250);
      })();
    }
  } catch (e) {}

  var path = location.pathname;
  var isArticle = !!document.querySelector(".article-main") && /\/blog\/[^/]+\/$/.test(path) && !/\/blog\/topic\//.test(path);
  var slug = isArticle ? path.replace(/^\/(?:[a-z]{2}\/)?blog\//, "").replace(/\/$/, "") : "";
  var lang = (path.match(/^\/([a-z]{2})\/blog\//) || [, "en"])[1];

  // 2. Blog reading depth
  if (isArticle) {
    var art = document.querySelector(".article-main"), sent = {};
    function depth() {
      var r = art.getBoundingClientRect(), h = r.height || 1, seen = (innerHeight - r.top) / h;
      [50, 90].forEach(function (d) { if (!sent[d] && seen >= d / 100) { sent[d] = 1; track("blog-read-" + d, { slug: slug, lang: lang }); } });
      if (sent[90]) removeEventListener("scroll", onScroll);
    }
    var tick = false; function onScroll() { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; depth(); }); } }
    addEventListener("scroll", onScroll, { passive: true });
    var shown = 0, timer = setInterval(function () { if (document.visibilityState === "visible") shown += 5; if (shown >= 30) { clearInterval(timer); track("blog-engaged", { slug: slug, lang: lang }); } }, 5000);
  }

  // 3 + 4. Clicks to the app, onboarding and other sites
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    var from = path.slice(0, 80), el = (a.getAttribute("data-umami-event") || "").slice(0, 60);
    if (u.hostname === "app." + ROOT) track("go-app", { from: from, to: u.pathname.slice(0, 40), el: el, slug: slug });
    else if (u.hostname.slice(-ROOT.length) === ROOT && /^\/start\/?$/.test(u.pathname) && !/^\/start\//.test(path)) track("go-start", { from: from, el: el, slug: slug });
    else if (u.hostname && u.hostname.slice(-ROOT.length) !== ROOT && /^https?:$/.test(u.protocol)) track("outbound", { host: u.hostname.replace(/^www\./, "").slice(0, 60), from: from });
  }, true);

  // 5. 404
  if (document.documentElement.getAttribute("data-page") === "404") track("page-404", { path: path.slice(0, 120), ref: ref });
})();
