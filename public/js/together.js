// Together: a live talk between two people with an AI mediator.
// One page, several views: guest / home / new / wait / join / room. The room polls the server.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var API = "/api/together";
  var S = { talk: null, lastSeq: 0, timer: null, msgs: 0, busyPost: false, askedDone: false };
  var CHIPS = {
    0: ["I feel…", "It hurts when…", "What I need is…", "It matters to me because…"],
    1: ["What I heard is…", "It sounds like you feel…", "What matters to you is…"],
    2: ["I feel…", "It's hard for me when…", "What I need is…", "It matters to me because…"],
    3: ["What I heard is…", "It sounds like you feel…", "What matters to you is…"],
    4: ["Could we try…", "This week, I would like…", "It would help me if…"],
    5: ["I can…", "What worries me is…", "I could do … if…"],
    6: ["It would feel fair if…", "That lands as…", "What I can agree to is…"],
    7: ["I agree with…", "What is still open for me is…", "I would like to add…", "I think we are ready to…"]
  };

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
    if (params.get("new") === "1") return showNew();
    loadHome();
  });
  function showNew() {
    show("new");
    var tp = params.get("topic");
    if (tp && !$("tg-topic").value) { $("tg-topic").value = tp.slice(0, 300); $("tg-topic").dispatchEvent(new Event("input", { bubbles: true })); }
  }

  function show(which) {
    ["guest", "home", "new", "wait", "join", "room"].forEach(function (v) {
      $("tg-" + v).classList.toggle("v2-hidden", v !== which);
    });
    document.body.classList.toggle("tg-in-room", which === "room");
    if (which !== "room" && which !== "wait") stopPolling();
    if (which !== "room") resetTitle();
  }
  function err(id, msg, upgrade) {
    var el = $(id); if (!el) return;
    if (!msg) { el.classList.add("v2-hidden"); el.textContent = ""; return; }
    el.textContent = msg;
    if (upgrade) {
      var a = document.createElement("a"); a.href = "account.html#plans"; a.textContent = " See plans"; a.style.fontWeight = "800"; a.style.color = "inherit";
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
    if (params.get("new") === "1") return showNew();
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

    $("send-btn").addEventListener("click", sendSay);
    // The same tools as in Coach, but private: the check looks at your words and at what the other person said last,
    // and the card is only on this screen. Nothing of it goes to the partner, the mediator or the saved talk.
    CoachTools.setup({
      chatId: "tg-thread",
      isPrivate: function () { return true; },
      lastTheirs: function () { return S.lastTheirs || ""; },
      onClose: function () { if (S.view === "room") renderControls(); },
      source: contextCard
    });
    $("readit-btn").addEventListener("click", function () { CoachTools.showSource(); });
    $("tg-note-x").addEventListener("click", function () { $("tg-note-panel").classList.add("v2-hidden"); });
    $("input").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !("ontouchstart" in window)) { e.preventDefault(); sendSay(); }
    });
    $("input").addEventListener("input", function () {
      if (S.softNew != null && $("input").value !== S.softNew) { S.softNew = null; S.softOrig = null; }
      renderControls(); if (!CoachTools.active()) sendTyping();
    });
    $("tg-done").addEventListener("click", sendDone);
    $("tg-soften").addEventListener("click", soften);
    $("tg-prep-save").addEventListener("click", function () {
      if (!S.talk) return;
      var btn = $("tg-prep-save"); btn.disabled = true;
      api("/" + encodeURIComponent(S.talk.id) + "/prep", "POST", { text: $("tg-prep-wait").value.trim() }).then(function (x) {
        btn.disabled = false; btn.textContent = x.ok ? "Saved" : "Try again";
        setTimeout(function () { btn.textContent = "Save my note"; }, 1800);
      }).catch(function () { btn.disabled = false; });
    });
    $("tg-note-toggle").addEventListener("click", function () {
      var panel = $("tg-note-panel"); var open = panel.classList.toggle("v2-hidden") === false;
      if (open && S.talk) { $("tg-note-text").value = S.talk.myPrep || ""; $("tg-note-text").focus(); }
    });
    $("tg-note-save").addEventListener("click", function () {
      if (!S.talk) return;
      var txt = $("tg-note-text").value.trim();
      api("/" + encodeURIComponent(S.talk.id) + "/prep", "POST", { text: txt }).then(function (x) {
        if (x.ok) { S.talk.myPrep = txt; $("tg-note-saved").textContent = "Saved"; setTimeout(function () { $("tg-note-saved").textContent = ""; }, 1800); }
      });
    });
    $("tg-menu-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      var open = $("tg-menu").classList.toggle("v2-hidden") === false;
      $("tg-menu-btn").setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", function () { $("tg-menu").classList.add("v2-hidden"); });
    $("tg-pause").addEventListener("click", function () { act("pause"); });
    $("tg-resume").addEventListener("click", function () { act("resume"); });
    var endTalk = function () {
      showAppConfirm("End the talk and get a summary?", { confirmLabel: "End", cancelLabel: "Keep talking" }).then(function (ok) { if (ok) act("end"); });
    };
    $("tg-end").addEventListener("click", endTalk);
    $("tg-delete").addEventListener("click", function () { if (S.talk) deleteForMe(S.talk, function () { stopPolling(); go("together.html"); }); });
    $("tg-finish").addEventListener("click", endTalk);
  }

  // ---- a chat as background for the mediator ----
  // The uploaded chat becomes a short neutral text. The person reads it, can change it, and only then the mediator gets it.
  function contextCard() {
    var id = S.talk.id;
    var send = function (text) {
      return api("/" + encodeURIComponent(id) + "/context", "POST", { text: text }).then(function (x) {
        if (!x.ok) return { error: x.d.error || "That didn't work." };
        if (S.talk && S.talk.id === id) S.talk.myContext = x.d.text;
        return { values: { text: x.d.text } };
      });
    };
    return {
      kick: "Background for the mediator",
      intro: "Upload your chat so the mediator understands what this is about. You see a short summary first and decide if the mediator gets it.",
      draftNote: "This is what the mediator would know. Change anything you like. It helps the mediator ask better questions and is never quoted.",
      savedNote: "The mediator knows this. It never quotes it, and your partner cannot see it.",
      saveLabel: "Give it to the mediator",
      fields: [{ key: "text", label: "Summary", max: 1200, rows: 6 }],
      values: S.talk.myContext ? { text: S.talk.myContext } : null,
      upload: function (files) {
        return ChatFile.read(files, (getUser() || {}).name).then(function (r) {
          if (r.error) return r;
          var body = { topic: S.talk ? S.talk.topic : "" };
          var ready = r.kind === "images" ? ChatFile.shrinkAll(r.files).then(function (s) { body.images = s.map(function (i) { return { dataUrl: i.dataUrl }; }); }) : Promise.resolve(body.text = r.text);
          return ready.then(function () { return authFetch("/api/chat-background", { method: "POST", body: JSON.stringify(body) }); })
            .then(function (res) { return safeJson(res).then(function (d) { return res.ok ? { values: { text: d.summary }, help: d.safety } : { error: d.error, upgradeRequired: d.upgradeRequired }; }); });
        });
      },
      save: function (v) { return send(v.text); },
      remove: function () { return send(""); },
      onHide: function () {}
    };
  }

  // ---- delete, only for me ----
  function deleteForMe(t, done) {
    var running = t.status === "active" || t.status === "paused";
    showAppConfirm(running ? "This ends the talk for both of you and deletes it for you. Your partner keeps their copy. If you both delete it, it is gone for good." : "This deletes the talk for you. Your partner keeps their copy. If you both delete it, it is gone for good.", { confirmLabel: "Delete for me", cancelLabel: "Keep", danger: true }).then(function (ok) {
      if (!ok) return;
      api("/" + encodeURIComponent(t.id), "DELETE").then(function (x) {
        if (!x.ok) { showAppAlert(x.d.error || "That didn't work."); return; }
        done();
      });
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
        var label = t.needsCheck ? "How did it go? Check in" : t.status === "waiting" ? "Waiting for your partner" : t.status === "closed" ? (t.hasSummary ? "Finished, with a summary" : "Finished") : t.status === "paused" ? "Paused" : t.myTurn ? "Your turn" : "In progress";
        a.innerHTML = '<div class="tg-grow"><b></b><small></small></div>';
        a.querySelector("b").textContent = t.topic;
        a.querySelector("small").textContent = (t.other ? "With " + t.other.name + " · " : "") + label;
        a.addEventListener("click", function (e) { e.preventDefault(); go(a.getAttribute("href")); });
        var row = document.createElement("div"); row.className = "tg-item-row";
        var del = document.createElement("button"); del.type = "button"; del.className = "tg-item-x";
        del.setAttribute("aria-label", "Delete this talk"); del.title = "Delete this talk";
        del.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M6.5 7l.8 12a1 1 0 001 1h7.4a1 1 0 001-1l.8-12M10 11v5M14 11v5"/></svg>';
        del.addEventListener("click", function () {
          if (t.status === "waiting") {
            showAppConfirm("Delete this invitation?", { confirmLabel: "Delete", cancelLabel: "Keep" }).then(function (ok) { if (ok) api("/" + encodeURIComponent(t.id), "DELETE").then(loadHome); });
          } else deleteForMe(t, loadHome);
        });
        row.appendChild(a); row.appendChild(del);
        list.appendChild(row);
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
    api("/join/" + encodeURIComponent(joinCode), "POST", { ack: true, prep: $("tg-jprep").value.trim() }).then(function (x) {
      if (!x.ok) { $("tg-join-btn").disabled = false; err("tg-join-error", x.d.error || "Couldn't join."); return; }
      history.replaceState({}, "", "together.html?t=" + encodeURIComponent(x.d.id));
      openRoom(x.d.id);
    }).catch(function () { $("tg-join-btn").disabled = false; err("tg-join-error", "Couldn't connect. Try again."); });
  }

  // ---- the room ----
  var baseTitle = document.title;
  function resetTitle() { document.title = baseTitle; }
  function stopPolling() {
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
    S.polling = false;
    closeLive();
  }
  function closeLive() {
    S.liveOn = false;
    if (S.liveAbort) { try { S.liveAbort.abort(); } catch (e) {} S.liveAbort = null; }
    if (S.liveRetry) { clearTimeout(S.liveRetry); S.liveRetry = null; }
  }
  function openRoom(id) {
    stopPolling();
    S = { talk: { id: id }, lastSeq: 0, timer: null, msgs: 0, busyPost: false, polling: true, view: null, id: id, live: false, draft: "", lastTyping: 0, typingTimer: null, wasMyTurn: null };
    $("tg-thread").innerHTML = ""; $("tg-summary").innerHTML = ""; $("tg-summary").classList.add("v2-hidden");
    delete $("tg-summary").dataset.done;
    poll(true);
    openLive(id);
  }

  // Live updates: the server keeps a stream open and tells us when something changes, what the mediator
  // has written so far and when the other person is typing. Plain polling keeps running slowly as a fallback.
  function openLive(id) {
    closeLive();
    S.liveOn = true;
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    S.liveAbort = ctrl;
    var retry = function () {
      S.live = false;
      if (!S.liveOn || id !== S.id) return;
      S.liveRetry = setTimeout(function () { if (S.liveOn && id === S.id) openLive(id); }, 3000);
    };
    if (!window.fetch || !window.TextDecoder || !ctrl) return;
    fetch(API + "/" + encodeURIComponent(id) + "/stream", { headers: { Authorization: "Bearer " + getToken(), Accept: "text/event-stream" }, signal: ctrl.signal })
      .then(function (r) {
        if (!r.ok || !r.body) throw new Error("no stream");
        S.live = true;
        var rd = r.body.getReader(), dec = new TextDecoder(), buf = "";
        var pump = function () {
          return rd.read().then(function (c) {
            if (c.done) throw new Error("closed");
            buf += dec.decode(c.value, { stream: true });
            var parts = buf.split("\n\n"); buf = parts.pop();
            parts.forEach(function (p) {
              var m = /^data: (.*)$/m.exec(p); if (!m) return;
              var e; try { e = JSON.parse(m[1]); } catch (x) { return; }
              onLive(e);
            });
            return pump();
          });
        };
        return pump();
      })
      .catch(function () { retry(); });
  }
  function onLive(e) {
    if (e.t === "ping") { clearTimeout(S.timer); poll(false); }
    else if (e.t === "draft") { S.draft = e.text || ""; showDraft(); }
    else if (e.t === "typing") {
      if (S.talk && S.talk.other && e.userId === S.talk.other.id) {
        S.talk.otherTyping = true;
        clearTimeout(S.typingTimer);
        S.typingTimer = setTimeout(function () { if (S.talk) { S.talk.otherTyping = false; renderRoom(); } }, 6000);
        renderRoom();
      }
    }
  }
  function schedule() {
    if (!S.polling) return;
    var wait = S.live ? (document.hidden ? 20000 : 9000) : (document.hidden ? 6000 : 1700);
    S.timer = setTimeout(function () { poll(false); }, wait);
  }
  function poll(first) {
    var id = S.id;
    if (S.inflight) { S.again = true; return; }
    S.inflight = true;
    api("/" + encodeURIComponent(id) + "?after=" + S.lastSeq).then(function (x) {
      S.inflight = false;
      if (id !== S.id) return;
      if (!x.ok) {
        if (x.status === 404) { stopPolling(); go("together.html"); return; }
        schedule(); return;
      }
      S.talk = x.d.talk;
      var t = S.talk;
      if (t.status === "waiting") {
        if (S.view !== "wait") {
          S.view = "wait"; show("wait"); S.polling = true; showInvite(t);
          $("tg-wait-ctx").replaceChildren(CoachTools.sourceCard(Object.assign(contextCard(), { onHide: null })));
        }
        schedule(); return;
      }
      if (S.view !== "room") { S.view = "room"; show("room"); S.polling = true; }
      if (t.draft && t.draft.length > (S.draft || "").length) S.draft = t.draft;
      if (!t.aiBusy) S.draft = "";
      renderMessages(x.d.messages || [], first);
      renderRoom();
      notifyTurn(t);
      if (S.again) { S.again = false; clearTimeout(S.timer); poll(false); return; }
      schedule();
    }).catch(function () { S.inflight = false; schedule(); });
  }
  function notifyTurn(t) {
    var mine = !!(t.myTurn && !t.aiBusy);
    if (S.wasMyTurn === false && mine && document.hidden) {
      document.title = "● Your turn · Together";
      try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
    }
    S.wasMyTurn = mine;
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { resetTitle(); if (S.polling && S.id) { clearTimeout(S.timer); poll(false); } }
  });

  function showInvite(t) {
    $("tg-wait-topic").textContent = t.topic;
    var url = location.origin + "/together.html?join=" + (t.code || "");
    $("tg-link").value = url;
    var text = "I would like us to talk this through with a calm AI mediator. Join here: " + url;
    $("tg-wa").href = "https://wa.me/?text=" + encodeURIComponent(text);
    $("tg-sms").href = "sms:?&body=" + encodeURIComponent(text);
    $("tg-mail").href = "mailto:?subject=" + encodeURIComponent("Let's talk, together") + "&body=" + encodeURIComponent(text);
    if (!navigator.share) $("tg-share").classList.add("v2-hidden");
  }

  function aiBubble(text, draft) {
    var d = document.createElement("div");
    d.className = "tg-msg ai" + (draft ? " draft" : "");
    var img = document.createElement("img"); img.src = "/logo-mark.svg"; img.alt = ""; img.width = 30; img.height = 30;
    var sm = document.createElement("small"); sm.textContent = "Mediator";
    var sp = document.createElement("span"); sp.setAttribute("data-no-i18n", ""); sp.textContent = text;
    d.appendChild(img); d.appendChild(sm); d.appendChild(sp);
    return d;
  }
  function nearBottom() { var th = $("tg-thread"); return th.scrollHeight - th.scrollTop - th.clientHeight < 220; }
  function toBottom() { var th = $("tg-thread"); th.scrollTop = th.scrollHeight; }

  // the mediator's words as they are written (or three dots until the first words come)
  function showDraft() {
    var t = S.talk; if (!t || S.view !== "room") return;
    var th = $("tg-thread");
    var near = nearBottom();
    var el = th.querySelector(".draft");
    if (!el) {
      el = aiBubble("", true); th.appendChild(el);
    }
    var sp = el.querySelector("span");
    if (S.draft) { if (sp.textContent !== S.draft) sp.textContent = S.draft; }
    else sp.innerHTML = '<span class="tg-dots"><i></i><i></i><i></i></span>';
    if (near) toBottom();
  }
  function clearDraft() { var el = $("tg-thread").querySelector(".draft"); if (el) el.remove(); }
  function renderTyping() {
    var th = $("tg-thread"); var t = S.talk; if (!t) return;
    var el = th.querySelector(".tg-ty");
    var on = t.otherTyping && !t.myTurn && !t.aiBusy && t.status === "active";
    if (on && !el) {
      var near = nearBottom();
      el = document.createElement("div"); el.className = "tg-ty";
      el.innerHTML = '<span class="tg-dots"><i></i><i></i><i></i></span><span></span>';
      th.appendChild(el); if (near) toBottom();
    }
    if (el) { if (!on) el.remove(); else el.lastChild.textContent = (t.other ? t.other.name : "Your partner") + " is writing…"; }
  }

  function renderMessages(list, first) {
    if (!list.length) return;
    var th = $("tg-thread");
    var near = nearBottom() || first;
    var ty = th.querySelector(".tg-ty"); if (ty) ty.remove();
    var hadAi = false;
    list.forEach(function (m) {
      S.lastSeq = Math.max(S.lastSeq, m.seq);
      if (m.kind === "ai") { S.spoke = false; hadAi = true; } else if (m.mine && m.kind === "say") S.spoke = true;
      if (!m.mine && m.kind === "say") S.lastTheirs = m.content;
      var d;
      if (m.kind === "ai") d = aiBubble(m.content, false);
      else {
        d = document.createElement("div");
        d.className = "tg-msg " + (m.kind === "system" ? "sys" : m.mine ? "mine" : "theirs");
        if (!m.mine && m.kind !== "system") { var sm = document.createElement("small"); sm.textContent = m.author; d.appendChild(sm); }
        var body = document.createElement("span"); body.textContent = m.content;
        if (m.kind !== "system") body.setAttribute("data-no-i18n", ""); // people's own words are never translated
        d.appendChild(body);
      }
      th.appendChild(d);
    });
    if (hadAi) { clearDraft(); S.draft = ""; }
    // keep a running draft bubble at the end
    var dr = th.querySelector(".draft"); if (dr) th.appendChild(dr);
    if (near) toBottom();
  }

  function renderStepper(t) {
    var box = $("tg-stepper");
    if (t.status === "closed" || !t.steps || !t.steps.length) { box.classList.add("v2-hidden"); return; }
    box.classList.remove("v2-hidden");
    var bar = $("tg-steps");
    if (bar.children.length !== t.steps.length) { bar.innerHTML = ""; t.steps.forEach(function () { bar.appendChild(document.createElement("i")); }); }
    t.steps.forEach(function (s, i) { bar.children[i].className = i < t.step ? "done" : i === t.step ? "cur" : ""; });
    var lab = $("tg-step-label"); lab.innerHTML = "";
    var b = document.createElement("b");
    if (t.openPhase) { b.textContent = "Open talk"; lab.appendChild(b); lab.appendChild(document.createTextNode(" · keep going as long as you like, end it when you both feel finished")); return; }
    b.textContent = "Step " + (t.step + 1) + " of " + t.steps.length;
    lab.appendChild(b); lab.appendChild(document.createTextNode(" · " + t.curTitle));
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
    else { line = other + (t.otherTyping ? " is writing…" : t.otherHere ? " is speaking" : "'s turn · not here right now"); if (t.otherHere) sub.className = "here"; }
    sub.textContent = line;

    renderStepper(t);

    // mediator working: the growing bubble; otherwise the other person's "writing…"
    if (t.aiBusy) showDraft(); else { clearDraft(); }
    renderTyping();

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
          var txt = "Our talk, in short\nWhat we heard: " + (t.summary.heard || "") + "\nWhat we agreed: " + (t.summary.agreement || "") + "\nOne small step: " + (t.summary.nextStep || "");
          if (navigator.share) {
            var sh = document.createElement("button"); sh.type = "button"; sh.className = "v2-btn dk"; sh.textContent = "Share the summary";
            sh.addEventListener("click", function () { navigator.share({ title: "Our talk", text: txt }).catch(function () {}); });
            row.appendChild(sh);
          }
          var cp = document.createElement("button"); cp.type = "button"; cp.className = "v2-btn dk"; cp.textContent = "Copy summary";
          cp.addEventListener("click", function () {
            if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { cp.textContent = "Copied"; });
          });
          row.appendChild(cp);
        }
        sum.appendChild(row);
      }
    } else { sum.classList.add("v2-hidden"); delete sum.dataset.done; $("tg-room").classList.remove("closed"); }
    renderFollow(t);
    renderControls();
  }

  var CHECK_LABELS = { worked: "It worked", partly: "Partly", notyet: "Not yet" };
  function renderFollow(t) {
    var el = $("tg-follow");
    if (t.status !== "closed" || !t.followupAt) { el.classList.add("v2-hidden"); el.dataset.key = ""; return; }
    var key = [t.checkDue, t.myCheck, t.otherCheck].join("|");
    if (el.dataset.key === key) return;
    el.dataset.key = key; el.innerHTML = ""; el.classList.remove("v2-hidden");
    var other = t.other ? t.other.name : "your partner";
    var card = document.createElement("div"); card.className = "v2-card cr";
    var h = document.createElement("h3"); var p = document.createElement("p");
    if (!t.checkDue) {
      h.textContent = "We will check in";
      p.textContent = "In a few days you both get a short question: how is the agreement going? That is when it usually shows what needs adjusting.";
      card.appendChild(h); card.appendChild(p);
    } else if (!t.myCheck) {
      h.textContent = "How did it go?";
      p.textContent = "Did you try what you agreed?";
      card.appendChild(h); card.appendChild(p);
      var row = document.createElement("div"); row.className = "tg-share";
      Object.keys(CHECK_LABELS).forEach(function (k) {
        var b = document.createElement("button"); b.type = "button"; b.className = "tg-sbtn"; b.textContent = CHECK_LABELS[k];
        b.addEventListener("click", function () {
          api("/" + encodeURIComponent(t.id) + "/check", "POST", { value: k }).then(function (x) { if (x.ok) { clearTimeout(S.timer); poll(false); } });
        });
        row.appendChild(b);
      });
      card.appendChild(row);
    } else {
      h.textContent = "Your check-in";
      p.textContent = "You said: " + CHECK_LABELS[t.myCheck] + ". " + (t.otherCheck ? other + " said: " + CHECK_LABELS[t.otherCheck] + "." : "Waiting for " + other + " to answer.");
      card.appendChild(h); card.appendChild(p);
    }
    if (t.checkDue && t.summary) {
      var again = document.createElement("a"); again.className = "v2-btn"; again.style.marginTop = "6px";
      var topic = "Follow-up on our agreement: " + (t.summary.agreement || t.summary.nextStep || "");
      again.href = "together.html?new=1&topic=" + encodeURIComponent(topic.slice(0, 280));
      again.textContent = "Talk about it again";
      again.addEventListener("click", function (e) { e.preventDefault(); go(again.getAttribute("href")); });
      card.appendChild(again);
    }
    el.appendChild(card);
  }

  function soften() {
    var t = S.talk; var say = $("input");
    if (!t) return;
    if (S.softNew != null && S.softOrig != null && say.value === S.softNew) {
      say.value = S.softOrig; S.softNew = null; S.softOrig = null;
      say.dispatchEvent(new Event("input", { bubbles: true })); return;
    }
    var orig = say.value.trim(); if (orig.length < 8) return;
    var btn = $("tg-soften"); btn.disabled = true; btn.textContent = "Rewriting…"; err("tg-room-error", "");
    api("/" + encodeURIComponent(t.id) + "/soften", "POST", { text: orig }).then(function (x) {
      btn.disabled = false;
      if (!x.ok) { err("tg-room-error", x.d.error || "Couldn't rewrite that."); renderControls(); return; }
      S.softOrig = orig; S.softNew = x.d.text;
      say.value = x.d.text; say.dispatchEvent(new Event("input", { bubbles: true }));
      renderControls();
    }).catch(function () { btn.disabled = false; err("tg-room-error", "Couldn't connect. Try again."); renderControls(); });
  }

  function renderChips(show) {
    var box = $("tg-chips");
    var t = S.talk;
    var list = show && t ? (CHIPS[t.step] || []) : [];
    var key = show ? "s" + (t ? t.step : "") : "";
    if (box.dataset.key === key) return;
    box.dataset.key = key; box.innerHTML = "";
    box.classList.toggle("v2-hidden", !list.length);
    list.forEach(function (txt) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = txt;
      b.addEventListener("click", function () {
        var say = $("input");
        say.value = (say.value && !/\s$/.test(say.value) ? say.value + " " : say.value) + txt.replace("…", " ");
        say.focus(); say.dispatchEvent(new Event("input", { bubbles: true }));
        var p = say.value.length; try { say.setSelectionRange(p, p); } catch (e) {}
      });
      box.appendChild(b);
    });
  }

  function renderControls() {
    var t = S.talk; if (!t) return;
    if (CoachTools.active()) { $("send-btn").disabled = false; $("tg-soften").classList.add("v2-hidden"); return; } // the box belongs to the tool right now
    var comp = $("tg-composer");
    var can = t.status === "active" && t.myTurn && !t.aiBusy;
    comp.classList.toggle("off", !(t.status === "active" || t.status === "paused") || t.status === "closed");
    var hint = $("tg-hint");
    var other = t.other ? t.other.name : "your partner";
    if (t.status === "closed") { comp.classList.add("off"); hint.textContent = ""; renderChips(false); return; }
    if (t.status === "paused") { hint.textContent = "Paused."; $("input").disabled = true; $("send-btn").disabled = true; $("tg-done").classList.add("v2-hidden"); renderChips(false); return; }
    var cur = { title: t.curTitle, hint: t.curHint };
    if (t.aiBusy) hint.textContent = "The mediator is answering. One moment.";
    else if (t.myTurn) hint.textContent = S.spoke === true ? "Add more if you like, or let the mediator answer." : cur ? cur.hint : "";
    else hint.textContent = (cur ? cur.title + ". " : "") + "Read along while " + other + " writes. Your turn comes next.";
    var say = $("input");
    say.disabled = !can;
    say.placeholder = can ? "Write your message here" : "Wait for your turn";
    $("send-btn").disabled = !can;
    var spoke = S.spoke === true;
    $("tg-done").disabled = !(can && spoke);
    $("tg-done").classList.toggle("v2-hidden", !(can && spoke));
    $("tg-finish").classList.toggle("v2-hidden", !(t.openPhase && t.status === "active"));
    var sb = $("tg-soften"); var val = say.value.trim();
    var undo = S.softNew != null && say.value === S.softNew;
    sb.classList.toggle("v2-hidden", !(can && (undo || val.length >= 12)));
    if (!sb.disabled) sb.textContent = undo ? "Undo, keep my own words" : "Make it softer";
    renderChips(can);
  }

  function sendTyping() {
    var t = S.talk; if (!t || !t.myTurn || t.aiBusy || t.status !== "active") return;
    if (!$("input").value) return;
    var n = Date.now(); if (n - S.lastTyping < 3000) return;
    S.lastTyping = n;
    api("/" + encodeURIComponent(t.id) + "/typing", "POST").catch(function () {});
  }

  window.showComposerError = function (msg) { err("tg-room-error", msg); }; // used by the tools and by dictation
  function sendSay() {
    if (CoachTools.active()) { CoachTools.send(); return; }
    var t = S.talk; var say = $("input"); var text = say.value.trim();
    if (!t || !text || S.busyPost) return;
    S.busyPost = true; err("tg-room-error", "");
    api("/" + encodeURIComponent(t.id) + "/say", "POST", { text: text }).then(function (x) {
      S.busyPost = false;
      if (!x.ok) { err("tg-room-error", x.d.error || "That didn't send."); return; }
      say.value = ""; say.dispatchEvent(new Event("input", { bubbles: true }));
      S.spoke = true; CoachTools.sent(); renderControls();
      clearTimeout(S.timer); poll(false);
    }).catch(function () { S.busyPost = false; err("tg-room-error", "Couldn't connect. Try again."); });
  }
  function sendDone() {
    var t = S.talk; if (!t) return;
    $("tg-done").disabled = true; $("tg-done").classList.add("v2-hidden"); err("tg-room-error", "");
    api("/" + encodeURIComponent(t.id) + "/done", "POST").then(function (x) {
      if (!x.ok) { err("tg-room-error", x.d.error || "That didn't work."); renderControls(); return; }
      S.draft = ""; if (S.talk) { S.talk.aiBusy = true; S.talk.myTurn = false; renderRoom(); showDraft(); }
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
