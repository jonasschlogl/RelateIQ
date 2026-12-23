// Split view: a second chat next to this one (another Coach chat, a rehearsal, a Together talk, or an older chat).
// The second chat is the same app in a frame, so everything in it works as usual.
(function () {
  if (window.V2_EMBED || !document.getElementById("chat")) return;
  var KEY = "relateiq_split";
  var MIN = 1000; // px: below this the screen is too narrow for two chats
  var pane = null, frame = null, btn = null;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ICO = {
    split: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3.5"/><path d="M12 4.5v15"/></svg>',
    coach: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>',
    practice: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
    together: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>'
  };
  var wide = function () { return window.innerWidth >= MIN; };
  var save = function (v) { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } };
  var load = function () { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { return null; } };

  function build() {
    if (pane) return;
    pane = document.createElement("aside");
    pane.id = "split-pane";
    pane.className = "split-pane";
    pane.setAttribute("aria-label", "Second chat");
    pane.hidden = true;
    pane.innerHTML =
      '<div class="sp-head"><span class="sp-ico"></span><b class="sp-title">Second chat</b><span class="sp-gap"></span>' +
      '<button type="button" class="sp-btn" id="sp-change">Change</button>' +
      '<button type="button" class="sp-x" id="sp-close" aria-label="Close second chat">\u2715</button></div>' +
      '<div class="sp-pick" id="sp-pick"></div><iframe class="sp-frame" id="sp-frame" title="Second chat" allow="microphone" hidden></iframe>';
    document.body.appendChild(pane);
    frame = pane.querySelector("#sp-frame");
    pane.querySelector("#sp-close").addEventListener("click", close);
    pane.querySelector("#sp-change").addEventListener("click", showPicker);
  }

  function setOpen(on) {
    document.body.classList.toggle("split-on", on);
    if (btn) { btn.setAttribute("aria-pressed", String(on)); btn.title = on ? "Close the second chat" : "Open a second chat next to this one"; }
  }

  async function showPicker() {
    build();
    var pick = pane.querySelector("#sp-pick");
    frame.hidden = true; frame.removeAttribute("src");
    pick.hidden = false;
    pane.querySelector(".sp-title").textContent = "Add a second chat";
    pane.querySelector(".sp-ico").innerHTML = ICO.split;
    pane.querySelector("#sp-change").hidden = true;
    pane.hidden = false; setOpen(true); save({ picker: true });
    var card = function (k, t, d, i) { return '<button type="button" class="sp-card" data-k="' + k + '"><span class="sp-ci">' + ICO[i] + '</span><span><b>' + t + "</b><small>" + d + "</small></span></button>"; };
    pick.innerHTML = '<p class="sp-lead">What do you want next to this chat?</p><div class="sp-cards">' +
      card("coach", "New Coach chat", "Talk through something else, side by side", "coach") +
      card("practice", "Practice", "Rehearse a hard talk", "practice") +
      card("together", "Together", "A guided talk with your partner", "together") + '</div><div class="sp-recent" id="sp-recent"></div>';
    pick.querySelectorAll(".sp-card").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.k;
        if (k === "coach") openUrl("chat.html?embed=1&new=1", "Coach", "coach");
        else if (k === "practice") openUrl("practice.html?embed=1", "Practice", "practice");
        else openUrl("together.html?embed=1", "Together", "together");
      });
    });
    try {
      var res = await authFetch("/api/conversations");
      var list = res.ok ? await res.json() : [];
      list = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && (c.mode === "coach" || c.mode === "practice" || !c.mode); }).slice(0, 6);
      var host = pick.querySelector("#sp-recent");
      if (!list.length || !host) return;
      host.innerHTML = '<p class="sp-lead sm">Or open an older chat</p>' + list.map(function (c) {
        var t = c.title && c.title !== "New chat" ? c.title : (c.mode === "practice" ? "Rehearsal" : "Coach chat");
        if (c.mode === "practice" && c.partnerName && t.indexOf(c.partnerName) !== 0) t = c.partnerName + ": " + t;
        return '<button type="button" class="sp-row" data-id="' + esc(c.id) + '" data-t="' + esc(t) + '" data-m="' + esc(c.mode || "coach") + '"><span class="sp-ri">' + (c.mode === "practice" ? ICO.practice : ICO.coach) + '</span><span data-no-i18n>' + esc(t) + "</span></button>";
      }).join("");
      host.querySelectorAll(".sp-row").forEach(function (r) {
        r.addEventListener("click", function () {
          var practice = r.dataset.m === "practice";
          openUrl("chat.html?embed=1&c=" + encodeURIComponent(r.dataset.id), r.dataset.t, practice ? "practice" : "coach");
        });
      });
    } catch (e) { /* the three cards are enough */ }
  }

  function openUrl(url, title, icon) {
    build();
    pane.querySelector("#sp-pick").hidden = true;
    pane.querySelector(".sp-title").textContent = title;
    pane.querySelector(".sp-title").setAttribute("data-no-i18n", "");
    pane.querySelector(".sp-ico").innerHTML = ICO[icon] || ICO.coach;
    pane.querySelector("#sp-change").hidden = false;
    frame.hidden = false;
    frame.setAttribute("src", url);
    pane.hidden = false; setOpen(true);
    save({ url: url, title: title, icon: icon });
  }

  function close() {
    if (!pane) return;
    pane.hidden = true;
    if (frame) { frame.hidden = true; frame.setAttribute("src", "about:blank"); }
    setOpen(false); save(null);
    if (typeof loadConversations === "function") { try { loadConversations(); } catch (e) { /* ignore */ } }
  }

  function toggle() { if (document.body.classList.contains("split-on")) close(); else showPicker(); }

  function init() {
    var host = document.querySelector(".topbar-account");
    if (!host || document.getElementById("split-btn")) return;
    btn = document.createElement("button");
    btn.type = "button"; btn.id = "split-btn"; btn.className = "split-btn";
    btn.setAttribute("aria-pressed", "false"); btn.setAttribute("aria-label", "Second chat side by side");
    btn.title = "Open a second chat next to this one";
    btn.innerHTML = ICO.split;
    btn.addEventListener("click", toggle);
    host.insertBefore(btn, host.firstChild);
    window.addEventListener("resize", function () { if (!wide() && document.body.classList.contains("split-on")) close(); });
    // A new message sent in the second chat changes the history here too.
    window.addEventListener("message", function (e) { if (e.origin === location.origin && e.data && e.data.practice === "changed" && typeof loadConversations === "function") loadConversations(); });
    var s = load();
    if (s && wide()) { if (s.url) openUrl(s.url, s.title || "Second chat", s.icon || "coach"); else showPicker(); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
