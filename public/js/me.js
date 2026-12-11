// Me: account page. Settings, your talks, help, log out, and sharing the plan with your partner.
(function () {
  var box, head;
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  async function call(path, method, body) {
    var res = await authFetch("/api/plan-share" + path, { method: method, body: body ? JSON.stringify(body) : undefined });
    var d = await safeJson(res);
    if (!res.ok) throw new Error((d && d.error) || "Something went wrong.");
    return d;
  }

  function draw(st) {
    var h = "";
    if (st.role === "owner" && st.partner) {
      h = "<b>Your plan is shared with " + esc(st.partner.name) + "</b><p>" + esc(st.partner.name) + " has the same plan as you while yours is active. Neither of you can see the other's private chats.</p>" +
        '<div class="mp-row"><button type="button" class="mp-link" data-a="end">Stop sharing</button></div>';
    } else if (st.role === "owner" && st.invite) {
      h = "<b>Send this link to your partner</b><p>One person can join. Your plan covers you both, so they don't need to pay.</p>" +
        '<div class="mp-row"><input type="text" readonly value="' + esc(st.invite.link) + '" aria-label="Invitation link" /><button type="button" class="v2-btn sm" data-a="copy">Copy link</button></div>' +
        '<div class="mp-row"><button type="button" class="mp-link" data-a="end">Cancel the invitation</button></div>';
    } else if (st.role === "owner") {
      h = "<b>Share your plan with your partner</b><p>One subscription, two accounts. Your partner gets the same plan and keeps their own private space.</p>" +
        '<div class="mp-row"><button type="button" class="v2-btn sm" data-a="invite">Create an invitation link</button></div>';
    } else if (st.role === "member") {
      h = "<b>" + esc(st.ownerName) + " shares their plan with you</b><p>" + (st.active ? "You have everything in Pro." : esc(st.ownerName) + "'s plan is not active right now, so you are on the Free plan.") + " " + esc(st.ownerName) + " can't see your private chats.</p>" +
        '<div class="mp-row"><button type="button" class="mp-link" data-a="end">Leave this plan</button></div>';
    } else {
      h = "<b>One plan for you both</b><p>With Pro, you can share your plan with your partner: one subscription, two accounts.</p>" +
        '<div class="mp-row"><a class="v2-btn sm bt" href="dashboard.html#dash-settings">See plans</a></div>';
    }
    box.innerHTML = h + '<div class="mp-err" id="mp-err" role="alert"></div>';
    head.hidden = false; box.hidden = false;
  }

  async function load() { try { draw(await call("", "GET")); } catch (e) {} }

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    var out = document.getElementById("me-logout");
    if (out) out.addEventListener("click", function () { logout(); });
    box = document.getElementById("me-plan"); head = document.getElementById("me-plan-h");
    if (!box) return;
    box.addEventListener("click", async function (e) {
      var b = e.target.closest("[data-a]"); if (!b) return;
      var a = b.getAttribute("data-a");
      var err = document.getElementById("mp-err"); if (err) err.textContent = "";
      try {
        if (a === "copy") {
          var inp = box.querySelector("input");
          try { await navigator.clipboard.writeText(inp.value); } catch (x) { inp.select(); document.execCommand("copy"); }
          b.textContent = "Copied"; return;
        }
        if (a === "invite") { await call("/invite", "POST"); return load(); }
        if (a === "end") {
          var ok = typeof showAppConfirm === "function" ? await showAppConfirm(b.textContent.indexOf("Leave") === 0 ? "Leave this plan? You will be on the Free plan." : "Stop sharing? The link stops working and the shared plan ends for your partner.", { confirmLabel: "Yes", danger: true }) : true;
          if (!ok) return;
          await call("/end", "POST"); return load();
        }
      } catch (x) { var er = document.getElementById("mp-err"); if (er) er.textContent = x.message; }
    });
    load();
  });
})();
