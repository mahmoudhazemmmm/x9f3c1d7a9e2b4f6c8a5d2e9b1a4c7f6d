/* ============================================================
   VIDEOS — the two clips in their own section.
   Tap to play, nothing autoplays here. tik.mp4 is not part of
   this section: it only plays in the New Year sequence.
   ============================================================ */
(function () {
  "use strict";

  var root = document.getElementById("videos");
  if (!root) return;

  var CSS = [
    ".videos{position:relative;overflow:hidden;}",
    ".videos::before{content:'';position:absolute;inset:0;pointer-events:none;",
    "background:radial-gradient(52% 46% at 50% 8%,rgba(181,86,106,.13),transparent 72%);}",
    ".video-grid{display:grid;grid-template-columns:1fr;gap:1.5rem;margin-top:2.6rem;",
    "justify-items:center;align-items:start;}",
    "@media (min-width:760px){.video-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:1.7rem;}}",
    ".video-card{position:relative;margin:0;width:100%;max-width:18rem;border-radius:22px;",
    "overflow:hidden;border:1px solid var(--line);",
    "background:linear-gradient(165deg,rgba(255,255,255,.05),rgba(255,255,255,.014));",
    "box-shadow:0 30px 80px -50px rgba(229,154,166,.55);}",
    ".video-card video{display:block;width:100%;height:auto;background:#07050a;}",
    ".video-play{position:absolute;inset:0;display:grid;place-items:center;border:0;cursor:pointer;",
    "color:#fffaf4;background:radial-gradient(circle at 50% 45%,rgba(10,7,9,.18),rgba(10,7,9,.7));",
    "transition:opacity .5s ease;}",
    ".video-play[hidden]{display:none;}",
    ".video-play svg{width:1.45rem;height:1.45rem;margin-inline-start:-.1rem;position:relative;z-index:2;}",
    ".video-play-ring{position:absolute;width:4.4rem;height:4.4rem;border-radius:50%;",
    "border:1px solid rgba(230,199,155,.45);",
    "background:radial-gradient(circle at 35% 28%,rgba(255,255,255,.14),transparent 58%),",
    "linear-gradient(160deg,rgba(181,86,106,.55),rgba(230,199,155,.22));",
    "box-shadow:0 20px 50px -26px rgba(229,154,166,.9);}",
    ".video-note{margin:2.2rem 0 0;font-family:var(--font-ui);font-size:.74rem;",
    "color:var(--cream-faint);text-align:center;}",
    "@media (prefers-reduced-motion:reduce){.video-play{transition:none;}}"
  ].join("");

  var style = document.createElement("style");
  style.id = "videos-style";
  style.appendChild(document.createTextNode(CSS));
  document.head.appendChild(style);

  var vids = [].slice.call(root.querySelectorAll("video"));
  if (!vids.length) return;

  vids.forEach(function (video) {
    var card = video.closest ? video.closest(".video-card") : null;
    var btn = card ? card.querySelector(".video-play") : null;

    function reset() {
      video.controls = false;
      if (btn) btn.hidden = false;
    }

    if (btn) {
      btn.addEventListener("click", function () {
        vids.forEach(function (other) {
          if (other !== video && !other.paused) other.pause();
        });
        btn.hidden = true;
        video.controls = true;
        var p = video.play();
        if (p && p.catch) p.catch(function () { btn.hidden = false; video.controls = false; });
      });
    }

    video.addEventListener("ended", reset);
    video.addEventListener("error", reset);
  });
})();
