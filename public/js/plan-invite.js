// Opened from a partner's invitation link: ?c=<code>. Shows who invited you and lets you accept.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var code = new URLSearchParams(location.search).get("c") || "";

  function set(title, text) { $("pi-title").innerHTML = title; $("pi-text").textContent = text || ""; }
  function btn(label, cls, href, onclick) {
    var el = document.createElement(href ? "a" : "button");
    el.className = "v2-btn " + (cls || "");
    el.textContent = label;
    if (href) el.href = href; else { el.type = "button"; el.addEventListener("click", onclick); }
    $("pi-actions").appendChild(el);
    return el;
  }

  document.addEventListener("DOMContentLoaded", async function () {
    if (!/^[0-9a-f]{8,64}$/.test(code)) { set("This link <em>doesn't work</em>.", "Ask your partner to send the invitation again."); return; }
    var info = null;
    try { info = await (await fetch("/api/plan-share/preview/" + code)).json(); } catch (e) {}
    if (!info || !info.valid) {
      set("This invitation <em>isn't available</em>.", info && info.taken ? "It has already been used." : "It may have been cancelled, or the plan is not active any more. Ask your partner to send a new link.");
      return;
    }
    set(info.ownerName + " shares their plan <em>with you</em>.", "You get everything in Pro, as long as " + info.ownerName + "'s plan is active. " + info.ownerName + " can't see your private chats, notes or what you check.");
    if (!getToken()) {
      rememberNext("plan-invite.html?c=" + code);
      btn("Create a free account", "", "register.html");
      btn("I have an account", "dk", "login.html");
      return;
    }
    var go = btn("Accept", "", null, async function () {
      go.disabled = true; $("pi-err").textContent = "";
      try {
        var res = await authFetch("/api/plan-share/accept", { method: "POST", body: JSON.stringify({ code: code }) });
        var d = await safeJson(res);
        if (!res.ok) { $("pi-err").textContent = (d && d.error) || "Something went wrong."; go.disabled = false; return; }
        set("You're <em>all set</em>.", "You now have the same plan as " + d.ownerName + ". Start a talk whenever you are ready.");
        $("pi-actions").innerHTML = "";
        btn("Open the app", "", "dashboard.html");
      } catch (e) { $("pi-err").textContent = "Something went wrong. Please try again."; go.disabled = false; }
    });
  });
})();
