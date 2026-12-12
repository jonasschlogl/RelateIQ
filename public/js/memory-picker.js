// "Which memory should the AI use?": everything, nothing, or only the chats you pick.
// MemoryPicker.build({ value, chats, kind, onChange }) -> element. value: {mode, chatIds} or null (= all).
(function () {
  var seq = 0;
  var TEXT = {
    coach: {
      all: ["Use all my memory", "Coach uses what it has learned from your past chats."],
      none: ["Don't use memory", "Start from a blank page. Coach only knows what you write now."],
      selected: ["Choose chats", "Coach only uses the past chats you pick."],
    },
    practice: {
      all: ["Use all my memory", "The AI learns how they talk from everything you told Coach."],
      none: ["Don't use memory", "Only what is in the profile and what you upload."],
      selected: ["Choose chats", "The AI learns from the chats you pick."],
    },
  };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function normalize(v) {
    if (v && v.mode === "none") return { mode: "none", chatIds: [] };
    if (v && v.mode === "selected") return { mode: "selected", chatIds: (v.chatIds || []).slice() };
    return { mode: "all", chatIds: [] };
  }
  function label(v) {
    v = normalize(v);
    if (v.mode === "none") return "No memory";
    if (v.mode === "selected") return v.chatIds.length === 1 ? "1 chat" : v.chatIds.length + " chats";
    return "All memory";
  }
  function build(opts) {
    var kind = TEXT[opts.kind] ? opts.kind : "coach";
    var t = TEXT[kind];
    var val = normalize(opts.value);
    var chats = (opts.chats || []).slice();
    var name = "mp" + ++seq;
    var root = document.createElement("div");
    root.className = "mp";
    var html = ["all", "none", "selected"].map(function (m) {
      return '<label class="mp-opt"><input type="radio" name="' + name + '" value="' + m + '"' + (val.mode === m ? " checked" : "") + '><span class="mp-txt"><b>' + t[m][0] + "</b><small>" + t[m][1] + "</small></span></label>";
    }).join("");
    var list = chats.length
      ? chats.map(function (c) {
          var d = String(c.updatedAt || c.createdAt || "").slice(0, 10);
          return '<label class="mp-chat"><input type="checkbox" value="' + esc(c.id) + '"' + (val.chatIds.indexOf(c.id) > -1 ? " checked" : "") + '><span class="mp-ct">' + esc(c.title || "Untitled chat") + '</span><span class="mp-cd">' + esc(d) + "</span></label>";
        }).join("")
      : '<p class="mp-empty">No past chats yet.</p>';
    root.innerHTML = html + '<div class="mp-chats"' + (val.mode === "selected" ? "" : " hidden") + ">" + list + "</div>";
    var box = root.querySelector(".mp-chats");
    function emit() {
      var mode = root.querySelector('input[type="radio"]:checked').value;
      var ids = [].slice.call(root.querySelectorAll('.mp-chat input:checked')).map(function (i) { return i.value; });
      box.hidden = mode !== "selected";
      val = { mode: mode, chatIds: mode === "selected" ? ids : [] };
      if (opts.onChange) opts.onChange(val);
    }
    root.addEventListener("change", emit);
    return root;
  }
  window.MemoryPicker = { build: build, label: label, normalize: normalize };
})();
