// Prepare a hard talk: pick who, say what you need to say, practise it out loud
// (browser speech recognition + speech synthesis, with typing as the fallback), get a debrief.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var S = { partners: [], partner: null, level: "realistic", conv: null, busy: false, muted: false, userMsgs: 0, t0: 0, tick: null, rec: null, listening: false, closed: false, speaking: false };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
  // Natural voice (paid plans): record -> server transcribes (any language), their answer is read by an
  // AI voice. The browser's own speech tools are the fallback when that is not available.
  function serverVoiceAvailable() {
    var u = null; try { u = getUser(); } catch (e) {}
    return !!(u && u.plan && u.plan !== "free" && window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
  var IDEAS = [
    "Ask for more help at home",
    "Tell them I need some space",
    "Bring up money",
    "Say sorry and mean it",
    "Say what hurt me",
    "Talk about where this is going"
  ];
  var LEVEL_NOTE = {
    supportive: "They are open and kind. Good for your first try.",
    realistic: "They listen, but they don't make it easy.",
    tough: "They push back, get defensive, go quiet. Hard mode is part of Pro."
  };

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    S.serverVoice = serverVoiceAvailable(); S.sttOk = true; S.ttsOk = true; S.speakToken = 0;
    try { S.voice = localStorage.getItem("relateiq_voice") === "m" ? "m" : "f"; } catch (e) { S.voice = "f"; }
    document.querySelectorAll("#pr-voice button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.v === S.voice);
      b.addEventListener("click", function () {
        S.voice = b.dataset.v;
        try { localStorage.setItem("relateiq_voice", S.voice); } catch (e) {}
        document.querySelectorAll("#pr-voice button").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    $("pr-voice-wrap").classList.toggle("v2-hidden", !S.serverVoice);
    $("pr-voice-note").textContent = S.serverVoice
      ? "Your voice is sent to OpenAI to turn it into text, so Slovak, Czech and other languages work. They answer in a natural voice. You can always type instead."
      : SR
        ? "Voice uses your browser's speech recognition, which may send your audio to the browser maker. Natural voices in any language come with Pro. You can always type instead."
        : "Your browser can't listen, so type what you'd say. They will still answer out loud.";
    if (!SR && !S.serverVoice) $("pr-mic").classList.add("off");
    IDEAS.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = t;
      b.addEventListener("click", function () { $("pr-scenario").value = t; $("pr-scenario").focus(); });
      $("pr-ideas").appendChild(b);
    });
    document.querySelectorAll("#pr-level button").forEach(function (b) {
      b.addEventListener("click", function () {
        S.level = b.dataset.v;
        document.querySelectorAll("#pr-level button").forEach(function (x) { x.classList.toggle("on", x === b); });
        $("pr-level-note").textContent = LEVEL_NOTE[S.level];
      });
    });
    $("pr-new").addEventListener("submit", addPartner);
    $("pr-start").addEventListener("click", startCall);
    $("pr-compose").addEventListener("submit", function (e) { e.preventDefault(); var v = $("pr-input").value.trim(); if (v) { $("pr-input").value = ""; sendTurn(v); } });
    $("pr-input").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("pr-compose").requestSubmit(); }
    });
    $("pr-mic").addEventListener("click", toggleMic);
    $("pr-mute").addEventListener("click", toggleMute);
    $("pr-end").addEventListener("click", endCall);
    $("pr-leave").addEventListener("click", leaveCall);
    $("pr-again").addEventListener("click", function () { startCall(); });
    window.addEventListener("pagehide", stopAllAudio);
    loadPartners();
  });

  function show(which) {
    $("pr-setup").classList.toggle("v2-hidden", which !== "setup");
    $("pr-call").classList.toggle("v2-hidden", which !== "call");
    $("pr-debrief").classList.toggle("v2-hidden", which !== "debrief");
    var live = which === "call";
    document.body.classList.toggle("pr-live", live);
    document.body.classList.toggle("v2-immersive", live);
    window.scrollTo(0, 0);
  }
  function err(id, msg, upgrade) {
    var e = $(id);
    e.textContent = msg || "";
    e.classList.toggle("v2-hidden", !msg);
    if (msg && upgrade) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "v2-btn bt sm"; b.style.marginTop = "10px"; b.textContent = "See Pro";
      b.addEventListener("click", function () { startCheckout("pro"); });
      e.appendChild(document.createElement("br")); e.appendChild(b);
    }
  }

  // ---- who ----
  function loadPartners() {
    authFetch("/api/partners").then(safeJson).then(function (list) {
      S.partners = Array.isArray(list) ? list : [];
      if (S.partners.length) S.partner = S.partners[0];
      renderPeople();
      if (!S.partners.length) $("pr-new").classList.remove("v2-hidden");
    }).catch(function () { err("pr-error", "Couldn't load your people. Please refresh."); });
  }
  function renderPeople() {
    var box = $("pr-people");
    box.innerHTML = "";
    S.partners.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "v2-opt" + (S.partner && S.partner.id === p.id ? " on" : "");
      b.innerHTML = '<span class="av"></span><span></span>';
      b.children[0].textContent = (p.name || "?").charAt(0).toUpperCase();
      b.children[1].textContent = p.name;
      b.addEventListener("click", function () { S.partner = p; renderPeople(); });
      box.appendChild(b);
    });
    var add = document.createElement("button");
    add.type = "button"; add.className = "v2-opt add"; add.textContent = "+ Someone new";
    add.addEventListener("click", function () { $("pr-new").classList.toggle("v2-hidden"); $("pr-new-name").focus(); });
    box.appendChild(add);
    $("pr-start").disabled = !S.partner;
  }
  function addPartner(e) {
    e.preventDefault();
    var name = $("pr-new-name").value.trim();
    if (!name) { $("pr-new-name").focus(); return; }
    authFetch("/api/partners", { method: "POST", body: JSON.stringify({ name: name, traits: $("pr-new-traits").value.trim() }) })
      .then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!x.ok) { err("pr-error", x.d.error || "Couldn't save that.", x.d.limitReached); return; }
        err("pr-error", "");
        S.partners.unshift(x.d); S.partner = x.d;
        $("pr-new-name").value = ""; $("pr-new-traits").value = "";
        $("pr-new").classList.add("v2-hidden");
        renderPeople();
      });
  }

  // ---- call ----
  function primeAudio() {
    try {
      if (!S.audioEl) S.audioEl = new Audio();
      S.audioEl.src = SILENT;
      var p = S.audioEl.play(); if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function startCall() {
    if (!S.partner || S.busy) return;
    primeAudio();
    S.busy = true;
    err("pr-error", ""); err("pr-d-error", "");
    var btns = [$("pr-start"), $("pr-again")];
    btns.forEach(function (b) { b.disabled = true; });
    authFetch("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ mode: "practice", partnerProfileId: S.partner.id, scenario: $("pr-scenario").value.trim(), intensity: S.level })
    }).then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        S.busy = false; btns.forEach(function (b) { b.disabled = false; });
        if (!x.ok) {
          show("setup");
          err("pr-error", x.d.error || "Couldn't start the call.", x.d.upgradeRequired);
          return;
        }
        S.conv = x.d; S.userMsgs = 0; S.closed = false;
        $("pr-log").innerHTML = ""; err("pr-call-error", "");
        $("pr-name").textContent = S.partner.name;
        $("pr-initial").textContent = (S.partner.name || "?").charAt(0).toUpperCase();
        setStatus("Say how you'd start");
        S.t0 = Date.now(); clearInterval(S.tick);
        S.tick = setInterval(function () {
          var s = Math.floor((Date.now() - S.t0) / 1000);
          $("pr-timer").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
        }, 1000);
        $("pr-timer").textContent = "0:00";
        show("call");
        $("pr-compose").classList.remove("v2-hidden");
      }).catch(function () {
        S.busy = false; btns.forEach(function (b) { b.disabled = false; });
        show("setup"); err("pr-error", "Couldn't start the call. Please try again.");
      });
  }
  function setStatus(t, cls) {
    $("pr-status").textContent = t;
    var c = $("pr-call");
    c.classList.toggle("speaking", cls === "speaking");
    c.classList.toggle("listening", cls === "listening");
  }
  function bubble(who, text, interim) {
    var d = document.createElement("div");
    d.className = "v2-bub " + (who === "me" ? "r" : "l") + (interim ? " interim" : "");
    d.textContent = text;
    $("pr-log").appendChild(d);
    $("pr-log").scrollTop = $("pr-log").scrollHeight;
    return d;
  }

  function sendTurn(text) {
    if (S.busy || S.closed || !S.conv) return;
    stopListening(); stopSpeaking();
    S.busy = true; err("pr-call-error", "");
    var interim = document.querySelector("#pr-log .interim"); if (interim) interim.remove();
    bubble("me", text);
    S.userMsgs++;
    setStatus(S.partner.name + " is thinking…");
    authFetch("/api/conversations/" + S.conv.id + "/messages", { method: "POST", body: JSON.stringify({ message: text }) })
      .then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        S.busy = false;
        if (!x.ok || !x.d.reply) {
          S.userMsgs--;
          if (x.d && x.d.practiceClosed) { S.closed = true; setStatus("That's the end of your free rehearsal"); }
          else setStatus("Say it again when you're ready");
          err("pr-call-error", (x.d && x.d.error) || "That didn't go through. Try again.", x.d && x.d.upgradeRequired);
          return;
        }
        bubble("them", x.d.reply);
        if (x.d.practice && x.d.practice.closed) { S.closed = true; }
        if (S.closed) { setStatus("That was your last turn. Get your debrief."); return; }
        speak(x.d.reply);
      }).catch(function () {
        S.busy = false; S.userMsgs--;
        setStatus("Say it again when you're ready");
        err("pr-call-error", "That didn't go through. Try again.");
      });
  }

  // ---- their voice ----
  function pickVoice() {
    var vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    var lang = (navigator.language || "en").slice(0, 2).toLowerCase();
    return vs.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(lang) === 0; })[0] || null;
  }
  function speak(text) {
    if (S.muted) { setStatus("Your turn"); return; }
    if (S.serverVoice && S.ttsOk) { speakServer(text); return; }
    speakBrowser(text);
  }
  function speakServer(text) {
    var token = ++S.speakToken;
    setStatus(S.partner.name + " is answering…");
    authFetch("/api/voice/speak", { method: "POST", body: JSON.stringify({ text: text, voice: S.voice }) })
      .then(function (r) {
        if (!r.ok) { var e = new Error("tts"); e.status = r.status; throw e; }
        return r.blob();
      })
      .then(function (blob) {
        if (token !== S.speakToken || S.muted) return;
        var a = S.audioEl || (S.audioEl = new Audio());
        if (S.audioUrl) { try { URL.revokeObjectURL(S.audioUrl); } catch (e) {} }
        S.audioUrl = URL.createObjectURL(blob);
        a.onplay = function () { if (token === S.speakToken) { S.speaking = true; setStatus(S.partner.name + " is speaking", "speaking"); } };
        a.onended = a.onerror = function () { if (token === S.speakToken) { S.speaking = false; setStatus("Your turn"); } };
        a.src = S.audioUrl;
        return a.play();
      })
      .catch(function (e) {
        if (token !== S.speakToken) return;
        if (e && (e.status === 403 || e.status === 404)) S.ttsOk = false;
        speakBrowser(text);
      });
  }
  function speakBrowser(text) {
    if (!window.speechSynthesis) { setStatus("Your turn"); return; }
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = 0.98;
      u.onstart = function () { S.speaking = true; setStatus(S.partner.name + " is speaking", "speaking"); };
      u.onend = u.onerror = function () { S.speaking = false; setStatus("Your turn"); };
      speechSynthesis.speak(u);
    } catch (e) { setStatus("Your turn"); }
  }
  function stopSpeaking() {
    S.speakToken++;
    try { if (S.audioEl) S.audioEl.pause(); } catch (e) {}
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    S.speaking = false;
  }
  function toggleMute() {
    S.muted = !S.muted;
    $("pr-mute").setAttribute("aria-pressed", S.muted ? "true" : "false");
    $("pr-mute").style.opacity = S.muted ? ".5" : "1";
    if (S.muted) { stopSpeaking(); setStatus("Your turn"); }
  }

  // ---- your voice ----
  function toggleMic() {
    if (S.listening) { stopListening(); return; }
    if (S.busy || S.closed) return;
    if (S.serverVoice && S.sttOk) { startRecording(); return; }
    if (!SR) return;
    toggleMicBrowser();
  }
  function startRecording() {
    stopSpeaking(); err("pr-call-error", "");
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      var mimes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
      var mime = ""; for (var i = 0; i < mimes.length; i++) { if (MediaRecorder.isTypeSupported(mimes[i])) { mime = mimes[i]; break; } }
      var mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      var chunks = [], heard = false, maxRms = 0, last = Date.now(), t0 = Date.now(), ac = null, timer = null;
      var vadOk = false;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state === "suspended" && ac.resume) ac.resume();
        var an = ac.createAnalyser(); an.fftSize = 1024;
        ac.createMediaStreamSource(stream).connect(an);
        var buf = new Uint8Array(an.fftSize); vadOk = true;
        timer = setInterval(function () {
          an.getByteTimeDomainData(buf);
          var sum = 0; for (var k = 0; k < buf.length; k++) { var v = (buf[k] - 128) / 128; sum += v * v; }
          var now = Date.now();
          var rms = Math.sqrt(sum / buf.length);
          if (rms > maxRms) maxRms = rms;
          if (rms > 0.02) { heard = true; last = now; }
          if ((heard && now - last > 1700) || now - t0 > 60000) stopListening();
        }, 100);
      } catch (e) { vadOk = false; }
      mr.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      mr.onstop = function () {
        clearInterval(timer);
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        try { if (ac) ac.close(); } catch (e) {}
        S.listening = false; S.mr = null; $("pr-mic").classList.remove("on");
        var blob = new Blob(chunks, { type: mr.mimeType || mime || "audio/webm" });
        if ((vadOk && maxRms < 0.008) || blob.size < 1500) { setStatus("Your turn"); err("pr-call-error", "I couldn't hear anything. Try again or type it."); return; }
        transcribeBlob(blob);
      };
      S.mr = mr; mr.start(); S.listening = true; $("pr-mic").classList.add("on");
      setStatus("Listening…", "listening");
    }).catch(function (e) {
      if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) {
        err("pr-call-error", "The microphone is blocked. Allow it in your browser, or type instead.");
        $("pr-mic").classList.add("off");
      } else { S.sttOk = false; if (SR) toggleMicBrowser(); else err("pr-call-error", "I couldn't use the microphone. Type instead."); }
    });
  }
  function transcribeBlob(blob) {
    setStatus("Understanding you…");
    var fr = new FileReader();
    fr.onloadend = function () {
      authFetch("/api/voice/transcribe", { method: "POST", body: JSON.stringify({ audio: String(fr.result || ""), mime: blob.type }) })
        .then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
        .then(function (x) {
          if (!x.ok) {
            if (x.status === 403 || x.status === 404) S.sttOk = false;
            setStatus("Your turn");
            err("pr-call-error", (x.d && x.d.error) || "I couldn't understand that. Try again or type it.");
            return;
          }
          var t = (x.d.text || "").trim();
          if (!t) { setStatus("Your turn"); err("pr-call-error", "I couldn't hear that. Try again or type it."); return; }
          sendTurn(t);
        })
        .catch(function () { setStatus("Your turn"); err("pr-call-error", "That didn't go through. Try again or type it."); });
    };
    fr.readAsDataURL(blob);
  }
  function toggleMicBrowser() {
    stopSpeaking();
    var rec = new SR();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true; rec.continuous = false;
    var live = null, finalText = "";
    rec.onresult = function (ev) {
      var interim = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      var show = (finalText + interim).trim();
      if (show) { if (!live) live = bubble("me", show, true); else live.textContent = show; $("pr-log").scrollTop = $("pr-log").scrollHeight; }
    };
    rec.onerror = function (ev) {
      if (live) live.remove();
      S.listening = false; $("pr-mic").classList.remove("on");
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        err("pr-call-error", "The microphone is blocked. Allow it in your browser, or type instead.");
        $("pr-mic").classList.add("off");
      } else if (ev.error !== "no-speech" && ev.error !== "aborted") {
        err("pr-call-error", "I couldn't hear that. Try again or type it.");
      }
      setStatus("Your turn");
    };
    rec.onend = function () {
      var was = S.listening;
      S.listening = false; $("pr-mic").classList.remove("on");
      if (live) live.remove();
      var t = finalText.trim();
      if (t) sendTurn(t); else if (was) setStatus("Your turn");
    };
    try {
      S.rec = rec; err("pr-call-error", "");
      rec.start(); S.listening = true; $("pr-mic").classList.add("on");
      setStatus("Listening…", "listening");
    } catch (e) { S.listening = false; }
  }
  function stopListening() {
    if (S.mr) { try { if (S.mr.state !== "inactive") S.mr.stop(); } catch (e) {} return; }
    if (S.rec && S.listening) { try { S.rec.stop(); } catch (e) {} }
  }
  function stopAllAudio() {
    stopSpeaking();
    if (S.mr) { try { var m = S.mr; S.mr = null; m.onstop = null; if (m.state !== "inactive") m.stop(); } catch (e) {} S.listening = false; $("pr-mic").classList.remove("on"); }
    if (S.rec) { try { S.listening = false; S.rec.abort(); } catch (e) {} }
  }

  // ---- end / leave ----
  function leaveCall() {
    var go = function () { stopAllAudio(); clearInterval(S.tick); show("setup"); };
    if (S.userMsgs > 0) {
      showAppConfirm("Leave without a debrief?", { confirmLabel: "Leave", cancelLabel: "Stay" }).then(function (ok) { if (ok) go(); });
    } else go();
  }
  function endCall() {
    stopAllAudio(); clearInterval(S.tick);
    if (S.userMsgs < 2) {
      err("pr-call-error", "Say a bit more first. Two turns is enough for a debrief.");
      S.tick = setInterval(function () {
        var s = Math.floor((Date.now() - S.t0) / 1000);
        $("pr-timer").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      }, 1000);
      return;
    }
    show("debrief");
    $("pr-d-title").innerHTML = 'Writing your <em>debrief</em>…';
    ["pr-d-well", "pr-d-watch", "pr-d-tip"].forEach(function (id) { $(id).textContent = ""; });
    $("pr-score").textContent = "–";
    setRing(0);
    authFetch("/api/conversations/" + S.conv.id + "/debrief", { method: "POST", body: JSON.stringify({}) })
      .then(function (r) { return safeJson(r).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!x.ok) {
          $("pr-d-title").innerHTML = 'Debrief <em>unavailable</em>';
          err("pr-d-error", x.d.error || "Couldn't write the debrief. Please try again.", x.d.upgradeRequired);
          return;
        }
        var d = x.d;
        $("pr-d-title").innerHTML = 'How it <em>went</em>';
        $("pr-d-well").textContent = d.wentWell || "";
        $("pr-d-watch").textContent = d.watchFor || "";
        $("pr-d-tip").textContent = d.tip ? "“" + d.tip.replace(/^[“"]|[”"]$/g, "") + "”" : "";
        if (d.readiness) { $("pr-score").textContent = d.readiness; setRing(d.readiness / 10); }
        $("pr-score-wrap").classList.toggle("v2-hidden", !d.readiness);
      }).catch(function () {
        $("pr-d-title").innerHTML = 'Debrief <em>unavailable</em>';
        err("pr-d-error", "Couldn't write the debrief. Please try again.");
      });
  }
  function setRing(frac) {
    var r = $("pr-ring");
    r.style.transition = "stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)";
    r.setAttribute("stroke-dashoffset", String(326.7 * (1 - frac)));
  }
})();
