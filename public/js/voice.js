// Dictation in the message box: a mic button that types what you say, using the browser's own speech recognition.
// Hidden on browsers that don't have it. The words land in the box as text, so nothing else in the app changes: you can edit before sending.
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;

  // speech recognition needs a locale; the app's chosen language if there is one, otherwise the browser's
  var LOCALES = { en: "en-US", sk: "sk-SK", cs: "cs-CZ", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT", pt: "pt-PT", nl: "nl-NL", pl: "pl-PL", sv: "sv-SE", no: "nb-NO", nb: "nb-NO", da: "da-DK", fi: "fi-FI", ro: "ro-RO", hu: "hu-HU" };
  function locale() {
    var l = "";
    try { l = localStorage.getItem("relateiq_lang") || ""; } catch (e) {}
    if (l && LOCALES[l]) return LOCALES[l];
    return navigator.language || "en-US";
  }

  var rec = null, listening = false, base = "", finalText = "", btn = null, input = null;

  function setUi(on) {
    listening = on;
    if (!btn) return;
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on ? "Stop dictating" : "Dictate with your voice";
    btn.setAttribute("aria-label", btn.title);
  }

  function write(interim) {
    var spoken = (finalText + (interim ? (finalText ? " " : "") + interim : "")).replace(/\s+/g, " ").trim();
    input.value = base + (base && spoken && !/\s$/.test(base) ? " " : "") + spoken;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function stop() { if (rec) { try { rec.stop(); } catch (e) {} } }

  function start() {
    input = document.getElementById("input");
    if (!input) return;
    base = input.value;
    finalText = "";
    rec = new SR();
    rec.lang = locale();
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) finalText += (finalText ? " " : "") + r[0].transcript.trim();
        else interim += r[0].transcript;
      }
      write(interim.trim());
    };
    rec.onerror = function (e) {
      if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) {
        if (typeof showComposerError === "function") showComposerError("The microphone is blocked. Allow it for this site in your browser, then try again.");
      } else if (e && e.error === "no-speech") {
        /* nothing said, just stop quietly */
      } else if (e && e.error !== "aborted" && typeof showComposerError === "function") {
        showComposerError("Dictation isn't working right now. You can still type.");
      }
    };
    rec.onend = function () { setUi(false); rec = null; if (input) input.focus(); };
    try { rec.start(); setUi(true); } catch (e) { setUi(false); rec = null; }
  }

  function mount() {
    var bar = document.querySelector("#composer .composer-bar");
    var send = document.getElementById("send-btn");
    if (!bar || !send || document.getElementById("mic-btn")) return;
    btn = document.createElement("button");
    btn.type = "button";
    btn.id = "mic-btn";
    btn.className = "mic-btn";
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    bar.insertBefore(btn, send);
    setUi(false);
    btn.addEventListener("click", function () { if (listening) stop(); else start(); });
    // sending (button or Enter) ends the dictation first, so a late word can't land in the next message
    send.addEventListener("click", stop, true);
    var inp = document.getElementById("input");
    if (inp) inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) stop(); }, true);
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
