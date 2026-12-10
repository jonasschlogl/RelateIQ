// Together: a live talk between two people with an AI mediator.
// One page, several views: guest / home / new / wait / join / room. The room polls the server.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var API = "/api/together";
  var S = { talk: null, lastSeq: 0, timer: null, msgs: 0, busyPost: false, askedDone: false };

  var IDEAS = [
    "Chores and who does what",
    "How much time we spend together",
    "Money and how we handle it",
    "Something that hurt me recently",
    "A decision we are stuck on",
    "How we talk when we are stressed"
  ];

  document.addEventListener("DOMContentLoaded", function () {
    var join = params.get("join");
    if (!getToken()) {
      if (join && /^[0-9a-f]{8,64}$/.test(join)) {
        rememberNext("together.html?join=" + join);
        show("guest");
      } else {
        window.location.href = "login.html";
      }
      return;
    }
    wire();
    if (join) return openJoin(join);
    var id = params.get("t");
    if (id) return openRoom(id);
    if (params.get("new") === "1") return show("new");
    loadHome();
  });

  function show(which) {
    ["guest", "home", "new", "wait", "join", "room"].forEach(function (v) {
      $("tg-" + v).classList.toggle("v2-hidden", v !== which);
    });
    document.body.classList.toggle("tg-in-room", which === "room");
    if (which !== "room" && which !== "wait") stopPolling();
  }
  function err(id, msg, upgrade) {
    var el = $(id); if (!el) return;
    if (!msg) { el.classList.add("v2-hidden"); el.textContent = ""; return; }
    el.textContent = msg;
    if (upgrade) {
      var a = document.createElement("a"); a.href = "dashboard.html#plans"; a.textContent = " See plans"; a.style.fontWeight = "800"; a.style.color = "inherit";
      el.appendChild(a);
    }
    el.classList.remove("v2-hidden");
  }
  function api(path, method, body) {
    return authFetch(API + path, { method: method || "GET", body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); });
  }
  function go(url) { history.pushState({}, "", url); route(); }
  window.addEventListener("popstate", function () { route(); });
  function route() {
    params = new URLSearchParams(location.search);
    if (params.get("join")) return openJoin(params.get("join"));
    if (params.get("t")) return openRoom(params.get("t"));
    if (params.get("new") === "1") return show("new");
    loadHome();
  }

  function wire() {
    $("tg-start").addEventListener("click", function () { go("together.html?new=1"); });
    IDEAS.forEach(function (t) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = t;
      b.addEventListener("click", function () { $("tg-topic").value = "We need to talk about: " + t.toLowerCase() + "."; $("tg-topic").focus(); });
      $("tg-ideas").appendChild(b);
    });
    var upd = function () { $("tg-create").disabled = !($("tg-ack1").checked && $("tg-ack2").checked && $("tg-topic").value.trim().length >= 8); };
    ["tg-ack1", "tg-ack2"].forEach(function (id) { $(id).addEventListener("change", upd); });
    $("tg-topic").addEventListener("input", upd);
    $("tg-create").addEventListener("click", createTalk);
    $("tg-copy").addEventListener("click", function () {
      var el = $("tg-link"); el.select();
      var done = function () { $("tg-copy").textContent = "Copied"; setTimeout(function () { $("tg-copy").textContent = "Copy link"; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(done, function () { try { document.execCommand("copy"); done(); } catch (e) {} });
      else { try { document.execCommand("copy"); done(); } catch (e) {} }
    });
    $("tg-share").addEventListener("click", function () {
      var url = $("tg-link").value;
      if (navigator.share) navigator.share({ title: "Let's talk, together", text: "I would like us to talk this through with a calm mediator. Join here:", url: url }).catch(function () {});
      else $("tg-copy").click();
    });
    $("tg-wait-delete").addEventListener("click", function () {
      if (!S.talk) return;
      showAppConfirm("Delete this invitation?", { confirmLabel: "Delete", cancelLabel: "Keep" }).then(function (ok) {
        if (!ok) return;
        api("/" + S.talk.id, "DELETE").then(function () { stopPolling(); go("together.html"); });
      });
    });
    var upj = function () { $("tg-join-btn").disabled = !($("tg-jack1").checked && $("tg-jack2").checked); };
    ["tg-jack1", "tg-jack2"].forEach(function (id) { $(id).addEventListener("change", upj); });
    $("tg-join-btn").addEventListener("click", doJoin);

    $("tg-form").addEventListener("submit", function (e) { e.preventDefault(); sendSay(); });
    $("tg-say").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !("ontouchstart" in window)) { e.preventDefault(); sendSay(); }
    });
    $("tg-say").addEventListener("input", renderControls);
    $("tg-done").addEventListener("click", sendDone);
    $("tg-menu-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      var open = $("tg-menu").classList.toggle("v2-hidden") === false;
      $("tg-menu-btn").setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", function () { $("tg-menu").classList.add("v2-hidden"); });
    $("tg-pause").addEventListener("click", function () { act("pause"); });
    $("tg-resume").addEventListener("click", function () { act("resume"); });
    $("tg-end").addEventListener("click", function () {
      showAppConfirm("End the talk and get a summary?", { confirmLabel: "End", cancelLabel: "Keep talking" }).then(function (ok) { if (ok) act("end"); });
    });
  }

  // ---- home ----
  function loadHome() {
    show("home");
    api("").then(function (x) {
      var list = $("tg-list"); list.innerHTML = "";
      if (!x.ok) { err("tg-home-error", x.d.error || "Couldn't load your talks."); return; }
      var talks = x.d.talks || [];
      $("tg-list-label").classList.toggle("v2-hidden", !talks.length);
      talks.forEach(function (t) {
        var a = document.createElement("a");
        a.className = "tg-item"; a.href = "together.html?t=" + encodeURIComponent(t.id);
        var label = t.status === "waiting" ? "Waiting for your partner" : t.status === "closed" ? (t.hasSummary ? "Finished, with a summary" : "Finished") : t.status === "paused" ? "Paused" : t.myTurn ? "Your turn" : "In progress";
        a.innerHTML = '<div class="tg-grow"><b></b><small></small></div>';
        a.querySelector("b").textContent = t.topic;
        a.querySelector("small").textContent = (t.other ? "With " + t.other.name + " · " : "") + label;
        a.addEventListener("click", function (e) { e.preventDefault(); go(a.getAttribute("href")); });
        list.appendChild(a);
      });
    });
  }

  // ---- create ----
  function createTalk() {
    err("tg-new-error", "");
    $("tg-create").disabled = true;
    api("", "POST", { topic: $("tg-topic").value.trim(), ack: true }).then(function (x) {
      if (!x.ok) { $("tg-create").disabled = false; err("tg-new-error", x.d.error || "Couldn't start that.", x.d.upgradeRequired); return; }
      history.replaceState({}, "", "together.html?t=" + encodeURIComponent(x.d.id));
      openRoom(x.d.id);
    }).catch(function () { $("tg-create").disabled = false; err("tg-new-error", "Couldn't connect. Try again."); });
  }

  // ---- join ----
  var joinCode = null;
  function openJoin(code) {
    joinCode = code;
    show("join");
    err("tg-join-error", "");
    api("/join/" + encodeURIComponent(code)).then(function (x) {
      if (!x.ok) { $("tg-join-title").innerHTML = "This invitation is <em>not available</em>."; $("tg-join-topic").textContent = x.d.error || ""; $("tg-join-btn").classList.add("v2-hidden"); return; }
      if (x.d.member && x.d.id) { history.replaceState({}, "", "together.html?t=" + encodeURIComponent(x.d.id)); return openRoom(x.d.id); }
      $("tg-join-topic").textContent = x.d.topic;
      if (x.d.full) { $("tg-join-title").innerHTML = "This talk already has <em>two people</em>."; $("tg-join-btn").classList.add("v2-hidden"); return; }
      $("tg-join-title").innerHTML = ""; $("tg-join-title").appendChild(document.createTextNode(x.d.from + " invited you to a "));
      var em = document.createElement("em"); em.textContent = "talk"; $("tg-join-title").appendChild(em); $("tg-join-title").appendChild(document.createTextNode("."));
    });
  }
  function doJoin() {
    err("tg-join-error", ""); $("tg-join-btn").disabled = true;
    api("/join/" + encodeURIComponent(joinCode), "POST", { ack: true }).then(function (x) {
      if (!x.ok) { $("tg-join-btn").disabled = false; err("tg-join-error", x.d.error || "Couldn't join."); return; }
      history.replaceState({}, "", "together.html?t=" + encodeURIComponent(x.d.id));
      openRoom(x.d.id);
    }).catch(function () { $("tg-join-btn").disabled = false; err("tg-join-error", "Couldn't connect. Try again."); });
  }

  // ---- the room ----
  function stopPolling() { if (S.timer) { clearTimeout(S.timer); S.timer = null; } S.polling = false; }
  function openRoom(id) {
    stopPolling();
    S = { talk: { id: id }, lastSeq: 0, timer: null, msgs: 0, busyPost: false, polling: true, view: null, id: id };
    $("tg-thread").innerHTML = ""; $("tg-summary").innerHTML = ""; $("tg-summary").classList.add("v2-hidden");
    poll(true);
  }
  function schedule() {
    if (!S.polling) return;
    var wait = document.hidden ? 6000 : 1700;
    S.timer = setTimeout(function () { poll(false); }, wait);
  }
  function poll(first) {
    var id = S.id;
    api("/" + encodeURIComponent(id) + "?after=" + S.lastSeq).then(function (x) {
      if (id !== S.id) return;
      if (!x.ok) {
        if (x.status === 404) { stopPolling(); go("together.html"); return; }
        schedule(); return;
      }
      S.talk = x.d.talk;
      var t = S.talk;
      if (t.status === "waiting") {
        if (S.view !== "wait") { S.view = "wait"; show("wait"); S.polling = true; showInvite(t); }
        schedule(); return;
      }
      if (S.view !== "room") { S.view = "room"; show("room"); S.polling = true; }
      renderMessages(x.d.messages || [], first);
      renderRoom();
      schedule();
    }).catch(function () { schedule(); });
  }
  function showInvite(t) {
    $("tg-wait-topic").textContent = t.topic;
    $("tg-link").value = location.origin + "/together.html?join=" + (t.code || "");
  }

  function renderMessages(list, first) {
    if (!list.length) return;
    var th = $("tg-thread");
    var near = th.scrollHeight - th.scrollTop - th.clientHeight < 200 || first;
    var typing = th.querySelector(".typing"); if (typing) typing.remove();
    list.forEach(function (m) {
      S.lastSeq = Math.max(S.lastSeq, m.seq);
      if (m.kind === "ai") S.spoke = false; else if (m.mine && m.kind === "say") S.spoke = true;
      var d = document.createElement("div");
      var cls = m.kind === "ai" ? "ai" : m.kind === "system" ? "sys" : m.mine ? "mine" : "theirs";
      d.className = "tg-msg " + cls;
      if (cls === "ai" || cls === "theirs") { var sm = document.createElement("small"); sm.textContent = m.author; d.appendChild(sm); }
      d.appendChild(document.createTextNode(m.content));
      th.appendChild(d);
    });
    if (near) th.scrollTop = th.scrollHeight;
  }

  function renderRoom() {
    var t = S.talk;
    var other = t.other ? t.other.name : "your partner";
    $("tg-who-names").textContent = t.me.name + " & " + other;
    var sub = $("tg-who-sub"); sub.className = "";
    var line;
    if (t.status === "closed") line = "Finished";
    else if (t.status === "paused") line = "Paused";
    else if (t.aiBusy) line = "The mediator is writing…";
    else if (t.myTurn) { line = "Your turn"; sub.className = "turn"; }
    else line = other + (t.otherHere ? " is speaking" : "'s turn") + (t.otherHere ? "" : " · not here right now");
    sub.textContent = line;

    // typing indicator
    var th = $("tg-thread");
    var typing = th.querySelector(".typing");
    if (t.aiBusy && !typing) {
      var d = document.createElement("div"); d.className = "tg-msg typing typing"; d.innerHTML = '<span class="v2-spin"></span><span>The mediator is thinking…</span>';
      th.appendChild(d); th.scrollTop = th.scrollHeight;
    } else if (!t.aiBusy && typing) typing.remove();

    // banner
    var b = $("tg-banner");
    if (t.safety) { b.className = "tg-banner safe"; b.innerHTML = 'The talk is paused. If either of you does not feel safe, please use the <a href="help.html">help page</a>.'; }
    else if (t.status === "paused") { b.className = "tg-banner"; b.textContent = "The talk is paused. Either of you can resume it from the menu."; }
    else b.className = "tg-banner v2-hidden";

    // menu
    $("tg-pause").classList.toggle("v2-hidden", t.status !== "active");
    $("tg-resume").classList.toggle("v2-hidden", !(t.status === "paused" && !t.safety));
    $("tg-end").classList.toggle("v2-hidden", t.status === "closed");

    // summary
    var sum = $("tg-summary");
    if (t.status === "closed") {
      $("tg-room").classList.add("closed");
      if (!sum.dataset.done) {
        sum.dataset.done = "1"; sum.classList.remove("v2-hidden"); sum.innerHTML = "";
        if (t.summary) {
          [["What we heard", t.summary.heard, "b"], ["What we agreed", t.summary.agreement, "pe"], ["One small step", t.summary.nextStep, "r"]].forEach(function (r) {
            if (!r[1]) return;
            var c = document.createElement("div"); c.className = "v2-card " + r[2];
            c.innerHTML = '<p class="v2-kicker on-col"></p><p></p>'; c.children[0].textContent = r[0]; c.children[1].textContent = r[1]; sum.appendChild(c);
          });
        }
        var row = document.createElement("div"); row.className = "tg-row"; row.style.marginTop = "6px";
        var again = document.createElement("a"); again.className = "v2-btn"; again.href = "together.html?new=1"; again.textContent = "Start another talk";
        again.addEventListener("click", function (e) { e.preventDefault(); go("together.html?new=1"); });
        row.appendChild(again);
        if (t.summary) {
          var cp = document.createElement("button"); cp.type = "button"; cp.className = "v2-btn dk"; cp.textContent = "Copy summary";
          cp.addEventListener("click", function () {
            var txt = "What we heard: " + (t.summary.heard || "") + "\nWhat we agreed: " + (t.summary.agreement || "") + "\nOne small step: " + (t.summary.nextStep || "");
            if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { cp.textContent = "Copied"; });
          });
          row.appendChild(cp);
        }
        sum.appendChild(row);
      }
    } else { sum.classList.add("v2-hidden"); delete sum.dataset.done; $("tg-room").classList.remove("closed"); }
    renderControls();
  }

  function renderControls() {
    var t = S.talk; if (!t) return;
    var comp = $("tg-composer");
    var can = t.status === "active" && t.myTurn && !t.aiBusy;
    comp.classList.toggle("off", !(t.status === "active" || t.status === "paused") || t.status === "closed");
    var hint = $("tg-hint");
    var other = t.other ? t.other.name : "your partner";
    if (t.status === "closed") { comp.classList.add("off"); hint.textContent = ""; return; }
    if (t.status === "paused") { hint.textContent = "Paused."; $("tg-say").disabled = true; $("tg-send").disabled = true; $("tg-done").disabled = true; return; }
    if (t.aiBusy) hint.textContent = "The mediator is answering. One moment.";
    else if (t.myTurn) hint.textContent = "Your turn. Say what is going on for you, as many messages as you need. Press the button when you are finished.";
    else hint.textContent = "It is " + other + "'s turn. Read along. You will be asked to answer soon.";
    var say = $("tg-say");
    say.disabled = !can;
    say.placeholder = can ? "Say what is going on for you" : "Wait for your turn";
    $("tg-send").disabled = !can || !say.value.trim();
    var spoke = S.spoke === true;
    $("tg-done").disabled = !(can && spoke);
  }

  function sendSay() {
    var t = S.talk; var say = $("tg-say"); var text = say.value.trim();
    if (!t || !text || S.busyPost) return;
    S.busyPost = true; err("tg-room-error", "");
    api("/" + encodeURIComponent(t.id) + "/say", "POST", { text: text }).then(function (x) {
      S.busyPost = false;
      if (!x.ok) { err("tg-room-error", x.d.error || "That didn't send."); return; }
      say.value = ""; say.dispatchEvent(new Event("input", { bubbles: true }));
      S.spoke = true; renderControls();
      clearTimeout(S.timer); poll(false);
    }).catch(function () { S.busyPost = false; err("tg-room-error", "Couldn't connect. Try again."); });
  }
  function sendDone() {
    var t = S.talk; if (!t) return;
    $("tg-done").disabled = true; err("tg-room-error", "");
    api("/" + encodeURIComponent(t.id) + "/done", "POST").then(function (x) {
      if (!x.ok) { err("tg-room-error", x.d.error || "That didn't work."); renderControls(); return; }
      clearTimeout(S.timer); poll(false);
    }).catch(function () { err("tg-room-error", "Couldn't connect. Try again."); renderControls(); });
  }
  function act(what) {
    var t = S.talk; if (!t) return;
    $("tg-menu").classList.add("v2-hidden");
    api("/" + encodeURIComponent(t.id) + "/" + what, "POST").then(function (x) {
      if (!x.ok) { err("tg-room-error", x.d.error || "That didn't work."); return; }
      clearTimeout(S.timer); poll(false);
    });
  }
})();
