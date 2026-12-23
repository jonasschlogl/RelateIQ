// Dictation in the message box.
// The mic records a short clip in the browser, the server turns it into text (the model detects the spoken language by itself, so any
// language works, also mixed ones), and the words land in the message box for you to read and edit before sending. Audio is not kept.
// Browsers without recording support fall back to their own speech recognition, and without either the button is not shown.
(function () {
  var CAN_RECORD = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!CAN_RECORD && !SR) return;

  var MAX_SECONDS = 180;
  var btn = null, bar = null, input = null;
  var state = "idle"; // idle | recording | sending
  var stream = null, recorder = null, chunks = [], timer = null, startedAt = 0, audioCtx = null, analyser = null, raf = 0, peak = 0, cancelled = false;

  function $(id) { return document.getElementById(id); }
  function fmt(s) { return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function err(msg, opts) { if (typeof showComposerError === "function") showComposerError(msg, opts); }

  function pickType() {
    var list = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    for (var i = 0; i < list.length; i++) { try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {} }
    return "";
  }

  function setBtn() {
    if (!btn) return;
    btn.disabled = state === "sending";
    btn.classList.toggle("on", state === "recording");
    btn.setAttribute("aria-pressed", String(state === "recording"));
    btn.title = state === "recording" ? "Stop and write it out" : "Speak instead of typing";
    btn.setAttribute("aria-label", btn.title);
  }

  function buildBar() {
    if (bar) return bar;
    bar = document.createElement("div");
    bar.className = "voice-bar";
    bar.hidden = true;
    bar.setAttribute("role", "status");
    var bars = ""; for (var i = 0; i < 28; i++) bars += "<i></i>";
    bar.innerHTML = '<button type="button" class="vb-x" aria-label="Cancel recording" title="Cancel">&#10005;</button>' +
      '<span class="vb-dot" aria-hidden="true"></span><span class="vb-time">0:00</span>' +
      '<span class="vb-wave" aria-hidden="true">' + bars + '</span>' +
      '<span class="vb-msg"></span>' +
      '<button type="button" class="vb-ok" aria-label="Done, write it out" title="Done">&#10003;</button>';
    var composer = $("composer");
    var ta = $("input");
    composer.insertBefore(bar, ta.nextSibling);
    bar.querySelector(".vb-x").addEventListener("click", function () { cancel(); });
    bar.querySelector(".vb-ok").addEventListener("click", function () { finish(); });
    return bar;
  }

  function showBar(mode, msg) {
    buildBar();
    bar.hidden = false;
    bar.dataset.mode = mode;
    bar.querySelector(".vb-msg").textContent = msg || "";
  }
  function hideBar() { if (bar) bar.hidden = true; }

  function cleanup() {
    clearInterval(timer); timer = null;
    cancelAnimationFrame(raf);
    try { if (audioCtx) audioCtx.close(); } catch (e) {}
    audioCtx = null; analyser = null;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  }

  function drawLevel() {
    if (!analyser || !bar) return;
    var data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    var max = 0;
    for (var i = 0; i < data.length; i++) { var v = Math.abs(data[i] - 128) / 128; if (v > max) max = v; }
    if (max > peak) peak = max;
    var els = bar.querySelectorAll(".vb-wave i");
    // newest level on the right, older ones shift left
    for (var k = 0; k < els.length - 1; k++) els[k].style.height = els[k + 1].style.height || "4px";
    els[els.length - 1].style.height = Math.max(4, Math.min(26, Math.round(4 + max * 60))) + "px";
    raf = requestAnimationFrame(drawLevel);
  }

  async function start() {
    input = $("input");
    if (!input || state !== "idle") return;
    if (!CAN_RECORD) return startWebSpeech();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      err(e && e.name === "NotFoundError" ? "No microphone found on this device." : "The microphone is blocked. Allow it for this site in your browser settings, then try again.");
      return;
    }
    chunks = []; peak = 0; cancelled = false;
    var type = pickType();
    try { recorder = type ? new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream); }
    catch (e) { cleanup(); err("Recording isn't available in this browser. You can still type."); return; }
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = onStopped;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      var src = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser(); analyser.fftSize = 512;
      src.connect(analyser);
    } catch (e) { analyser = null; }
    recorder.start(1000);
    startedAt = Date.now();
    state = "recording"; setBtn();
    showBar("rec", "Speak in any language");
    bar.querySelector(".vb-time").textContent = "0:00";
    timer = setInterval(function () {
      var s = Math.floor((Date.now() - startedAt) / 1000);
      bar.querySelector(".vb-time").textContent = fmt(s);
      if (s >= MAX_SECONDS) finish();
    }, 250);
    if (analyser) drawLevel();
  }

  function finish() { if (state === "recording" && recorder && recorder.state !== "inactive") recorder.stop(); }
  function cancel() {
    if (state !== "recording") return;
    cancelled = true;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  async function onStopped() {
    var seconds = (Date.now() - startedAt) / 1000;
    var type = (recorder && recorder.mimeType) || (chunks[0] && chunks[0].type) || "audio/webm";
    cleanup();
    if (cancelled) { state = "idle"; setBtn(); hideBar(); return; }
    var blob = new Blob(chunks, { type: type });
    if (seconds < 0.7 || blob.size < 1500) { state = "idle"; setBtn(); hideBar(); err("That was too short. Tap the mic and speak a little longer."); return; }
    // nothing but background noise: don't send it (such clips also make speech models invent words)
    if (peak < 0.03) { state = "idle"; setBtn(); hideBar(); err("I didn't hear anything. Check that the right microphone is selected and try again."); return; }
    state = "sending"; setBtn();
    showBar("busy", "Writing it out…");
    try {
      var res = await authFetch("/api/transcribe", { method: "POST", headers: { "Content-Type": type.split(";")[0] }, body: blob });
      var data = await safeJson(res);
      if (!res.ok) { err(data.error || "Couldn't turn that into text. You can still type.", { upgradeRequired: !!data.upgradeRequired }); }
      else if (!data.text) { err("I couldn't make out any words. Try again, a bit closer to the microphone."); }
      else insert(data.text);
    } catch (e) {
      err("Couldn't reach the server. You can still type.");
    }
    state = "idle"; setBtn(); hideBar();
  }

  function insert(text) {
    var cur = input.value;
    input.value = cur + (cur && !/\s$/.test(cur) ? " " : "") + text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) {}
  }

  // ---- fallback: the browser's own speech recognition (older browsers without recording) ----
  var rec = null;
  function startWebSpeech() {
    var l = "";
    try { l = localStorage.getItem("relateiq_lang") || ""; } catch (e) {}
    var base = input.value, finalText = "";
    rec = new SR();
    rec.lang = l ? l : (navigator.language || "en-US");
    rec.continuous = true; rec.interimResults = true;
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) finalText += (finalText ? " " : "") + r[0].transcript.trim(); else interim += r[0].transcript;
      }
      var spoken = (finalText + (interim ? " " + interim : "")).trim();
      input.value = base + (base && spoken && !/\s$/.test(base) ? " " : "") + spoken;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    rec.onerror = function (e) { if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) err("The microphone is blocked. Allow it for this site in your browser settings, then try again."); };
    rec.onend = function () { state = "idle"; setBtn(); hideBar(); rec = null; };
    try { rec.start(); state = "recording"; setBtn(); showBar("rec", "Listening…"); startedAt = Date.now(); bar.querySelector(".vb-time").textContent = ""; bar.querySelector(".vb-ok").onclick = function () { try { rec.stop(); } catch (e) {} }; bar.querySelector(".vb-x").onclick = function () { try { rec.abort(); } catch (e) {} }; } catch (e) { state = "idle"; setBtn(); }
  }

  function mount() {
    var barEl = document.querySelector("#composer .composer-bar");
    var send = $("send-btn");
    if (!barEl || !send || $("mic-btn")) return;
    btn = document.createElement("button");
    btn.type = "button"; btn.id = "mic-btn"; btn.className = "mic-btn";
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    barEl.insertBefore(btn, send);
    setBtn();
    btn.addEventListener("click", function () { if (state === "recording") finish(); else if (state === "idle") start(); });
    // leaving the tab or sending ends a recording cleanly
    document.addEventListener("visibilitychange", function () { if (document.hidden && state === "recording") finish(); });
    send.addEventListener("click", function () { if (state === "recording") cancel(); }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
