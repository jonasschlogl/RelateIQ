// The help card: fixed numbers per country from help-data.js. Nothing here is AI.
(function () {
  var D = window.HELP_DATA, KEY = "relateiq_help_country";
  var sel = document.getElementById("help-country"), box = document.getElementById("help-cards");
  var PHONE = '<svg class="v2-ico" viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8.1 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z"/></svg>';

  function guess() {
    try { var s = localStorage.getItem(KEY); if (s && D.countries[s]) return s; } catch (e) {}
    var lang = (navigator.language || "").split("-")[1];
    lang = (lang || "").toUpperCase();
    if (lang === "UK") lang = "GB";
    return D.countries[lang] ? lang : "OTHER";
  }

  Object.keys(D.countries).filter(function (k) { return k !== "OTHER"; })
    .sort(function (a, b) { return D.countries[a].name.localeCompare(D.countries[b].name); })
    .concat(["OTHER"]).forEach(function (k) {
      var o = document.createElement("option");
      o.value = k; o.textContent = D.countries[k].name;
      sel.appendChild(o);
    });
  sel.value = guess();
  sel.addEventListener("change", function () { try { localStorage.setItem(KEY, sel.value); } catch (e) {} render(); });

  function row(cls, title, item, fallback, boxed) {
    var r = document.createElement("div");
    r.className = "hc v2-card " + cls;
    if (boxed) r.style.boxShadow = "inset 0 0 0 2px var(--cocoa)";
    if (!(item && item.v)) r.classList.add("fb");
    var left = document.createElement("div");
    left.className = "hc-t";
    var b = document.createElement("b"); b.textContent = title; left.appendChild(b);
    if (item && item.v) {
      var n = document.createElement("span"); n.className = "hc-num"; n.textContent = item.num; left.appendChild(n);
      if (item.note) { var s = document.createElement("small"); s.textContent = item.note; left.appendChild(s); }
      r.appendChild(left);
      var a = document.createElement("a");
      a.className = "hc-call"; a.href = "tel:" + item.tel; a.setAttribute("aria-label", "Call " + title + " " + item.num);
      a.innerHTML = PHONE;
      r.appendChild(a);
    } else {
      var s2 = document.createElement("small"); s2.textContent = fallback.text; left.appendChild(s2);
      r.appendChild(left);
      var l = document.createElement("a");
      l.className = "v2-btn dk sm"; l.href = D.directory.url; l.target = "_blank"; l.rel = "noopener";
      l.textContent = fallback.cta; r.appendChild(l);
    }
    return r;
  }

  function render() {
    var c = D.countries[sel.value] || D.countries.OTHER;
    box.innerHTML = "";
    box.appendChild(row("r", "Emergency", c.emergency, { text: "Call your local emergency number.", cta: D.directory.label }, true));
    box.appendChild(row("pe", "Someone is hurting or threatening me", c.abuse, { text: "If you are in danger right now, call the emergency number. For a helpline in your country:", cta: D.directory.label }));
    box.appendChild(row("b", "I'm thinking of hurting myself", c.crisis, { text: "A trained person can talk with you, any time of day. Find the line for your country:", cta: D.directory.label }));
  }
  render();

  document.getElementById("help-trust").addEventListener("click", function () {
    var text = "Can we talk? I'm having a hard time right now.";
    if (navigator.share) { navigator.share({ text: text }).catch(function () {}); }
    else window.location.href = "sms:?&body=" + encodeURIComponent(text);
  });
  document.getElementById("help-back").addEventListener("click", function (e) {
    e.preventDefault();
    if (history.length > 1 && document.referrer) history.back(); else location.href = "dashboard.html";
  });
})();
