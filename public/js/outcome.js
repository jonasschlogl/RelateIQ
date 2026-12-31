// "How did the talk go?": two days after a rehearsal (or any time from Me) the person says whether the real talk happened and how it went.
// Coach gets the answer as background, Me shows it as progress. Used on the Coach page, in the Practice setup and on Me.
(function () {
  var T = function (s) { return window.appT ? window.appT(s) : s; };
  var X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var CHOICES = [["went_well", "It went well"], ["mixed", "So-so"], ["didnt_go_well", "Not well"], ["not_yet", "I haven't had it yet"]];
  var SAID = {
    went_well: ["I had the real talk. It went well.", "I had the real talk with {0}. It went well."],
    mixed: ["I had the real talk. It went so-so.", "I had the real talk with {0}. It went so-so."],
    didnt_go_well: ["I had the real talk. It did not go well.", "I had the real talk with {0}. It did not go well."],
  };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function post(id, body) { return authFetch("/api/rehearsals/" + encodeURIComponent(id) + "/outcome", { method: "POST", body: JSON.stringify(body) }).then(function (r) { return safeJson(r).then(function (d) { if (!r.ok) throw new Error(d.error || ""); return d; }); }); }

  // Opens a Coach chat that starts with these words. They travel in this tab only, never in the address.
  function toCoach(text, convId) {
    try { sessionStorage.setItem("rai_to_coach", JSON.stringify({ text: String(text).slice(0, 4000), conv: convId || null })); } catch (e) {}
    window.top.location.href = "chat.html?from=talk";
  }

  // item: { id, withName, topic, conversationId }. onDone(outcome) runs once the answer is saved.
  function card(item, opts) {
    opts = opts || {};
    var box = el("section", "out-card");
    var title = function () { return item.withName ? "How did the talk with " + item.withName + " go?" : "How did the talk go?"; };
    var head = function (t) {
      var h = el("div", "out-h"); h.appendChild(el("b", "", t));
      var x = btn("out-x", "", function () { if (!opts.keep) post(item.id, { outcome: "skip" }).catch(function () {}); box.remove(); if (opts.onClose) opts.onClose(); });
      x.innerHTML = X; x.setAttribute("aria-label", "Close"); h.appendChild(x); return h;
    };
    function ask() {
      box.replaceChildren(head(title()));
      if (item.topic) { var p = el("p", "out-t", item.topic); p.setAttribute("data-no-i18n", ""); box.appendChild(p); }
      var row = el("div", "out-row");
      CHOICES.forEach(function (c) { row.appendChild(btn("out-b", c[1], function () { pick(c[0]); })); });
      box.appendChild(row);
    }
    function pick(outcome) {
      if (outcome === "not_yet") { save(outcome, ""); return; }
      box.replaceChildren(head(title()));
      var ta = el("textarea", "out-n"); ta.rows = 2; ta.maxLength = 600; ta.placeholder = "What happened? One sentence is enough. Optional."; box.appendChild(ta);
      var row = el("div", "out-row");
      row.appendChild(btn("out-b on", "Save", function () { save(outcome, ta.value.trim()); }));
      row.appendChild(btn("out-b", "Back", ask));
      box.appendChild(row); ta.focus();
    }
    function save(outcome, note) {
      post(item.id, { outcome: outcome, note: note }).then(function () { done(outcome, note); }).catch(function () {
        var e = box.querySelector(".out-err") || box.appendChild(el("p", "out-err")); e.textContent = "Couldn't save that. Please try again.";
      });
    }
    function done(outcome, note) {
      opts.keep = true;
      var good = outcome === "went_well", later = outcome === "not_yet";
      box.replaceChildren(head(later ? "No rush. I will ask you again in two days." : good ? "Well done. That took courage." : "Thank you for telling me. One talk rarely solves it."));
      if (!later) box.appendChild(el("p", "out-t", "Coach will keep this in mind."));
      var row = el("div", "out-row");
      if (!later) row.appendChild(btn("out-b on", "Talk about it with Coach", function () {
        var s = SAID[outcome];
        var say = item.withName ? T(s[1].replace("{0}", item.withName)) : T(s[0]);
        toCoach(say + (item.topic ? " (" + item.topic + ")" : "") + (note ? " " + note : ""));
      }));
      if (!good && item.conversationId) row.appendChild(btn("out-b", "Practice it again", function () { window.top.location.href = "practice.html?again=" + encodeURIComponent(item.conversationId); }));
      box.appendChild(row);
      if (opts.onDone) opts.onDone(outcome);
    }
    ask();
    return box;
  }

  // The first talk that is waiting for an answer, as a card, or null.
  function due(opts) {
    return authFetch("/api/rehearsals/due").then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (d) { return d.items && d.items[0] ? card(d.items[0], opts) : null; }).catch(function () { return null; });
  }
  window.TalkOutcome = { card: card, due: due, toCoach: toCoach };
})();
