// How Coach talks to you: two optional choices (tone, length). Used on the empty Coach screen and on Me.
(function () {
  var ROWS = [
    { key: "tone", label: "Tone", opts: [["gentle", "Gentle"], ["direct", "Direct"]] },
    { key: "length", label: "Answers", opts: [["short", "Short"], ["deep", "Deeper"]] },
  ];
  function cur() { try { return (getUser() || {}).coachStyle || {}; } catch (e) { return {}; } }
  async function save(patch) {
    var res = await authFetch("/api/me/coach-style", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    if (!res.ok) throw new Error("save failed");
    var data = await res.json();
    try { var u = getUser(); if (u) { u.coachStyle = data.coachStyle || undefined; setSession(getToken(), u); } } catch (e) { /* ignore */ }
    return data.coachStyle || {};
  }
  // Builds the two chip rows into host. onChange(style) runs after each saved tap.
  function mount(host, onChange) {
    var style = cur();
    host.innerHTML = ROWS.map(function (r) {
      return '<div class="cs-row" role="group" aria-label="' + r.label + '"><span class="cs-l">' + r.label + '</span><span class="cs-opts">' +
        r.opts.map(function (o) {
          return '<button type="button" class="cs-opt" data-k="' + r.key + '" data-v="' + o[0] + '" aria-pressed="' + (style[r.key] === o[0]) + '">' + o[1] + "</button>";
        }).join("") + "</span></div>";
    }).join("");
    // The cached user can be stale (other device), so ask the server once and fix the pressed states.
    authFetch("/api/me").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var u = d && (d.user || d); if (!u) return;
      var cs = u.coachStyle || {};
      host.querySelectorAll(".cs-opt").forEach(function (x) { x.setAttribute("aria-pressed", String(cs[x.dataset.k] === x.dataset.v)); });
      try { var cu = getUser(); if (cu) { cu.coachStyle = u.coachStyle || undefined; setSession(getToken(), cu); } } catch (e) { /* ignore */ }
    }).catch(function () { /* keep cached state */ });
    host.querySelectorAll(".cs-opt").forEach(function (b) {
      b.addEventListener("click", async function () {
        var k = b.dataset.k, v = b.dataset.v, on = b.getAttribute("aria-pressed") === "true";
        var patch = {}; patch[k] = on ? null : v;
        host.classList.add("is-busy");
        try {
          var s = await save(patch);
          host.querySelectorAll('.cs-opt[data-k="' + k + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(s[k] === x.dataset.v)); });
          if (onChange) onChange(s);
        } catch (e) { /* leave as it was */ }
        host.classList.remove("is-busy");
      });
    });
  }
  window.CoachStyle = { mount: mount, current: cur };
})();
