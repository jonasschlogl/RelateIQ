/* Plays the flagship screen recordings only while they are on screen. */
(function () {
  var vids = [].slice.call(document.querySelectorAll("video.fv"));
  if (!vids.length || !("IntersectionObserver" in window)) return;
  try { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) {
        if (!v.getAttribute("src") && v.dataset.src) { v.src = v.dataset.src; v.load(); }
        else if (v.dataset.seen) { try { v.currentTime = 0; } catch (x) {} }
        v.dataset.seen = "1";
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      } else { v.pause(); }
    });
  }, { threshold: 0.45 });
  vids.forEach(function (v) { io.observe(v); });
})();
