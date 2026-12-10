// Read it for me: screenshots (or pasted text) in, the real picture and replies out.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var files = []; // { dataUrl }
  var ask = "saying";
  var result = null;
  var replyIdx = 0;
  var textMode = false;

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    wire();
  });

  function show(id) {
    ["rd-start", "rd-loading", "rd-picture", "rd-send"].forEach(function (s) { $(s).classList.toggle("v2-hidden", s !== id); });
    window.scrollTo(0, 0);
  }
  function showError(msg, upgrade) {
    var e = $("rd-error");
    e.textContent = msg || "";
    e.classList.toggle("v2-hidden", !msg);
    if (msg && upgrade) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "v2-btn bt sm";
      b.style.marginTop = "10px";
      b.textContent = "See Pro";
      b.addEventListener("click", function () { startCheckout("pro"); });
      e.appendChild(document.createElement("br"));
      e.appendChild(b);
    }
  }

  function wire() {
    var drop = $("rd-drop"), input = $("rd-file");
    $("rd-choose").addEventListener("click", function (e) { e.stopPropagation(); input.click(); });
    drop.addEventListener("click", function (e) { if (e.target === drop || e.target.closest(".rd-drop-ic, b, .v2-small")) input.click(); });
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer && e.dataTransfer.files); });
    document.addEventListener("paste", function (e) {
      var items = (e.clipboardData && e.clipboardData.files) || [];
      if (items.length && !textMode) addFiles(items);
    });
    $("rd-paste-toggle").addEventListener("click", function (e) { e.stopPropagation(); setTextMode(true); });
    $("rd-text-close").addEventListener("click", function () { setTextMode(false); });
    $("rd-ask").addEventListener("click", function (e) {
      var b = e.target.closest("[data-ask]");
      if (!b) return;
      ask = b.dataset.ask;
      Array.prototype.forEach.call($("rd-ask").children, function (x) { x.classList.toggle("on", x === b); });
    });
    $("rd-go").addEventListener("click", run);
    $("rd-to-send").addEventListener("click", function () { replyIdx = 0; renderSend(); show("rd-send"); });
    $("rd-back").addEventListener("click", function () { show("rd-picture"); });
    $("rd-again").addEventListener("click", reset);
    $("rd-new").addEventListener("click", reset);
    $("rd-copy").addEventListener("click", copyReply);
    $("rd-edit").addEventListener("click", toggleEdit);
    $("rd-share-btn").addEventListener("click", shareCard);
  }

  function setTextMode(on) {
    textMode = on;
    $("rd-drop").classList.toggle("v2-hidden", on);
    $("rd-text-wrap").classList.toggle("v2-hidden", !on);
    if (on) $("rd-text").focus();
  }

  function addFiles(list) {
    showError("");
    var arr = Array.prototype.slice.call(list || []).filter(function (f) { return /^image\/(png|jpe?g|webp)$/.test(f.type); });
    if (!arr.length) { showError("Use a PNG, JPG or WebP screenshot."); return; }
    arr.slice(0, 5 - files.length).forEach(function (f) {
      shrink(f, function (dataUrl) {
        if (!dataUrl || files.length >= 5) return;
        files.push({ dataUrl: dataUrl });
        renderThumbs();
      });
    });
    if (files.length + arr.length > 5) showError("Up to 5 screenshots at a time.");
  }

  // Phone screenshots are huge: scale to 1600px on the long side, JPEG 0.85.
  function shrink(file, cb) {
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { showError("That picture couldn't be opened."); cb(null); };
      img.src = r.result;
    };
    r.onerror = function () { cb(null); };
    r.readAsDataURL(file);
  }

  function renderThumbs() {
    var box = $("rd-thumbs");
    box.innerHTML = "";
    files.forEach(function (f, i) {
      var d = document.createElement("div");
      d.className = "rd-thumb";
      var im = document.createElement("img");
      im.src = f.dataUrl; im.alt = "Screenshot " + (i + 1);
      var x = document.createElement("button");
      x.type = "button"; x.setAttribute("aria-label", "Remove screenshot " + (i + 1)); x.textContent = "×";
      x.addEventListener("click", function (e) { e.stopPropagation(); files.splice(i, 1); renderThumbs(); });
      d.appendChild(im); d.appendChild(x);
      box.appendChild(d);
    });
  }

  function reset() {
    files = []; result = null; renderThumbs();
    $("rd-text").value = "";
    setTextMode(false);
    showError("");
    show("rd-start");
  }

  async function run() {
    showError("");
    var text = textMode ? $("rd-text").value.trim() : "";
    if (!textMode && !files.length) { showError("Add a screenshot first, or paste the text."); return; }
    if (textMode && text.length < 8) { showError("Paste a few lines of the conversation first."); return; }
    show("rd-loading");
    try {
      var res = await authFetch("/api/read-it", {
        method: "POST",
        body: JSON.stringify({ ask: ask, text: text, images: textMode ? [] : files.map(function (f, i) { return { name: "screenshot-" + (i + 1) + ".jpg", dataUrl: f.dataUrl }; }) })
      });
      var data = await safeJson(res);
      if (!res.ok) {
        show("rd-start");
        showError(data.error || "Couldn't read that right now.", !!data.upgradeRequired);
        return;
      }
      result = data;
      renderPicture();
      show("rd-picture");
    } catch (e) {
      show("rd-start");
      showError("Couldn't connect to the server. Please try again.");
    }
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function renderPicture() {
    var r = result;
    $("rd-headline").textContent = r.headline;
    $("rd-tension").textContent = "Tension: " + r.tension;
    $("rd-safety").classList.toggle("v2-hidden", !r.safety);
    var chat = $("rd-chat");
    chat.innerHTML = "";
    chat.appendChild(el("p", "v2-kicker", "Your conversation, where it turned"));
    (r.messages || []).forEach(function (m) {
      var b = el("div", "v2-bub " + (m.who === "you" ? "r" : "l"));
      b.appendChild(document.createTextNode(m.text));
      if (m.tag) { b.appendChild(document.createElement("br")); b.appendChild(el("span", "v2-tag", m.tag)); }
      chat.appendChild(b);
    });
    $("rd-pattern").textContent = r.pattern || "";
    $("rd-pattern-why").textContent = r.patternWhy || "";
    $("rd-need").textContent = r.theyNeed || "";
    $("rd-need-why").textContent = r.theyNeedWhy || "";
    $("rd-part").textContent = r.yourPart || "";
    $("rd-part-why").textContent = r.yourPartWhy || "";
    $("rd-to-send").classList.toggle("v2-hidden", !(r.replies && r.replies.length));
  }

  function renderSend() {
    var r = result, reps = r.replies || [];
    $("rd-count").textContent = reps.length + (reps.length === 1 ? " option" : " options");
    var seg = $("rd-seg");
    seg.innerHTML = "";
    reps.forEach(function (rep, i) {
      var b = el("button", i === replyIdx ? "on" : "", rep.label || "Option " + (i + 1));
      b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", i === replyIdx ? "true" : "false");
      b.addEventListener("click", function () { replyIdx = i; endEdit(); renderSend(); });
      seg.appendChild(b);
    });
    $("rd-reply-text").textContent = reps[replyIdx] ? reps[replyIdx].text : "";
    $("rd-why").textContent = r.why || "";
    $("rd-ctx-h").textContent = r.headline;
    $("rd-ctx-p").textContent = "Pattern: " + (r.pattern || "n/a") + ". Tension: " + r.tension + ".";
    $("rd-share-m").textContent = r.tension;
    $("rd-copy").querySelector("span").textContent = "Copy";
  }

  function currentReply() {
    var ed = $("rd-reply-edit");
    return ed.classList.contains("v2-hidden") ? $("rd-reply-text").textContent : ed.value;
  }
  function endEdit() {
    var ed = $("rd-reply-edit");
    if (ed.classList.contains("v2-hidden")) return;
    $("rd-reply-text").textContent = ed.value.trim() || $("rd-reply-text").textContent;
    ed.classList.add("v2-hidden");
    $("rd-reply-text").classList.remove("v2-hidden");
    $("rd-edit").textContent = "Make it more me";
  }
  function toggleEdit() {
    var ed = $("rd-reply-edit");
    if (ed.classList.contains("v2-hidden")) {
      ed.value = $("rd-reply-text").textContent;
      ed.classList.remove("v2-hidden");
      $("rd-reply-text").classList.add("v2-hidden");
      $("rd-edit").textContent = "Done";
      ed.focus();
    } else endEdit();
  }

  function copyReply() {
    var t = currentReply();
    var done = function () { var s = $("rd-copy").querySelector("span"); s.textContent = "Copied"; setTimeout(function () { s.textContent = "Copy"; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
  }

  // The share card: pattern and tension only. No names, no messages.
  async function shareCard() {
    var r = result;
    try { if (document.fonts && document.fonts.load) { await document.fonts.load('500 80px "Fraunces"'); await document.fonts.load('700 30px "DM Sans"'); } } catch (e) {}
    var c = document.createElement("canvas");
    c.width = 1080; c.height = 1350;
    var x = c.getContext("2d");
    x.fillStyle = "#3b2218"; x.fillRect(0, 0, 1080, 1350);
    var g1 = x.createRadialGradient(900, 160, 0, 900, 160, 420); g1.addColorStop(0, "rgba(245,143,171,.55)"); g1.addColorStop(1, "rgba(245,143,171,0)");
    x.fillStyle = g1; x.fillRect(0, 0, 1080, 1350);
    var g2 = x.createRadialGradient(120, 1180, 0, 120, 1180, 420); g2.addColorStop(0, "rgba(249,217,138,.38)"); g2.addColorStop(1, "rgba(249,217,138,0)");
    x.fillStyle = g2; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = "#f9d98a"; x.font = '700 30px "DM Sans", sans-serif'; x.textBaseline = "alphabetic";
    x.fillText("THE PATTERN WE FOUND", 90, 330);
    x.fillStyle = "#fff3e2"; x.font = '500 104px "Fraunces", Georgia, serif';
    wrap(x, r.pattern || "Our pattern", 90, 470, 900, 118);
    x.fillStyle = "#f4b8c4"; x.font = '700 30px "DM Sans", sans-serif';
    x.fillText("TENSION", 90, 880);
    x.fillStyle = "#f58fab"; x.font = '500 120px "Fraunces", Georgia, serif';
    x.fillText(cap(r.tension), 90, 1000);
    x.fillStyle = "rgba(255,243,226,.75)"; x.font = '500 30px "DM Sans", sans-serif';
    x.fillText("Names and messages stay private.", 90, 1180);
    x.fillStyle = "#fff3e2"; x.font = '600 38px "Fraunces", Georgia, serif';
    x.fillText("RelationshipAI", 90, 1262);
    x.fillStyle = "#f9d98a"; x.font = '700 28px "DM Sans", sans-serif';
    x.fillText("relationshipaiadvice.com", 90, 1308);
    c.toBlob(async function (blob) {
      if (!blob) return;
      var file = new File([blob], "our-pattern.png", { type: "image/png" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "Our pattern" }); return; }
      } catch (e) { if (e && e.name === "AbortError") return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "our-pattern.png";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }, "image/png");
  }
  function wrap(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(" "), line = "";
    words.forEach(function (w) {
      var t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t;
    });
    ctx.fillText(line, x, y);
  }
})();
