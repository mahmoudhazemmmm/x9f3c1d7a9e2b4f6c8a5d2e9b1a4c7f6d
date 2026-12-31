/* ============================================================
   NEW YEAR — the countdown to 00:00 in Cairo, and the message
   that arrives when the year turns.
   Owns one section (#newyear) and touches nothing else on the page.
   ============================================================ */
(function () {
  "use strict";

  /* ------------------------------------------------------------
     THE MESSAGE — this is the only text to edit.
     His approved final text (31 December 2026). Do not change it.
     One line here = one stanza. The LAST stanza is set in the big
     gold type, so keep its three lines inside that last entry.
     ------------------------------------------------------------ */
  var NY_MESSAGE = [
    "السنة دي أول سنة جديدة بتيجي وأنا مش لوحدي.",
    "عمري ما استنيت رأس السنة كده. زمان كانت ليلة عادية، تعدي وأنا شايفها على الشاشة وأنا نايم. السنة دي بقيت أعد الأيام من أول ديسمبر، ومش عشان السنة، عشان إنتي.",
    "كل سنة وإنتي معايا.",
    "مش هطلب حاجة جديدة. أنا عايز اللي عندي يفضل زي ما هو. عايز أصحى ألاقي نفس الاسم، وأرجع من يوم طويل ألاقي نفس الصوت بيرد. الحاجات الصغيرة دي هي اللي بقت السنة كلها.",
    "وأنا عارف إن الكلام مش هيكفي، لأن اللي أنا حاسه مش بيتكتب، بيتعاش. بس هكتبه برضو، عشان لما تيجي سنة صعبة وتفتحي الصفحة دي، تلاقي مكتوب بإيدي إنك غالية عندي وهتفضلي غالية.",
    "إنتي أول واحدة خلتني أحب فكرة إن فيه بكرة.",
    "وأول ما الساعة تعدي، أنا مش هكون بدعي، أنا هكون بحمد ربنا إن الأمنية اتحققت قبلي.",
    "كل سنة وإنتي البداية.\nكل سنة وإنتي البيت.\nكل سنة وإنتي أحلى حاجة حصلت في سنيني."
  ].join("\n\n");

  /* The date that sits under the message once it has arrived. */
  var NY_DATE = "١ يناير ٢٠٢٧";

  /* 1 January 2027, 00:00 in Cairo. Cairo keeps UTC+2 in January (no DST),
     so the instant is 2026-12-31T22:00Z. It is written as an absolute instant
     on purpose: the countdown is right for a visitor in any timezone,
     whatever their own clock says. */
  var NY_TARGET = Date.UTC(2026, 11, 31, 22, 0, 0);

  /* ---------- how the message arrives ---------- */
  var BASE_DELAY = 380;    // ms before the first word
  var STANZA_GAP = 1150;   // ms between the start of one stanza and the next
  var WORD_STEP = 42;      // ms between words inside a stanza
  var WORD_MS = 950;       // one word's own animation
  var SETTLE_FALLBACK = 12000; // if she is not looking at it, settle it instead

  var CSS = [
    "#newyear [hidden]{display:none !important;}",
    "#newyear{position:relative;overflow:hidden;padding-block:clamp(1.6rem,4.5vh,3rem) clamp(3.2rem,8vh,5.2rem);}",
    "#newyear::before{content:'';position:absolute;inset:0;pointer-events:none;",
    "background:radial-gradient(56% 50% at 50% 52%,rgba(230,199,155,.09),transparent 74%);",
    "opacity:.55;transition:opacity 2.6s ease;}",
    "#newyear.ny-revealed::before,#newyear.ny-instant::before{opacity:1;}",

    /* ---- countdown ---- */
    ".ny-count-wrap{transition:opacity .8s ease,transform .8s ease,filter .8s ease;}",
    ".ny-count-wrap.ny-out{opacity:0;transform:translateY(-.5rem);filter:blur(7px);}",
    ".ny-count{display:flex;justify-content:center;align-items:flex-start;margin:.7rem 0 0;}",
    ".ny-cell{position:relative;display:flex;flex-direction:column;align-items:center;gap:.6rem;",
    "padding-inline:clamp(.72rem,4.4vw,2rem);}",
    ".ny-cell::before{content:'';position:absolute;inset-inline-start:0;top:.28em;bottom:.24em;width:1px;",
    "background:linear-gradient(180deg,transparent,rgba(230,199,155,.26) 34%,rgba(230,199,155,.26) 66%,transparent);}",
    ".ny-cell:first-child::before,.ny-count.no-days .ny-cell:nth-child(2)::before{content:none;}",
    ".ny-num{display:block;font-family:var(--font-ui);font-weight:300;line-height:1;",
    "font-size:clamp(2.6rem,12.4vw,4.8rem);font-variant-numeric:tabular-nums;",
    "background:linear-gradient(180deg,#f8ead4 4%,var(--gold) 54%,var(--gold-deep));",
    "-webkit-background-clip:text;background-clip:text;color:transparent;",
    "filter:drop-shadow(0 0 30px rgba(230,199,155,.22));}",
    ".ny-lab{font-family:var(--font-ui);font-weight:400;font-size:clamp(.6rem,2.7vw,.74rem);",
    "line-height:1.4;color:rgba(247,239,231,.42);}",
    ".ny-secs .ny-num{animation:nyBeat 1s ease-in-out infinite;}",
    "@keyframes nyBeat{0%,100%{opacity:1}50%{opacity:.7}}",

    /* ---- the message ---- */
    ".ny-reveal{position:relative;margin:0 auto;max-width:34rem;}",
    ".ny-msg{margin:0;font-family:var(--font-serif);font-weight:400;",
    "font-size:clamp(1.04rem,4.1vw,1.28rem);line-height:2.1;color:rgba(247,239,231,.9);}",
    ".ny-stanza{display:block;margin:0;}",
    ".ny-stanza + .ny-stanza{margin-top:1.05em;}",
    ".ny-line{display:block;}",
    ".ny-stanza.ny-last{font-family:var(--font-display);font-weight:700;line-height:1.6;",
    "margin-top:1.25em;font-size:clamp(1.62rem,7.6vw,2.5rem);color:transparent;}",
    ".ny-stanza.ny-last .ny-w{background:linear-gradient(178deg,#fffdfa 8%,var(--gold) 58%,var(--gold-deep));",
    "-webkit-background-clip:text;background-clip:text;color:transparent;}",
    ".ny-w{display:inline-block;opacity:0;transform:translateY(.38em);filter:blur(5px);}",
    ".ny-revealed .ny-w{animation:nyWord " + WORD_MS + "ms var(--ease) both;",
    "animation-delay:calc(var(--i) * 1ms);}",
    "@keyframes nyWord{to{opacity:1;transform:none;filter:none;}}",

    /* ---- light that passes over it once ---- */
    ".ny-sweep{position:absolute;inset:-14% -6%;pointer-events:none;opacity:0;filter:blur(6px);",
    "mix-blend-mode:screen;transform:translateX(-160%);",
    "background:linear-gradient(102deg,transparent 40%,rgba(255,246,232,.5) 50%,transparent 60%);}",
    ".ny-revealed .ny-sweep{animation:nySweep 3.4s cubic-bezier(.32,.02,.24,1) .9s 1 both;}",
    "@keyframes nySweep{0%{opacity:0;transform:translateX(-160%)}14%{opacity:.8}72%{opacity:.55}100%{opacity:0;transform:translateX(160%)}}",

    /* ---- one quiet ring, opening once ---- */
    ".ny-halo{position:absolute;left:50%;top:50%;width:min(32rem,92vw);aspect-ratio:1;border-radius:50%;",
    "border:1px solid rgba(230,199,155,.3);pointer-events:none;opacity:0;",
    "transform:translate(-50%,-50%) scale(.34);}",
    ".ny-revealed .ny-halo{animation:nyHalo 3.2s ease-out .1s 1 both;}",
    "@keyframes nyHalo{0%{opacity:0;transform:translate(-50%,-50%) scale(.34)}20%{opacity:.5}100%{opacity:0;transform:translate(-50%,-50%) scale(1.45)}}",

    /* ---- gold dust, drifting up once ---- */
    ".ny-sparks{position:absolute;inset:-10% -4%;pointer-events:none;}",
    ".ny-spark{position:absolute;width:3px;height:3px;border-radius:50%;opacity:0;",
    "background:radial-gradient(circle,#fff6e6,rgba(230,199,155,.65) 58%,transparent 72%);}",
    ".ny-revealed .ny-spark{animation:nySpark var(--dur,6.5s) ease-in-out var(--delay,.6s) 1 both;}",
    "@keyframes nySpark{0%{opacity:0;transform:translateY(0) scale(.6)}26%{opacity:.85}72%{opacity:.4}100%{opacity:0;transform:translateY(-5.5rem) scale(1)}}",

    /* ---- the video that plays first, before the message ---- */
    ".ny-video{position:relative;margin:0 auto;width:min(100%,24rem);border-radius:20px;overflow:hidden;",
    "background:#07050a;opacity:0;transform:translateY(.6rem);",
    "transition:opacity 1s var(--ease),transform 1s var(--ease);}",
    ".ny-video.on{opacity:1;transform:none;}",
    ".ny-video.ny-out{opacity:0;transform:translateY(-.4rem);}",
    ".ny-video video{display:block;width:100%;height:auto;max-height:66svh;object-fit:contain;background:#07050a;}",
    ".ny-play{position:absolute;inset:0;display:grid;place-items:center;border:0;cursor:pointer;",
    "color:#fff6ea;background:radial-gradient(circle at 50% 50%,rgba(10,7,9,.32),rgba(10,7,9,.72));}",
    ".ny-play svg{width:2.8rem;height:2.8rem;filter:drop-shadow(0 0 20px rgba(230,199,155,.55));}",
    ".ny-play[hidden]{display:none;}",

    /* ---- the closing lines, with the rose beside them and the date under it ---- */
    ".ny-close{display:flex;align-items:flex-end;gap:clamp(.9rem,3.6vw,1.7rem);margin-top:1.3em;}",
    ".ny-close .ny-stanza.ny-last{margin-top:0;flex:1 1 auto;min-width:0;",
    "font-size:clamp(1.4rem,6.4vw,2.2rem);}",
    ".ny-side{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:.75rem;}",
    ".ny-rose{display:block;width:clamp(78px,17vw,124px);pointer-events:none;opacity:0;",
    "transition:opacity 1.9s ease;}",
    ".ny-rose img{width:100%;height:auto;display:block;",
    "filter:drop-shadow(0 0 26px rgba(230,199,155,.16));}",
    ".ny-revealed .ny-rose,.ny-instant .ny-rose{opacity:.92;}",

    /* ---- the date, under the message ---- */
    ".ny-date{margin:0;font-family:var(--font-ui);font-weight:400;",
    "font-size:clamp(.68rem,2.9vw,.78rem);color:rgba(247,239,231,.38);opacity:0;",
    "transition:opacity 2s ease;}",
    ".ny-revealed .ny-date{opacity:1;}",
    ".ny-instant .ny-date{opacity:1;transition:none;}",

    /* ---- opened after midnight: no countdown, no animation debt ---- */
    ".ny-instant .ny-w{animation:none !important;opacity:1;transform:none;filter:none;}",
    ".ny-instant .ny-sweep,.ny-instant .ny-halo,.ny-instant .ny-sparks{display:none;}",
    ".ny-instant .ny-count-wrap{display:none;}",

    /* ---- reduced motion ---- */
    "@media (prefers-reduced-motion:reduce){",
    ".ny-secs .ny-num{animation:none;}",
    ".ny-count-wrap{transition:none;}",
    ".ny-w{animation:none !important;opacity:1;transform:none;filter:none;}",
    ".ny-sweep,.ny-halo,.ny-sparks{display:none;}",
    ".ny-date{transition:none;opacity:1;}",
    ".ny-video,.ny-rose{transition:none;}",
    "#newyear::before{transition:none;}",
    "}"
  ].join("");

  var root = document.getElementById("newyear");
  var wrap = document.getElementById("nyCountWrap");
  var count = document.getElementById("nyCount");
  var reveal = document.getElementById("nyReveal");
  var msg = document.getElementById("nyMessage");
  var dateEl = document.getElementById("nyDate");
  var daysCell = document.getElementById("nyDaysCell");
  var elD = document.getElementById("nyDays");
  var elH = document.getElementById("nyHours");
  var elM = document.getElementById("nyMins");
  var elS = document.getElementById("nySecs");
  var sparks = document.getElementById("nySparks");
  var stage = document.getElementById("nyVideoStage");
  var video = document.getElementById("nyVideo");
  var playBtn = document.getElementById("nyPlay");
  if (!root || !count || !reveal || !msg) return;

  var style = document.createElement("style");
  style.id = "newyear-style";
  style.appendChild(document.createTextNode(CSS));
  document.head.appendChild(style);

  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- Arabic-Indic digits ---------- */
  var DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function arabic(value, width) {
    var s = String(value);
    while (s.length < width) s = "0" + s;
    return s.replace(/[0-9]/g, function (d) { return DIGITS.charAt(+d); });
  }

  /* ---------- build the message, word by word, stanza by stanza ---------- */
  var lastEnd = BASE_DELAY;
  (function build() {
    if (dateEl) dateEl.textContent = NY_DATE;
    var stanzas = NY_MESSAGE.split("\n\n").filter(function (s) { return s.trim().length; });

    stanzas.forEach(function (stanza, si) {
      var block = document.createElement("p");
      block.className = "ny-stanza" + (si === stanzas.length - 1 ? " ny-last" : "");
      var start = BASE_DELAY + si * STANZA_GAP;
      var n = 0;

      stanza.split("\n").forEach(function (line) {
        var p = document.createElement("span");
        p.className = "ny-line";
        var words = line.trim().split(/\s+/);
        words.forEach(function (word, wi) {
          var span = document.createElement("span");
          span.className = "ny-w";
          span.style.setProperty("--i", start + n * WORD_STEP);
          span.textContent = word;
          p.appendChild(span);
          if (wi < words.length - 1) p.appendChild(document.createTextNode(" "));
          n++;
        });
        block.appendChild(p);
      });

      lastEnd = Math.max(lastEnd, start + (n - 1) * WORD_STEP + WORD_MS);
      msg.appendChild(block);
    });

    /* The closing stanza sits beside the rose, so the rose belongs to the
       message instead of floating on its own under it. */
    var side = document.getElementById("nySide");
    var lastStanza = msg.lastElementChild;
    if (side && lastStanza) {
      var row = document.createElement("div");
      row.className = "ny-close";
      msg.removeChild(lastStanza);
      if (side.parentNode) side.parentNode.removeChild(side);
      row.appendChild(lastStanza);
      row.appendChild(side);
      msg.appendChild(row);
    }
    if (dateEl) dateEl.style.transitionDelay = Math.max(0, lastEnd + 250) + "ms";
  })();

  /* ---------- gold dust ---------- */
  if (sparks) {
    for (var i = 0; i < 14; i++) {
      var sp = document.createElement("i");
      sp.className = "ny-spark";
      sp.setAttribute("aria-hidden", "true");
      sp.style.left = (((i * 37 + 11) % 92) + 4) + "%";
      sp.style.top = (((i * 53 + 29) % 82) + 8) + "%";
      sp.style.setProperty("--delay", (0.55 + (i % 5) * 0.55).toFixed(2) + "s");
      sp.style.setProperty("--dur", (5.4 + (i % 4) * 1.3).toFixed(2) + "s");
      sparks.appendChild(sp);
    }
  }

  /* ---------- state ---------- */
  var done = false;
  var revealed = false;
  var interval = null;
  var timeout = null;

  function paint(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(total / 86400);
    var h = Math.floor((total % 86400) / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (elD) elD.textContent = arabic(d, 1);
    if (elH) elH.textContent = arabic(h, 2);
    if (elM) elM.textContent = arabic(m, 2);
    if (elS) elS.textContent = arabic(s, 2);
    if (daysCell) daysCell.hidden = d <= 0;
    if (count) count.classList.toggle("no-days", d <= 0);
  }

  function stopTimers() {
    if (interval) { clearInterval(interval); interval = null; }
    if (timeout) { clearTimeout(timeout); timeout = null; }
  }

  function inView() {
    var r = root.getBoundingClientRect();
    return r.top < window.innerHeight * 0.9 && r.bottom > window.innerHeight * 0.1;
  }

  function settle() {
    root.classList.add("ny-instant");
    if (dateEl) dateEl.style.transitionDelay = "0ms";
  }

  /* The message has landed. "instant" is the case where the page is opened
     after midnight: it is simply there, with no countdown and nothing moving. */
  function revealNow(instant) {
    if (revealed) return;
    revealed = true;

    reveal.hidden = false;
    if (instant || reduce) { settle(); return; }
    if (inView()) { root.classList.add("ny-revealed"); return; }

    /* She is not looking at the section: play it when she gets there, and
       settle it if she never does, so it can never be left invisible. */
    var fallback = window.setTimeout(settle, SETTLE_FALLBACK);
    if (!("IntersectionObserver" in window)) { settle(); return; }
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          clearTimeout(fallback);
          io.disconnect();
          root.classList.add("ny-revealed");
          return;
        }
      }
    }, { threshold: 0.12 });
    io.observe(reveal);
  }

  /* The clock has passed: the countdown gives way to the video, and the
     message waits for the video to end. */
  function show(instant) {
    if (done) return;
    done = true;
    stopTimers();

    if (wrap) wrap.classList.add("ny-out");
    window.setTimeout(function () { if (wrap) wrap.hidden = true; }, reduce ? 0 : 820);

    if (instant || !stage || !video) { revealNow(instant || reduce); return; }
    playVideo();
  }

  var videoStarted = false;
  var videoGuard = null;

  function playVideo() {
    videoStarted = true;
    stage.hidden = false;
    window.requestAnimationFrame(function () { stage.classList.add("on"); });

    try { video.currentTime = 0; } catch (e) {}
    video.muted = false;                 // sound if the browser allows it
    var p = video.play();
    if (p && p.catch) {
      p.catch(function () {
        video.muted = true;              // otherwise play it silently
        var p2 = video.play();
        if (p2 && p2.catch) p2.catch(function () { if (playBtn) playBtn.hidden = false; });
      });
    }

    /* A guard, not the trigger: if the file stalls and never reports its end,
       she must still get the message. It sits well past the video's length. */
    var secs = isFinite(video.duration) && video.duration > 1 ? video.duration : 60;
    videoGuard = window.setTimeout(finishVideo, secs * 1500 + 12000);
  }

  function finishVideo() {
    if (!videoStarted || revealed) return;
    if (videoGuard) { clearTimeout(videoGuard); videoGuard = null; }
    if (stage) {
      stage.classList.remove("on");
      stage.classList.add("ny-out");
      window.setTimeout(function () { stage.hidden = true; }, reduce ? 0 : 900);
    }
    revealNow(false);
  }

  if (video) {
    video.addEventListener("ended", finishVideo);
    video.addEventListener("error", function () { if (videoStarted) finishVideo(); });
    video.addEventListener("playing", function () { if (playBtn) playBtn.hidden = true; });
  }
  if (playBtn && video) {
    playBtn.addEventListener("click", function () {
      playBtn.hidden = true;
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    });
  }

  function tick() {
    if (done) return;
    var remaining = NY_TARGET - Date.now();
    if (remaining <= 0) { show(false); return; }
    paint(remaining);
    if (video && remaining < 120000 && video.getAttribute("preload") !== "auto") {
      video.setAttribute("preload", "auto");
      try { video.load(); } catch (e) {}
    }
  }

  /* ---------- start ---------- */
  root.hidden = false;

  var left = NY_TARGET - Date.now();
  if (left <= 0) {
    paint(0);
    show(true);
  } else {
    paint(left);
    reveal.hidden = true;
    count.hidden = false;
    interval = window.setInterval(tick, 1000);
    timeout = window.setTimeout(tick, left + 40);
  }

  document.addEventListener("visibilitychange", function () { if (!done) tick(); });
  window.addEventListener("pageshow", function () { if (!done) tick(); });
})();
