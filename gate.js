/* Opening gate: the song starts on her first tap and the page opens with it.
   The tap is the audio unlock, so the play call happens inside that same click.
   If nothing starts, the gate still opens — she is never stuck behind it. */
(function () {
  "use strict";

  var STYLE = "" +
    ".gate{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;" +
    "align-items:center;justify-content:center;gap:1.6rem;text-align:center;" +
    "padding:2rem;background:radial-gradient(120% 90% at 50% 0%,#1a1016 0%,#0a0709 62%);" +
    "transition:opacity .9s cubic-bezier(.16,1,.3,1),visibility .9s;}" +
    ".gate.gone{opacity:0;visibility:hidden;pointer-events:none;}" +
    ".gate-name{font-family:'Aref Ruqaa',serif;font-weight:700;font-size:clamp(3rem,16vw,5.5rem);" +
    "line-height:1.2;margin:0;background:linear-gradient(175deg,#fffdfa,var(--rose) 62%,var(--gold-deep));" +
    "-webkit-background-clip:text;background-clip:text;color:transparent;}" +
    ".gate-line{font-family:'Amiri',serif;font-size:clamp(1rem,4.2vw,1.2rem);color:rgba(247,239,231,.78);" +
    "margin:0;line-height:2;max-width:22ch;}" +
    ".gate-btn{position:relative;width:5.2rem;height:5.2rem;border-radius:50%;cursor:pointer;" +
    "border:1px solid rgba(230,199,155,.4);color:#fffaf4;display:grid;place-items:center;" +
    "background:radial-gradient(circle at 35% 28%,rgba(255,255,255,.16),transparent 58%)," +
    "linear-gradient(160deg,rgba(181,86,106,.62),rgba(230,199,155,.24));" +
    "box-shadow:0 22px 60px -28px rgba(229,154,166,.9);transition:transform .4s ease;}" +
    ".gate-btn:active{transform:scale(.96);}" +
    ".gate-btn svg{width:1.6rem;height:1.6rem;margin-inline-start:-.12rem;}" +
    ".gate-ring{position:absolute;inset:-1px;border-radius:50%;border:1px solid rgba(229,154,166,.45);" +
    "animation:gateRing 3.6s ease-out infinite;pointer-events:none;}" +
    "@keyframes gateRing{0%{transform:scale(1);opacity:.6}100%{transform:scale(1.7);opacity:0}}" +
    ".gate-skip{margin:0;font-family:'Tajawal',sans-serif;font-size:.76rem;color:rgba(247,239,231,.45);" +
    "background:none;border:0;cursor:pointer;padding:.4rem .8rem;}" +
    ".mini{position:fixed;inset-inline-start:1rem;bottom:1rem;z-index:120;width:2.9rem;height:2.9rem;" +
    "border-radius:50%;display:grid;place-items:center;cursor:pointer;opacity:0;visibility:hidden;" +
    "transition:opacity .5s ease,visibility .5s;" +
    "border:1px solid rgba(230,199,155,.3);background:rgba(18,12,16,.72);backdrop-filter:blur(8px);" +
    "color:#f7efe7;}" +
    ".mini.show{opacity:1;visibility:visible;}" +
    ".mini svg{width:1rem;height:1rem;}" +
    "body.gated{overflow:hidden;}" +
    "@media (prefers-reduced-motion:reduce){.gate,.mini{transition:none}.gate-ring{display:none}}";

  function icon(play) {
    return play
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/></svg>';
  }

  function build() {
    var style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);

    var gate = document.createElement("div");
    gate.className = "gate";
    gate.id = "gate";
    gate.innerHTML =
      '<p class="gate-name">روني</p>' +
      '<p class="gate-line">شغّلي أغنيتنا عشان نبدأ رحلتنا</p>' +
      '<button class="gate-btn" id="gateBtn" type="button" aria-label="شغّلي أغنيتنا">' +
      '<span class="gate-ring" aria-hidden="true"></span>' + icon(true) + '</button>' +
      '<button class="gate-skip" id="gateSkip" type="button">دخول من غير أغنية</button>';
    document.body.insertBefore(gate, document.body.firstChild);
    document.body.classList.add("gated");

    var mini = document.createElement("button");
    mini.className = "mini";
    mini.id = "miniControl";
    mini.type = "button";
    mini.setAttribute("aria-label", "تشغيل أو إيقاف الأغنية");
    mini.innerHTML = icon(false);
    document.body.appendChild(mini);

    var player = document.getElementById("player");
    var playBtn = document.getElementById("playBtn");

    function state() {
      return player ? player.getAttribute("data-state") : "";
    }

    function openGate() {
      gate.classList.add("gone");
      document.body.classList.remove("gated");
      mini.classList.add("show");
      setTimeout(function () { gate.style.display = "none"; }, 950);
    }

    function reflect() {
      var playing = state() === "playing";
      mini.innerHTML = icon(!playing);
    }

    var opened = false;
    function openOnce() { if (!opened) { opened = true; openGate(); } }

    function tapStart() {
      if (playBtn) playBtn.click();   // inside the gesture: this is the unlock
      var waited = 0;
      var timer = setInterval(function () {
        waited += 120;
        if (state() === "playing") { clearInterval(timer); reflect(); openOnce(); }
        else if (waited > 3000) { clearInterval(timer); openOnce(); }
      }, 120);
    }

    /* The song opens at 0:20 on a fresh start. This file loads last, so it
       nudges whichever source app.js is using: the audio element directly, or
       the parked YouTube player through its own postMessage command API. The
       window is short, so a later pause/resume never jumps back to 0:20. */
    var START_AT = 20;
    var seekWindowUntil = 0;

    function nudgeStart() {
      if (Date.now() > seekWindowUntil) return;
      var audio = document.getElementById("ourSong");
      if (audio && !audio.paused && audio.currentTime < START_AT - 2) {
        try { audio.currentTime = START_AT; } catch (e) {}
        return;
      }
      var frame = document.querySelector('iframe[src*="youtube"]');
      if (frame && frame.contentWindow) {
        try {
          frame.contentWindow.postMessage(JSON.stringify({
            event: "command", func: "seekTo", args: [START_AT, true]
          }), "*");
        } catch (e) {}
      }
    }

    function openSeekWindow() {
      seekWindowUntil = Date.now() + 7000;
      [300, 800, 1500, 2400, 3600].forEach(function (ms) { setTimeout(nudgeStart, ms); });
      var tick = setInterval(function () {
        if (Date.now() > seekWindowUntil) { clearInterval(tick); return; }
        nudgeStart();
      }, 700);
    }

    document.getElementById("gateBtn").addEventListener("click", function () {
      openSeekWindow();
      tapStart();
    });
    document.getElementById("gateSkip").addEventListener("click", openOnce);

    mini.addEventListener("click", function () {
      if (playBtn) playBtn.click();
      if (state() !== "playing") openSeekWindow();
      setTimeout(reflect, 400);
    });

    setInterval(reflect, 1200);
    reflect();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
