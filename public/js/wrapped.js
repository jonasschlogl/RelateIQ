// Wrapped: a private monthly card (numbers + one pattern) you can share as a picture.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var data = null;
  var PETAL = "M50 88C20 64 6 46 6 30C6 16 17 8 29 8C38 8 46 13 50 21C54 13 62 8 71 8C83 8 94 16 94 30C94 46 80 64 50 88Z";

  document.addEventListener("DOMContentLoaded", function () {
    requireAuth();
    var m = new URLSearchParams(location.search).get("month");
    authFetch("/api/wrapped" + (m ? "?month=" + encodeURIComponent(m) : "")).then(safeJson).then(function (d) {
      if (!d || d.error) { say(d && d.error || "Couldn't load your Wrapped."); return; }
      data = d;
      var name = (d.monthLabel || "month").split(" ")[0];
      $("wr-kicker").textContent = "Wrapped · " + d.monthLabel;
      $("wr-card-k").textContent = "Your " + name;
      $("wn-p").textContent = d.practiced; $("wn-c").textContent = d.checked; $("wn-s").textContent = d.bestStreak;
      var chg = d.changed || (d.activeDays ? d.activeDays + " days you showed up for your relationship." : "A fresh start. The first step is the hardest.");
      $("wr-chg-t").textContent = chg;
      $("wr-empty").classList.toggle("v2-hidden", !d.empty);
      $("wr-share").disabled = $("wr-save").disabled = !!d.empty;
    }).catch(function () { say("Couldn't load your Wrapped."); });
    $("wr-share").addEventListener("click", function () { render().then(function (blob) { if (blob) share(blob); }); });
    $("wr-save").addEventListener("click", function () { render().then(function (blob) { if (blob) download(blob); }); });
  });

  function say(t) { var e = $("wr-msg"); e.textContent = t; e.classList.remove("v2-hidden"); }

  function wrap(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(/\s+/), line = "", yy = y;
    words.forEach(function (w) {
      var t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
    });
    if (line) { ctx.fillText(line, x, yy); yy += lh; }
    return yy;
  }
  function petal(ctx, x, y, rot, scale, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale); ctx.translate(-50, -88);
    ctx.fillStyle = color; ctx.fill(new Path2D(PETAL)); ctx.restore();
  }

  function render() {
    if (!data) return Promise.resolve(null);
    var fontsReady = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('500 80px "Fraunces"'), document.fonts.load('italic 500 80px "Fraunces"'), document.fonts.load('600 30px "DM Sans"')]).catch(function () {})
      : Promise.resolve();
    return fontsReady.then(function () {
      var W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
      var ctx = c.getContext("2d");
      var SERIF = '"Fraunces", Georgia, serif', SANS = '"DM Sans", system-ui, sans-serif';
      ctx.fillStyle = "#3b2218"; ctx.fillRect(0, 0, W, H);
      var blob = function (x, y, r, col, a) { var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };
      blob(940, 140, 560, "#f58fab", .5); blob(100, 1400, 520, "#f9d98a", .32);
      // logo
      var lx = 126, ly = 150; [0, 1, 2, 3].forEach(function (i) { ctx.save(); ctx.translate(lx, ly); ctx.rotate(i * Math.PI / 2); ctx.translate(0, -9); petal(ctx, 0, 0, 0, .5, i % 2 ? "#f58fab" : "#f9d98a"); ctx.restore(); });
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      ctx.font = "600 52px " + SERIF; ctx.fillStyle = "#fff3e2"; ctx.fillText("Relationship", 190, 170);
      var w1 = ctx.measureText("Relationship").width; ctx.fillStyle = "#f58fab"; ctx.fillText("AI", 190 + w1, 170);
      var name = (data.monthLabel || "month").split(" ")[0];
      ctx.fillStyle = "#f9d98a"; ctx.font = "700 32px " + SANS; if ("letterSpacing" in ctx) ctx.letterSpacing = "5px";
      ctx.fillText(("YOUR " + name).toUpperCase(), 90, 340); if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.fillStyle = "#fff3e2"; ctx.font = "500 124px " + SERIF; ctx.fillText("You showed up", 90, 470);
      ctx.fillStyle = "#f58fab"; ctx.font = "italic 500 124px " + SERIF; ctx.fillText("for it.", 90, 598);
      var rows = [[data.practiced, "#f9d98a", "hard talks", "practised out loud"], [data.checked, "#f58fab", "messages checked", "before sending"], [data.bestStreak, "#f4b8c4", "day best streak", ""]];
      var y = 880;
      rows.forEach(function (r) {
        ctx.fillStyle = r[1]; ctx.font = "500 230px " + SERIF; ctx.fillText(String(r[0]), 90, y);
        var nx = 90 + ctx.measureText(String(r[0])).width + 40;
        ctx.fillStyle = "rgba(255,243,226,.88)"; ctx.font = "600 46px " + SANS;
        if (r[3]) { ctx.fillText(r[2], nx, y - 70); ctx.fillText(r[3], nx, y - 15); } else ctx.fillText(r[2], nx, y - 40);
        y += 262;
      });
      // what changed box
      var chg = $("wr-chg-t").textContent;
      var bx = 70, bw = W - 140, by = 1500, bh = 250;
      ctx.fillStyle = "rgba(255,243,226,.12)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 56) : ctx.rect(bx, by, bw, bh); ctx.fill();
      ctx.fillStyle = "#f9d98a"; ctx.font = "700 28px " + SANS; if ("letterSpacing" in ctx) ctx.letterSpacing = "4px"; ctx.fillText("WHAT CHANGED", bx + 50, by + 66); if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ctx.fillStyle = "#fff3e2"; ctx.font = "500 50px " + SERIF; wrap(ctx, chg, bx + 50, by + 134, bw - 100, 62);
      ctx.fillStyle = "rgba(255,243,226,.75)"; ctx.font = "600 26px " + SANS;
      ctx.fillText("Private. No names, no messages.", 90, 1840);
      ctx.textAlign = "right"; ctx.fillText("relationshipaiadvice.com", W - 90, 1840);
      return new Promise(function (res) { c.toBlob(function (b) { res(b); }, "image/png"); });
    });
  }

  function download(blob) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "my-wrapped.png";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    say("Saved. Nothing personal is on it.");
  }
  function share(blob) {
    var file = new File([blob], "my-wrapped.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: "My Wrapped", text: "My month on RelationshipAI" }).catch(function () {});
    } else download(blob);
  }
})();
