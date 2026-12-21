/* ============================================================
   روني — behaviour
   ============================================================ */

(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- start dates ---------- */
  // Calendar days between two local dates. Elapsed-milliseconds maths drifts by
  // an hour across a DST change and can land a whole day off, so count dates.
  var MEET_DATE = new Date(2025, 8, 1);
  var CONFESS_DATE = new Date(2025, 8, 4);

  function calendarDaysSince(from) {
    var now = new Date();
    var a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    var b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((b - a) / 86400000);
  }

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  /* ============================================================
     1. Scroll progress
     ============================================================ */
  var bar = $("progressBar");
  function onProgress() {
    var doc = document.documentElement;
    var max = doc.scrollHeight - window.innerHeight;
    var p = max > 0 ? (window.scrollY / max) * 100 : 0;
    if (bar) bar.style.width = p.toFixed(2) + "%";
  }

  /* ============================================================
     2. Reveals
     ============================================================ */
  var revealEls = [].slice.call(document.querySelectorAll(".reveal"));
  revealEls.forEach(function (el) {
    var d = el.getAttribute("data-delay");
    if (d) el.style.setProperty("--d", d + "ms");
  });

  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  // Chrome does not report an element that is fully hidden by clip-path as
  // intersecting, so the wipe headlines never trigger the observer above.
  // This viewport check catches them (and anything else the observer misses).
  function revealInView() {
    for (var i = 0; i < revealEls.length; i++) {
      var el = revealEls[i];
      if (el.classList.contains("in")) continue;
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.92 && r.bottom > 0) el.classList.add("in");
    }
  }

  /* ============================================================
     3. Typewriter opening line
     ============================================================ */
  var typeLine = $("typeLine");
  var FULL = "كل حاجة حلوة في يومي بتبدأ من اسمك.";

  function runTypewriter() {
    if (!typeLine) return;
    if (reduce) {
      typeLine.textContent = FULL;
      typeLine.classList.add("done");
      return;
    }
    var textNode = document.createTextNode("");
    var caret = document.createElement("span");
    caret.className = "caret";
    typeLine.appendChild(textNode);
    typeLine.appendChild(caret);

    var i = 0;
    function step() {
      textNode.nodeValue = FULL.slice(0, i);
      i++;
      if (i <= FULL.length) {
        var ch = FULL.charAt(i - 2);
        var delay = ch === " " || ch === "،" ? 150 : 62;
        setTimeout(step, delay);
      } else {
        typeLine.classList.add("done");
      }
    }
    step();
  }
  setTimeout(runTypewriter, 1900);

  /* ============================================================
     4. Live counters
     ============================================================ */
  var mDays = $("mDays"), mHours = $("mHours"), mMins = $("mMins"), mSecs = $("mSecs");
  var cDays = $("cDays");

  function setNum(el, value) {
    if (el && el.textContent !== String(value)) el.textContent = String(value);
  }

  function tick() {
    var now = new Date();
    var days = calendarDaysSince(MEET_DATE);

    setNum(mDays, days);
    setNum(mHours, pad2(now.getHours()));
    setNum(mMins, pad2(now.getMinutes()));
    setNum(mSecs, pad2(now.getSeconds()));

    setNum(cDays, calendarDaysSince(CONFESS_DATE));
  }
  tick();
  setInterval(tick, 1000);

  /* ============================================================
     5. Parallax
     ============================================================ */
  var parallaxEls = [].slice.call(document.querySelectorAll("[data-parallax]"));
  var heroGlows = [].slice.call(document.querySelectorAll(".hero-glow"));
  var ticking = false;

  function onScroll() {
    onProgress();
    if (reduce || ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      var y = window.scrollY;
      if (y < window.innerHeight * 1.6) {
        parallaxEls.forEach(function (el) {
          var f = parseFloat(el.getAttribute("data-parallax")) || 0;
          el.style.transform = "translate3d(0," + (y * f).toFixed(1) + "px,0)";
        });
      }
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ============================================================
     6. Cursor glow (desktop only)
     ============================================================ */
  var glow = $("cursorGlow");
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (glow && fine && !reduce) {
    document.body.classList.add("has-pointer");
    var gx = 0, gy = 0, cx = 0, cy = 0, raf = null;

    window.addEventListener("pointermove", function (e) {
      gx = e.clientX;
      gy = e.clientY;
      if (!raf) raf = window.requestAnimationFrame(follow);
    }, { passive: true });

    function follow() {
      cx += (gx - cx) * 0.13;
      cy += (gy - cy) * 0.13;
      glow.style.transform = "translate3d(" + cx + "px," + cy + "px,0)";
      raf = Math.abs(gx - cx) > 0.4 || Math.abs(gy - cy) > 0.4
        ? window.requestAnimationFrame(follow)
        : null;
    }
  }

  /* ============================================================
     7. Petals / drifting particles + burst on the name
     ============================================================ */
  (function petals() {
    var canvas = $("petals");
    if (!canvas || reduce) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var dpr = 1, W = 0, H = 0;
    /* the petals are a full-width canvas: only fall while the hero is on
       screen, and never faster than 30fps */
    var onScreen = true, lastDraw = 0;
    /* The petals belong to the bouquet, so they drift in its own column
       instead of across the whole hero. The band is measured from the
       bouquet element and falls back to the middle of the hero. */
    var bandL = 0, bandR = 0;
    function measureBand() {
      var rect = canvas.getBoundingClientRect();
      var host = document.getElementById("bouquet");
      var cx = rect.width / 2, half = rect.width * 0.17;
      if (host) {
        var hr = host.getBoundingClientRect();
        if (hr.width) { cx = (hr.left + hr.width / 2) - rect.left; half = (hr.width / 2) * 0.95; }
      }
      bandL = Math.max(0, cx - half);
      bandR = Math.min(W, cx + half);
      if (bandR - bandL < 70) { bandL = W / 2 - 45; bandR = W / 2 + 45; }
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var rect = canvas.getBoundingClientRect();
      W = rect.width || window.innerWidth;
      H = rect.height || window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      measureBand();
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("load", measureBand);

    var ROSE = "229, 154, 166";
    var GOLD = "230, 199, 155";

    function makePetal(spawnAnywhere) {
      return {
        x: bandL + Math.random() * (bandR - bandL),
        y: spawnAnywhere ? Math.random() * H : -30,
        r: 2.2 + Math.random() * 5.4,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.014,
        vy: 0.14 + Math.random() * 0.55,
        vx: (Math.random() - 0.5) * 0.2,
        alpha: 0.10 + Math.random() * 0.30,
        col: Math.random() < 0.62 ? ROSE : GOLD,
        wob: Math.random() * Math.PI * 2,
        wobSpeed: 0.004 + Math.random() * 0.01
      };
    }

    var count = W < 620 ? 16 : 30;
    var list = [];
    for (var i = 0; i < count; i++) list.push(makePetal(true));

    var burst = [];
    function spawnBurst(x, y) {
      for (var b = 0; b < 22; b++) {
        var ang = Math.random() * Math.PI * 2;
        var sp = 1.6 + Math.random() * 3.4;
        burst.push({
          x: x, y: y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 1.1,
          r: 2 + Math.random() * 4.2,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.24,
          life: 1,
          col: Math.random() < 0.7 ? ROSE : GOLD
        });
      }
    }

    var title = $("heroTitle");
    if (title) {
      title.addEventListener("click", function (e) {
        var rect = canvas.getBoundingClientRect();
        var x = (e.clientX || rect.width / 2) - rect.left;
        var y = (e.clientY || rect.height / 2) - rect.top;
        spawnBurst(x, y);
      });
    }

    var running = true;
    document.addEventListener("visibilitychange", function () {
      running = !document.hidden;
      lastDraw = 0;
      if (running && onScreen) requestAnimationFrame(frame);
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        onScreen = es[0].isIntersecting;
        lastDraw = 0;
        if (onScreen && running) requestAnimationFrame(frame);
      }, { threshold: 0.01 }).observe(canvas);
    }

    function frame(now) {
      if (!running || !onScreen) return;
      requestAnimationFrame(frame);
      if (!lastDraw) lastDraw = now;
      if (now - lastDraw < 1000 / 30) return;
      lastDraw = now;
      ctx.clearRect(0, 0, W, H);

      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        p.wob += p.wobSpeed;
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.wob) * 0.35;
        p.rot += p.vr;

        if (p.y > H + 40 || p.x < bandL - 30 || p.x > bandR + 30) {
          list[i] = makePetal(false);
          continue;
        }
        var edge = Math.min(p.x - bandL, bandR - p.x) / 34;
        if (edge <= 0) continue;
        if (edge > 1) edge = 1;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.col + "," + (p.alpha * edge) + ")";
        ctx.fill();
        ctx.restore();
      }

      for (var j = burst.length - 1; j >= 0; j--) {
        var b = burst[j];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.055;
        b.vx *= 0.992;
        b.rot += b.vr;
        b.life -= 0.014;

        if (b.life <= 0 || b.y > H + 60) {
          burst.splice(j, 1);
          continue;
        }
        var bedge = Math.min(b.x - bandL, bandR - b.x) / 40;
        if (bedge <= 0) { burst.splice(j, 1); continue; }
        if (bedge > 1) bedge = 1;

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, b.r, b.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + b.col + "," + (0.75 * b.life * bedge) + ")";
        ctx.fill();
        ctx.restore();
      }
    }
    requestAnimationFrame(frame);
  })();

  /* ============================================================
     8. Photo vault
     ============================================================ */
  var gallery = $("gallery");
  var vaultEmpty = $("vaultEmpty");
  var lightbox = $("lightbox");
  var lightboxImg = $("lightboxImg");
  var lightboxCap = $("lightboxCap");
  var lightboxClose = $("lightboxClose");

  function openLightbox(src, caption) {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = src;
    lightboxImg.alt = caption || "";
    if (lightboxCap) lightboxCap.textContent = caption || "";
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.hidden = true;
    if (lightboxImg) lightboxImg.src = "";
    document.body.style.overflow = "";
  }

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", function (e) {
      if (e.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeLightbox();
  });

  function renderPhotos(photos) {
    if (!gallery) return;
    if (!photos || !photos.length) {
      if (vaultEmpty) vaultEmpty.hidden = false;
      return;
    }
    if (vaultEmpty) vaultEmpty.hidden = true;
    gallery.innerHTML = "";

    photos.forEach(function (photo, idx) {
      if (!photo || !photo.src) return;
      var fig = document.createElement("figure");
      fig.className = "reveal";
      fig.style.setProperty("--d", Math.min(idx * 60, 480) + "ms");

      var img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.caption || "صورة";
      img.loading = "lazy";
      img.decoding = "async";

      fig.appendChild(img);

      if (photo.caption) {
        var cap = document.createElement("figcaption");
        cap.textContent = photo.caption;
        fig.appendChild(cap);
      }

      fig.addEventListener("click", function () {
        openLightbox(photo.src, photo.caption);
      });

      gallery.appendChild(fig);

      if ("IntersectionObserver" in window && !reduce) {
        var obs = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add("in");
              obs.unobserve(en.target);
            }
          });
        }, { threshold: 0.1 });
        obs.observe(fig);
      } else {
        fig.classList.add("in");
      }
    });
  }

  function loadPhotos() {
    if (!window.fetch) { renderPhotos([]); return; }
    fetch("photos.json", { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("photos.json " + r.status);
        return r.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : (data && data.photos) || [];
        renderPhotos(list);
      })
      .catch(function () {
        renderPhotos([]);
      });
  }
  loadPhotos();

  /* ============================================================
     9. Our song
     The mp3 at audio/perfect.mp3 is the source when it exists. Otherwise the
     sound comes from a YouTube player parked off-screen: the custom player is
     the only thing on screen and the video is never visible.
     ============================================================ */
  var stage = $("songStage");
  var player = $("player");
  var playBtn = $("playBtn");
  var audio = $("ourSong");
  var wave = $("wave");
  var seek = $("seek");
  var seekFill = $("seekFill");
  var seekThumb = $("seekThumb");
  var tCur = $("tCur");
  var tDur = $("tDur");
  var songNote = $("songNote");
  var VIDEO_ID = "2Vv-BfVoq4g";

  var source = "none";        // "mp3" | "yt"
  var START_AT = 20;          // the song opens at 0:20 on a fresh start
  var didStart = false;
  var ytPlayer = null;
  var ytReady = false;
  var ytWantsPlay = false;
  var ytApiRequested = false;
  var currentDur = 0;

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" + s : s);
  }

  function setState(state) {
    if (player) player.setAttribute("data-state", state);
  }

  function setNote(text) {
    if (songNote) songNote.textContent = text;
  }

  function paint(p) {
    p = Math.min(1, Math.max(0, p || 0));
    if (seekFill) seekFill.style.width = (p * 100).toFixed(2) + "%";
    if (seekThumb) seekThumb.style.right = (p * 100).toFixed(2) + "%";
    if (seek) seek.setAttribute("aria-valuenow", Math.round(p * 100));
  }

  function applyStartOffset() {
    if (didStart) return;
    didStart = true;
    if (source === "mp3") {
      try {
        if (!audio.duration || audio.duration > START_AT) audio.currentTime = START_AT;
      } catch (e) {}
    } else if (ytPlayer && ytReady) {
      try { ytPlayer.seekTo(START_AT, true); } catch (e) {}
    }
    if (tCur) tCur.textContent = fmt(START_AT);
    if (currentDur > START_AT) paint(START_AT / currentDur);
  }

  /* waveform bars */
  if (wave) {
    for (var w = 0; w < 34; w++) {
      var barEl = document.createElement("i");
      var h = 34 + Math.abs(Math.sin(w * 1.7)) * 62 + (w % 5) * 3;
      barEl.style.height = Math.min(100, Math.round(h)) + "%";
      barEl.style.animationDelay = "-" + ((w % 9) * 0.11).toFixed(2) + "s";
      barEl.style.animationDuration = (0.85 + ((w * 37) % 50) / 100).toFixed(2) + "s";
      wave.appendChild(barEl);
    }
  }

  /* ---------- hidden YouTube source ---------- */
  function loadYtApi(cb) {
    if (window.YT && window.YT.Player) { cb(); return; }
    if (!ytApiRequested) {
      ytApiRequested = true;
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === "function") { try { prev(); } catch (e) {} }
        cb();
      };
      var tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
      return;
    }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (window.YT && window.YT.Player) { clearInterval(timer); cb(); }
      else if (tries > 100) { clearInterval(timer); }
    }, 100);
  }

  function buildYtPlayer() {
    // Parked off-screen rather than display:none, which can stop playback.
    var holder = document.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText =
      "position:fixed;left:-10000px;top:0;width:320px;height:180px;" +
      "opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1;";
    var inner = document.createElement("div");
    holder.appendChild(inner);
    document.body.appendChild(holder);

    ytPlayer = new window.YT.Player(inner, {
      videoId: VIDEO_ID,
      width: 320,
      height: 180,
      playerVars: {
        start: START_AT,
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        origin: window.location.origin
      },
      events: {
        onReady: function () {
          ytReady = true;
          try { ytPlayer.setVolume(100); } catch (e) {}
          if (ytWantsPlay) { ytWantsPlay = false; try { ytPlayer.playVideo(); } catch (e) {} }
        },
        onStateChange: function (e) {
          var S = window.YT && window.YT.PlayerState;
          if (!S) return;
          if (e.data === S.PLAYING) { setState("playing"); setNote("شغالة"); applyStartOffset(); }
          else if (e.data === S.PAUSED) { setState("paused"); setNote("وقفت"); }
          else if (e.data === S.ENDED) {
            setState("idle"); paint(0);
            if (tCur) tCur.textContent = fmt(0);
            setNote("خلصت. شغّلها تاني وقت ما تحب");
            didStart = false;
          }
        },
        onError: function () { setNote("مش قادر أشغّل الأغنية دلوقتي"); }
      }
    });
  }

  function startYouTube() {
    if (source === "yt") return;
    source = "yt";
    ytWantsPlay = true;
    setNote("بجهّز الأغنية…");
    if (ytPlayer) { if (ytReady) { try { ytPlayer.playVideo(); } catch (e) {} } return; }
    loadYtApi(buildYtPlayer);
  }

  if (playBtn && audio) {
    setNote("دوسي على الزرار وشغّلها");
    audio.addEventListener("play", function () {
      if (source === "none") source = "mp3";
      if (source !== "mp3") return;
      setState("playing");
      setNote("شغالة");
      applyStartOffset();
    });
    audio.addEventListener("pause", function () {
      if (source !== "mp3") return;
      setState(audio.currentTime > 0 ? "paused" : "idle");
      setNote(audio.currentTime > 0 ? "وقفت" : "دوسي على الزرار وشغّلها");
    });
    audio.addEventListener("ended", function () {
      if (source !== "mp3") return;
      setState("idle");
      paint(0);
      if (tCur) tCur.textContent = fmt(0);
      setNote("خلصت. شغّلها تاني وقت ما تحب");
      didStart = false;
    });

    playBtn.addEventListener("click", function () {
      if (source === "yt") {
        if (!ytPlayer || !ytReady) { ytWantsPlay = true; return; }
        var st = -1;
        try { st = ytPlayer.getPlayerState(); } catch (e) {}
        if (st === 1) { try { ytPlayer.pauseVideo(); } catch (e) {} }
        else { try { ytPlayer.playVideo(); } catch (e) {} }
        return;
      }

      if (source === "mp3") {
        if (!audio.paused) { audio.pause(); return; }
        var again = audio.play();
        if (again && again.catch) again.catch(function () { startYouTube(); });
        return;
      }

      // First tap: the file if it is there, otherwise the hidden player.
      var attempt;
      try {
        attempt = audio.play();
      } catch (err) {
        startYouTube();
        return;
      }
      if (attempt && typeof attempt.catch === "function") {
        attempt.catch(function () { startYouTube(); });
      }
    });

    /* one ticker feeds the seek bar and the times from whichever source is live */
    setInterval(function () {
      var cur = 0, dur = 0;
      if (source === "yt" && ytPlayer && ytReady) {
        try {
          cur = ytPlayer.getCurrentTime() || 0;
          dur = ytPlayer.getDuration() || 0;
        } catch (e) {}
      } else {
        cur = audio.currentTime || 0;
        dur = audio.duration || 0;
      }
      currentDur = dur;
      if (dur > 0) paint(cur / dur);
      if (tCur) tCur.textContent = fmt(cur);
      if (tDur) tDur.textContent = fmt(dur);
    }, 250);

    /* seeking */
    var dragging = false;

    function ratioFromEvent(e) {
      if (!seek) return 0;
      var r = seek.getBoundingClientRect();
      return Math.min(1, Math.max(0, (r.right - e.clientX) / r.width));
    }

    function seekTo(ratio) {
      if (!currentDur) return;
      var t = ratio * currentDur;
      if (source === "yt" && ytPlayer && ytReady) {
        try { ytPlayer.seekTo(t, true); } catch (e) {}
      } else {
        try { audio.currentTime = t; } catch (e) {}
      }
      paint(ratio);
    }

    if (seek) {
      seek.addEventListener("pointerdown", function (e) {
        if (!currentDur) return;
        dragging = true;
        try { seek.setPointerCapture(e.pointerId); } catch (err) {}
        seekTo(ratioFromEvent(e));
      });
      seek.addEventListener("pointermove", function (e) {
        if (!dragging) return;
        seekTo(ratioFromEvent(e));
      });
      seek.addEventListener("pointerup", function () { dragging = false; });
      seek.addEventListener("pointercancel", function () { dragging = false; });

      seek.addEventListener("keydown", function (e) {
        if (!currentDur) return;
        var step = e.key === "ArrowLeft" ? 5 : e.key === "ArrowRight" ? -5 : 0;
        if (!step) return;
        e.preventDefault();
        var next = Math.min(1, Math.max(0, (source === "yt" && ytPlayer && ytReady
          ? (ytPlayer.getCurrentTime() || 0)
          : audio.currentTime) + step));
        seekTo(next / currentDur);
      });
    }
  }

  /* ============================================================
     10. Word-by-word blur reveal
     ============================================================ */
  function splitWords(root) {
    if (!document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return;
      var frag = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach(function (chunk) {
        if (!chunk) return;
        if (!chunk.trim()) { frag.appendChild(document.createTextNode(chunk)); return; }
        var s = document.createElement("span");
        s.className = "w";
        s.textContent = chunk;
        frag.appendChild(s);
      });
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  var wordBlocks = [].slice.call(document.querySelectorAll(".statement-sub, .closing-pre"));

  if (!reduce && wordBlocks.length) {
    wordBlocks.forEach(function (el) {
      splitWords(el);
      var ws = el.querySelectorAll(".w");
      for (var i = 0; i < ws.length; i++) {
        ws[i].style.transitionDelay = Math.min(i * 26, 900) + "ms";
      }
    });

    if ("IntersectionObserver" in window) {
      var wio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("words-in");
            wio.unobserve(en.target);
          }
        });
      }, { threshold: 0.2 });
      wordBlocks.forEach(function (el) { wio.observe(el); });
    } else {
      wordBlocks.forEach(function (el) { el.classList.add("words-in"); });
    }
  }

  /* ============================================================
     11-13. Reading letter, drawn timeline, hero recede
     ============================================================ */
  var letterParas = [].slice.call(document.querySelectorAll(".letter p"));
  var timelineEl = document.querySelector(".timeline");
  var tlItems = [].slice.call(document.querySelectorAll(".tl-item"));
  var heroInner = document.querySelector(".hero-inner");
  var heroEl = document.querySelector(".hero");
  var ticking2 = false;

  function onScrollDeep() {
    if (reduce || ticking2) return;
    ticking2 = true;
    window.requestAnimationFrame(function () {
      var vh = window.innerHeight;
      var mid = vh * 0.5;

      if (heroInner && heroEl) {
        var hh = heroEl.offsetHeight || vh;
        var k = Math.min(1, window.scrollY / (hh * 0.85));
        heroInner.style.transform = "translate3d(0," + (-k * 56).toFixed(1) + "px,0)";
        heroInner.style.opacity = String(Math.max(0, 1 - k * 0.95));
      }

      if (letterParas.length) {
        for (var i = 0; i < letterParas.length; i++) {
          var p = letterParas[i];
          var r = p.getBoundingClientRect();
          var inBand = r.top < mid && r.bottom > mid * 0.5;
          var above = r.bottom <= mid * 0.5;
          p.classList.toggle("is-reading", inBand);
          p.classList.toggle("is-read", above && !inBand);
        }
      }

      if (timelineEl) {
        var tr = timelineEl.getBoundingClientRect();
        var prog = (mid - tr.top) / Math.max(1, tr.height);
        prog = Math.max(0, Math.min(1, prog));
        timelineEl.style.setProperty("--tl", prog.toFixed(3));

        for (var j = 0; j < tlItems.length; j++) {
          var dot = tlItems[j].querySelector(".tl-dot");
          if (!dot) continue;
          tlItems[j].classList.toggle("on", dot.getBoundingClientRect().top < mid + 60);
        }
      }

      revealInView();
      ticking2 = false;
    });
  }
  revealInView();
  window.addEventListener("load", revealInView);
  window.addEventListener("scroll", onScrollDeep, { passive: true });
  window.addEventListener("resize", onScrollDeep);
  onScrollDeep();

  /* ============================================================
     14. Gallery depth (desktop pointers only)
     ============================================================ */
  if (gallery && fine && !reduce) {
    gallery.addEventListener("pointermove", function (e) {
      var fig = e.target.closest ? e.target.closest("figure") : null;
      if (!fig) return;
      var r = fig.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      fig.style.transform =
        "perspective(760px) rotateX(" + (-py * 6).toFixed(2) + "deg) rotateY(" +
        (px * 6).toFixed(2) + "deg) translateZ(6px)";
    });
    gallery.addEventListener("pointerout", function (e) {
      var fig = e.target.closest ? e.target.closest("figure") : null;
      if (fig && !fig.contains(e.relatedTarget)) fig.style.transform = "";
    });
  }

})();
