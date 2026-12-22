// Opens a chat the person uploads to Coach: an exported chat (.txt, .zip, .json) is read in the browser and sent to Coach as
// context, screenshots go as normal attachments. Coach then asks what the person wants to know.
(function () {
  var MAX_CHARS = 220000;
  var isChatFile = function (f) { return /\.(txt|json|zip)$/i.test(f.name || "") || /^(text\/plain|application\/json|application\/zip|application\/x-zip-compressed)$/.test(f.type); };
  var isImage = function (f) { return /^image\/(png|jpe?g|webp)$/.test(f.type); };
  var fmtMonth = function (ts) { return new Date(ts).toLocaleDateString("en-GB", { month: "short", year: "numeric" }); };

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

  function clampText(text) {
    if (text.length <= MAX_CHARS) return text;
    var head = Math.floor(MAX_CHARS * 0.08);
    return text.slice(0, head) + "\n[... the middle of the chat is left out ...]\n" + text.slice(text.length - (MAX_CHARS - head - 60));
  }

  // files: FileList or array. Resolves to {kind:"chat", ...} | {kind:"images", files} | {error}
  async function read(files, userName) {
    var all = Array.prototype.slice.call(files || []);
    var chatFile = all.filter(isChatFile)[0];
    if (chatFile) {
      if (chatFile.size > 90 * 1024 * 1024) return { error: "That file is very large, it probably includes photos and videos. Export the chat 'Without media' and try again." };
      var text = "";
      try {
        text = /\.zip$/i.test(chatFile.name) || /zip/.test(chatFile.type) ? await unzipChat(await chatFile.arrayBuffer()) : await chatFile.text();
      } catch (e) { text = ""; }
      if (!text) return { error: "I couldn't find a chat inside that file. In WhatsApp: open the chat, Export chat, Without media." };
      var parsed = window.ChatParse && ChatParse.parseChat(text);
      if (!parsed) return { error: "That doesn't look like a chat I can read. WhatsApp, Telegram, Instagram and Messenger exports work." };
      var first = String(userName || "").trim().split(/\s+/)[0].toLowerCase();
      var you = null;
      if (first) parsed.speakers.forEach(function (s) { if (!you && ChatParse.firstName(s.name).toLowerCase() === first) you = s.name; });
      var f = ChatParse.format(parsed, { you: you, since: 0 });
      var names = parsed.speakers.slice(0, 2).map(function (s) { return ChatParse.firstName(s.name); });
      var span = parsed.from && parsed.to ? fmtMonth(parsed.from) + (fmtMonth(parsed.from) === fmtMonth(parsed.to) ? "" : " to " + fmtMonth(parsed.to)) : "";
      return {
        kind: "chat",
        text: clampText(f.text),
        count: f.count,
        source: parsed.format,
        names: names,
        you: you ? ChatParse.firstName(you) : null,
        from: parsed.from || null,
        to: parsed.to || null,
        stats: (function () { try { return you ? ChatParse.stats(parsed, you, 0) : null; } catch (e) { return null; } })(),
        summary: "Uploaded a chat: " + f.count.toLocaleString("en-GB") + " messages between " + names.join(" and ") + (parsed.speakers.length > 2 ? " and others" : "") + (span ? ", " + span : "") + ".",
      };
    }
    var imgs = all.filter(isImage);
    if (imgs.length) return { kind: "images", files: imgs.slice(0, 8) };
    return { error: "Use screenshots (PNG, JPG, WebP) or an exported chat (.txt, .zip, .json)." };
  }

  // Screenshots are shrunk in the browser (long side 1600 px, JPEG) so eight of them stay well under the size limit.
  function shrink(file) {
    return new Promise(function (resolve) {
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, 1600 / Math.max(w, h));
          var cv = document.createElement("canvas");
          cv.width = Math.round(w * s); cv.height = Math.round(h * s);
          var ctx = cv.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = function () { resolve(null); };
        img.src = r.result;
      };
      r.onerror = function () { resolve(null); };
      r.readAsDataURL(file);
    });
  }
  async function shrinkAll(files) {
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var d = await shrink(files[i]);
      if (d) out.push({ name: "screenshot-" + (out.length + 1) + ".jpg", mimeType: "image/jpeg", dataUrl: d, size: Math.floor(d.length * 0.75), kind: "image" });
    }
    return out;
  }

  // For learning how a partner writes: chat exports and plain text files become one block of "Name: text" lines (the most recent part).
  async function readForPartner(files, maxChars) {
    maxChars = maxChars || 12000;
    var parts = [], bad = 0;
    var list = Array.prototype.slice.call(files || []).slice(0, 5);
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      try {
        var text = /\.zip$/i.test(f.name) || /zip/.test(f.type) ? await unzipChat(await f.arrayBuffer()) : await f.text();
        if (!text) { bad++; continue; }
        var parsed = window.ChatParse && /\.(txt|json|zip)$/i.test(f.name) ? ChatParse.parseChat(text) : null;
        if (parsed) parts.push(parsed.messages.map(function (m) { return m.who + ": " + String(m.text).replace(/\n+/g, " / "); }).join("\n"));
        else parts.push(String(text).trim());
      } catch (e) { bad++; }
    }
    var out = parts.join("\n\n").trim();
    if (out.length > maxChars) out = out.slice(out.length - maxChars);
    return { text: out, unreadable: bad };
  }

  window.ChatFile = { read: read, shrinkAll: shrinkAll, readForPartner: readForPartner };
})();
