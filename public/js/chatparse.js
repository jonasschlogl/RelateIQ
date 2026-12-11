// Turns an exported or pasted chat into a clean list of messages, in the browser.
// Understands: WhatsApp (iPhone and Android .txt, also inside the .zip the phone makes),
// Telegram Desktop (result.json), Instagram / Facebook Messenger (message_1.json), and plain
// pasted "Name: message" lines. Nothing leaves the device until the person presses "Read it".
(function (root) {
  var MEDIA = /^(<media omitted>|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|contact card omitted|<attached: .*>|this message was deleted\.?|you deleted this message\.?|null)$/i;
  var SYSTEM = /(end-to-end encrypted|messages and calls are|changed their phone number|changed the group|missed voice call|missed video call|security code changed|joined using this|added you|left the group|created group)/i;

  function clean(s) {
    return String(s == null ? "" : s).replace(/[‎‏‪-‮]/g, "").replace(/\r/g, "");
  }

  // ---------- WhatsApp ----------
  var D = "(\\d{1,4}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{1,4})";
  var T = "(\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?\\s?(?:[AaPp]\\.?\\s?[Mm]\\.?)?)";
  var WA_IOS = new RegExp("^\\[" + D + ",?\\s+" + T + "\\]\\s+([^:]{1,60}?):\\s?([\\s\\S]*)$");
  var WA_AND = new RegExp("^" + D + ",?\\s+" + T + "\\s+[-\\u2013]\\s+([^:]{1,60}?):\\s?([\\s\\S]*)$");
  var WA_HEAD = new RegExp("^(?:\\[" + D + ",?\\s+" + T + "\\]|" + D + ",?\\s+" + T + "\\s+[-\\u2013])\\s");

  function parseWhatsApp(text) {
    var lines = clean(text).split("\n");
    var raw = [], cur = null, hits = 0, nonEmpty = 0;
    lines.forEach(function (ln) {
      if (!ln.trim()) { if (cur) cur.text += "\n"; return; }
      nonEmpty++;
      var m = WA_IOS.exec(ln) || WA_AND.exec(ln);
      if (m) { hits++; cur = { d: m[1], t: m[2], who: m[3].trim(), text: m[4] }; raw.push(cur); return; }
      if (WA_HEAD.test(ln)) { cur = null; return; } // a system line without a sender
      if (cur) cur.text += "\n" + ln;
    });
    if (hits < 3 || hits < nonEmpty * 0.4) return null;
    // d/m/y or m/d/y: decide from the whole file
    var a = 0, b = 0;
    raw.forEach(function (r) { var p = r.d.split(/[\/.\-]/).map(Number); if (p[0] > 12) a++; if (p[1] > 12) b++; });
    var dayFirst = a >= b;
    var out = [];
    raw.forEach(function (r) {
      var txt = r.text.trim();
      if (!txt) return;
      if (SYSTEM.test(txt) && txt.length < 140) return;
      var p = r.d.split(/[\/.\-]/).map(Number), y, mo, da;
      if (p[0] > 31) { y = p[0]; mo = p[1]; da = p[2]; } else { y = p[2]; if (dayFirst) { da = p[0]; mo = p[1]; } else { mo = p[0]; da = p[1]; } }
      if (y < 100) y += 2000;
      var tm = /(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s?([AaPp])?/.exec(r.t) || [];
      var h = +tm[1] || 0, mi = +tm[2] || 0, s = +tm[3] || 0;
      if (tm[4]) { var pm = /p/i.test(tm[4]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
      var ts = new Date(y, mo - 1, da, h, mi, s).getTime();
      out.push({ t: isFinite(ts) ? ts : null, who: r.who, text: MEDIA.test(txt) ? "[photo or media]" : txt });
    });
    return out.length ? out : null;
  }

  // ---------- JSON exports ----------
  function fixMojibake(s) { try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }

  function parseJson(text) {
    var j;
    try { j = JSON.parse(text); } catch (e) { return null; }
    if (!j || typeof j !== "object") return null;
    // Telegram Desktop
    var arr = Array.isArray(j.messages) ? j.messages : (j.chats && j.chats.list && j.chats.list[0] && j.chats.list[0].messages);
    if (Array.isArray(arr) && arr.length && arr.some(function (m) { return m && m.from !== undefined && m.date; })) {
      var tg = [];
      arr.forEach(function (m) {
        if (!m || m.type !== "message" || !m.from) return;
        var t = m.text;
        if (Array.isArray(t)) t = t.map(function (x) { return typeof x === "string" ? x : (x && x.text) || ""; }).join("");
        t = String(t || "").trim();
        if (!t) t = m.media_type || m.photo ? "[photo or media]" : "";
        if (!t) return;
        var ts = Date.parse(m.date);
        tg.push({ t: isFinite(ts) ? ts : null, who: String(m.from), text: t });
      });
      return tg.length ? tg : null;
    }
    // Instagram / Facebook Messenger (newest first, text is double-encoded)
    if (Array.isArray(j.messages) && j.messages.length && j.messages.some(function (m) { return m && m.sender_name; })) {
      var ig = [];
      j.messages.forEach(function (m) {
        if (!m || !m.sender_name) return;
        var t = typeof m.content === "string" ? fixMojibake(m.content).trim() : "";
        if (!t) { if (m.photos || m.videos || m.audio_files || m.sticker) t = "[photo or media]"; else return; }
        ig.push({ t: +m.timestamp_ms || null, who: fixMojibake(String(m.sender_name)), text: t });
      });
      ig.sort(function (x, y) { return (x.t || 0) - (y.t || 0); });
      return ig.length ? ig : null;
    }
    return null;
  }

  // ---------- plain "Name: text" ----------
  function parsePlain(text) {
    var lines = clean(text).split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length < 6) return null;
    var re = /^([^:\n\[\]]{1,30}):\s+(.+)$/, out = [], count = {}, matched = 0;
    lines.forEach(function (l) {
      var m = re.exec(l);
      if (m && !/^https?$/i.test(m[1])) { matched++; count[m[1].trim()] = (count[m[1].trim()] || 0) + 1; out.push({ t: null, who: m[1].trim(), text: m[2] }); }
      else if (out.length) out[out.length - 1].text += "\n" + l;
    });
    var names = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; });
    if (matched < 6 || matched < lines.length * 0.6 || names.length < 2) return null;
    var top2 = count[names[0]] + count[names[1]];
    if (top2 < matched * 0.85) return null;
    return out;
  }

  function summarize(messages, format) {
    var counts = {};
    messages.forEach(function (m) { counts[m.who] = (counts[m.who] || 0) + 1; });
    var speakers = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).map(function (n) { return { name: n, count: counts[n] }; });
    var times = messages.map(function (m) { return m.t; }).filter(Boolean);
    return {
      format: format,
      messages: messages,
      speakers: speakers,
      from: times.length ? Math.min.apply(null, times) : null,
      to: times.length ? Math.max.apply(null, times) : null,
    };
  }

  // Returns { format, messages:[{t,who,text}], speakers:[{name,count}], from, to } or null.
  function parseChat(text) {
    text = String(text || "");
    if (text.length < 20) return null;
    var first = text.replace(/^﻿/, "").trimStart().charAt(0);
    var m = null, f = "";
    if (first === "{" || first === "[") { m = parseJson(text.replace(/^﻿/, "")); f = "json"; }
    if (!m) { m = parseWhatsApp(text); f = "whatsapp"; }
    if (!m) { m = parsePlain(text); f = "plain"; }
    if (!m || m.length < 2) return null;
    var s = summarize(m, f);
    return s.speakers.length >= 2 ? s : null;
  }

  // ---------- turn it into the text the reader gets ----------
  function dayLabel(ts) {
    return new Date(ts).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }
  function hm(ts) {
    var d = new Date(ts); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
  }
  function firstName(n) { return String(n).trim().split(/\s+/)[0] || n; }

  // opts: { you: "<speaker name that is the user>", since: ms or null }
  function format(parsed, opts) {
    var you = opts.you, since = opts.since || 0, others = {};
    var msgs = parsed.messages.filter(function (m) { return !since || !m.t || m.t >= since; });
    parsed.speakers.forEach(function (s) { if (s.name !== you) others[s.name] = firstName(s.name); });
    var label = function (n) { return n === you ? "You" : (others[n] || n); };
    var out = [], lastDay = "";
    msgs.forEach(function (m) {
      var line = "";
      if (m.t) {
        var dl = dayLabel(m.t);
        if (dl !== lastDay) { out.push("--- " + dl + " ---"); lastDay = dl; }
        line = hm(m.t) + " ";
      }
      out.push(line + label(m.who) + ": " + m.text.replace(/\n+/g, " / "));
    });
    return { text: out.join("\n"), count: msgs.length };
  }

  // ---------- a few numbers worth seeing ----------
  function median(a) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); return a[Math.floor(a.length / 2)]; }

  function stats(parsed, you, since) {
    var msgs = parsed.messages.filter(function (m) { return m.t && (!since || m.t >= since); });
    var counts = {}, replyGaps = {}, starts = {}, longest = { gap: 0, at: null };
    var prev = null;
    msgs.forEach(function (m) {
      counts[m.who] = (counts[m.who] || 0) + 1;
      if (prev) {
        var gap = m.t - prev.t;
        if (gap > longest.gap) longest = { gap: gap, at: prev.t };
        if (gap > 6 * 3600e3) starts[m.who] = (starts[m.who] || 0) + 1;
        else if (m.who !== prev.who) (replyGaps[m.who] = replyGaps[m.who] || []).push(gap);
      } else starts[m.who] = 1;
      prev = m;
    });
    var all = Object.keys(counts);
    if (all.length < 2 || msgs.length < 10) return null;
    var other = parsed.speakers.filter(function (s) { return s.name !== you && counts[s.name]; })[0];
    other = other ? other.name : all.filter(function (n) { return n !== you; })[0];
    return {
      youName: "You", otherName: firstName(other),
      messages: { you: counts[you] || 0, other: counts[other] || 0 },
      reply: { you: median(replyGaps[you] || []), other: median(replyGaps[other] || []) },
      starts: { you: starts[you] || 0, other: starts[other] || 0 },
      longest: longest.gap >= 12 * 3600e3 ? longest : null,
    };
  }

  function human(ms) {
    if (ms == null) return "n/a";
    var m = Math.round(ms / 60000);
    if (m < 1) return "under a minute";
    if (m < 60) return m + " min";
    var h = Math.round(m / 60);
    if (h < 48) return h + " h";
    return Math.round(h / 24) + " days";
  }

  var api = { parseChat: parseChat, format: format, stats: stats, human: human, firstName: firstName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ChatParse = api;
})(typeof window !== "undefined" ? window : globalThis);
