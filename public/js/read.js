// Read it for me: screenshots, a whole exported chat, or pasted text in; the real picture and replies out.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var files = []; // { dataUrl }
  var ask = "saying";
  var result = null;
  var replyIdx = 0;
  var textMode = false;
  var chat = null; // { parsed, you, since, source }
  var lastStats = null;
  var pasteTimer = null;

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
      b.addEventListener("click", function () { if (window.V2_EMBED && window.parent !== window) window.parent.postMessage({ readit: "upgrade" }, location.origin); else startCheckout("pro"); });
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
    $("rd-text").addEventListener("input", function () { clearTimeout(pasteTimer); pasteTimer = setTimeout(checkPasted, 450); });
    $("rd-chat-clear").addEventListener("click", function () { clearChat(); });
    $("rd-who").addEventListener("click", function (e) {
      var b = e.target.closest("[data-who]");
      if (!b || !chat) return;
      chat.you = chat.parsed.speakers[+b.dataset.who].name;
      drawWho();
    });
    $("rd-range").addEventListener("change", function () { if (chat) chat.since = sinceFor(+this.value); });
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
    $("rd-coach").addEventListener("click", sendToCoach);
    $("rd-coach2").addEventListener("click", function () { sendToCoach(true); });
    $("rd-edit").addEventListener("click", toggleEdit);
    $("rd-share-btn").addEventListener("click", shareCard);
  }

  function setTextMode(on) {
    textMode = on;
    $("rd-drop").classList.toggle("v2-hidden", on);
    $("rd-text-wrap").classList.toggle("v2-hidden", !on);
    if (on) $("rd-text").focus();
  }

  function isChatFile(f) { return /\.(txt|json|zip)$/i.test(f.name || "") || /^(text\/plain|application\/json|application\/zip|application\/x-zip-compressed)$/.test(f.type); }

  function addFiles(list) {
    showError("");
    var all = Array.prototype.slice.call(list || []);
    var chatFile = all.filter(isChatFile)[0];
    if (chatFile) { readChatFile(chatFile); return; }
    var arr = all.filter(function (f) { return /^image\/(png|jpe?g|webp)$/.test(f.type); });
    if (!arr.length) { showError("Use screenshots (PNG, JPG, WebP) or an exported chat (.txt, .zip, .json)."); return; }
    if (chat) clearChat();
    arr.slice(0, 8 - files.length).forEach(function (f) {
      shrink(f, function (dataUrl) {
        if (!dataUrl || files.length >= 8) return;
        files.push({ dataUrl: dataUrl });
        renderThumbs();
      });
    });
    if (files.length + arr.length > 8) showError("Up to 8 screenshots at a time. For a longer chat, use the exported file.");
  }

  // ---- whole chats ----
  async function readChatFile(f) {
    if (f.size > 90 * 1024 * 1024) { showError("That file is very large, it probably includes photos and videos. Export the chat 'Without media' and try again."); return; }
    try {
      var text;
      if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) text = await unzipChat(await f.arrayBuffer());
      else text = await f.text();
      if (!text) { showError("I couldn't find a chat inside that file. In WhatsApp: open the chat, Export chat, Without media."); return; }
      loadChatText(text, "file");
    } catch (e) {
      showError("I couldn't open that file. Try exporting the chat 'Without media', or paste the text instead.");
    }
  }

  function loadChatText(text, source) {
    var parsed = window.ChatParse && ChatParse.parseChat(text);
    if (!parsed) {
      if (source === "file") showError("That doesn't look like a chat I can read. WhatsApp, Telegram, Instagram and Messenger exports work. Otherwise paste the text, one message per line.");
      return false;
    }
    files = []; renderThumbs();
    chat = { parsed: parsed, you: null, since: 0, source: source };
    if (parsed.speakers.length === 2) { /* still ask, but it is one tap */ }
    drawChat();
    return true;
  }

  function checkPasted() {
    var t = $("rd-text").value;
    if (t.length < 200) { if (chat && chat.source === "paste") clearChat(true); return; }
    if (chat && chat.source === "file") return;
    var parsed = window.ChatParse && ChatParse.parseChat(t);
    if (parsed) { if (!chat || chat.source !== "paste") { chat = { parsed: parsed, you: null, since: 0, source: "paste" }; } else { chat.parsed = parsed; if (chat.you && !parsed.speakers.some(function (s) { return s.name === chat.you; })) chat.you = null; } drawChat(); }
    else if (chat && chat.source === "paste") clearChat(true);
  }

  function clearChat(keepText) {
    chat = null;
    $("rd-chat-box").classList.add("v2-hidden");
    $("rd-drop").classList.toggle("v2-hidden", textMode);
    $("rd-text-wrap").classList.toggle("v2-hidden", !textMode);
    if (!keepText) $("rd-text").value = "";
  }

  function sinceFor(days) { return days ? Date.now() - days * 86400000 : 0; }

  function fmtDate(ts) { return new Date(ts).toLocaleDateString("en-GB", { month: "short", year: "numeric" }); }

  function drawChat() {
    var p = chat.parsed;
    var names = p.speakers.slice(0, 2).map(function (s) { return ChatParse.firstName(s.name); }).join(" and ");
    var span = p.from && p.to ? ", " + fmtDate(p.from) + (fmtDate(p.from) === fmtDate(p.to) ? "" : " to " + fmtDate(p.to)) : "";
    $("rd-chat-sum").textContent = p.messages.length.toLocaleString("en-GB") + " messages between " + names + (p.speakers.length > 2 ? " and others" : "") + span + ".";
    $("rd-range-wrap").classList.toggle("v2-hidden", !p.from);
    if (!p.from) chat.since = 0;
    if (chat.source === "file") { $("rd-drop").classList.add("v2-hidden"); $("rd-text-wrap").classList.add("v2-hidden"); }
    $("rd-chat-box").classList.remove("v2-hidden");
    drawWho();
  }

  function drawWho() {
    var box = $("rd-who");
    box.innerHTML = "";
    chat.parsed.speakers.slice(0, 6).forEach(function (sp, i) {
      var b = el("button", "v2-opt" + (chat.you === sp.name ? " on" : ""), sp.name);
      b.type = "button"; b.dataset.who = String(i);
      box.appendChild(b);
    });
  }

  // A .zip from the phone's "Export chat": read the first .txt or .json inside, in the browser.
  async function unzipChat(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) return "";
    var count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), best = null;
    for (var n = 0; n < count && dv.getUint32(p, true) === 0x02014b50; n++) {
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el2 = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      if (/\.(txt|json)$/i.test(name) && !/\/$/.test(name) && !/__MACOSX/.test(name)) {
        var score = (/chat/i.test(name) ? 2 : 0) + (/\.txt$/i.test(name) ? 1 : 0);
        if (!best || score > best.score) best = { score: score, method: method, csize: csize, lo: lo };
      }
      p += 46 + nl + el2 + cl;
    }
    if (!best) return "";
    var ln = dv.getUint16(best.lo + 26, true), le = dv.getUint16(best.lo + 28, true), start = best.lo + 30 + ln + le;
    var data = u8.subarray(start, start + best.csize);
    if (best.method === 0) return new TextDecoder().decode(data);
    if (best.method !== 8 || typeof DecompressionStream === "undefined") return "";
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new TextDecoder().decode(await new Response(stream).arrayBuffer());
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
    clearChat();
    $("rd-text").value = "";
    setTextMode(false);
    showError("");
    show("rd-start");
  }

  async function run() {
    showError("");
    var text = textMode ? $("rd-text").value.trim() : "";
    lastStats = null;
    if (chat) {
      if (!chat.you) { showError("Tap which one is you first."); return; }
      var f = ChatParse.format(chat.parsed, { you: chat.you, since: chat.since });
      if (f.count < 2) { showError("There are no messages in that time range. Pick a longer one."); return; }
      text = f.text;
      lastStats = ChatParse.stats(chat.parsed, chat.you, chat.since);
    } else {
      if (!textMode && !files.length) { showError("Add screenshots or a chat file first, or paste the text."); return; }
      if (textMode && text.length < 8) { showError("Paste a few lines of the conversation first."); return; }
    }
    var useImages = !chat && !textMode;
    show("rd-loading");
    try {
      var res = await authFetch("/api/read-it", {
        method: "POST",
        body: JSON.stringify({ ask: ask, text: text, images: !useImages ? [] : files.map(function (f, i) { return { name: "screenshot-" + (i + 1) + ".jpg", dataUrl: f.dataUrl }; }) })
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

  // Inside Coach: hand a short summary of the reading to the chat, which sends it as the next message.
  function sendToCoach(withReply) {
    if (!result || window.parent === window) return;
    var other = lastStats && lastStats.otherName ? lastStats.otherName : "them";
    var parts = ["I just ran my chat with " + other + " through Read it. Here is what it found."];
    if (result.headline) parts.push(result.headline);
    if (result.pattern) parts.push("The pattern: " + result.pattern + (result.patternWhy ? " (" + result.patternWhy + ")" : ""));
    if (result.theyNeed) parts.push("What " + other + " likely needs: " + result.theyNeed);
    if (result.yourPart) parts.push("My part: " + result.yourPart);
    if (withReply === true) { try { var rep = currentReply(); if (rep) parts.push("The reply I am thinking of sending: \"" + rep + "\""); } catch (e) {} }
    parts.push("What should I do next?");
    window.parent.postMessage({ readit: "coach", text: parts.join("\n\n") }, location.origin);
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
    var arc = $("rd-arc");
    arc.textContent = r.arc || "";
    arc.classList.toggle("v2-hidden", !r.arc);
    $("rd-trim").classList.toggle("v2-hidden", !r.trimmed);
    renderStats();
    $("rd-pattern").textContent = r.pattern || "";
    $("rd-pattern-why").textContent = r.patternWhy || "";
    $("rd-need").textContent = r.theyNeed || "";
    $("rd-need-why").textContent = r.theyNeedWhy || "";
    $("rd-part").textContent = r.yourPart || "";
    $("rd-part-why").textContent = r.yourPartWhy || "";
    $("rd-to-send").classList.toggle("v2-hidden", !(r.replies && r.replies.length));
  }

  function renderStats() {
    var st = lastStats, card = $("rd-stats");
    if (!st) { card.classList.add("v2-hidden"); return; }
    var g = $("rd-stat-grid");
    g.innerHTML = "";
    function row(label, a, b) {
      var r = el("div", "rd-stat");
      r.appendChild(el("span", "rd-stat-l", label));
      var v = el("span", "rd-stat-v");
      v.appendChild(el("b", "", a)); v.appendChild(document.createTextNode(" · ")); v.appendChild(el("b", "", b));
      r.appendChild(v);
      g.appendChild(r);
    }
    var Y = "You", O = st.otherName;
    row("Messages", Y + " " + st.messages.you, O + " " + st.messages.other);
    row("Usually replies in", Y + " " + ChatParse.human(st.reply.you), O + " " + ChatParse.human(st.reply.other));
    row("Starts the conversation", Y + " " + st.starts.you, O + " " + st.starts.other);
    if (st.longest) row("Longest silence", ChatParse.human(st.longest.gap), "from " + new Date(st.longest.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    card.classList.remove("v2-hidden");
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
