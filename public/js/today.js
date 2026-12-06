// Home: the "Today" card. One next step, plus up to three more.
(function () {
  var card = document.getElementById("today-card");
  if (!card) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function render(data) {
    if (!data || !data.main) return;
    var m = data.main;
    var also = (data.also || []).map(function (a) {
      return '<li><a href="' + esc(a.href) + '"><strong>' + esc(a.title) + "</strong><span>" + esc(a.cta) + " →</span></a></li>";
    }).join("");
    card.innerHTML =
      '<p class="today-tag">Today</p>' +
      '<div class="today-main"><h2>' + esc(m.title) + "</h2><p>" + esc(m.body) + '</p><a class="today-cta" href="' + esc(m.href) + '">' + esc(m.cta) + "</a></div>" +
      (also ? '<ul class="today-also" aria-label="Also on your list">' + also + "</ul>" : "");
    card.hidden = false;
  }

  document.addEventListener("DOMContentLoaded", function () {
    authFetch("/api/today")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(render)
      .catch(function () { /* the card just stays hidden */ });
  });
})();
