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
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = canvas.getBoundingClientRect();
      W = rect.width || window.innerWidth;
      H = rect.height || window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    var ROSE = "229, 154, 166";
    var GOLD = "230, 199, 155";

    function makePetal(spawnAnywhere) {
      return {
        x: Math.random() * W,
        y: spawnAnywhere ? Math.random() * H : -30,
        r: 2.2 + Math.random() * 5.4,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.014,
        vy: 0.14 + Math.random() * 0.55,
        vx: (Math.random() - 0.5) * 0.34,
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
      if (running) requestAnimationFrame(frame);
    });

    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);

      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        p.wob += p.wobSpeed;
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.wob) * 0.35;
        p.rot += p.vr;

        if (p.y > H + 40 || p.x < -60 || p.x > W + 60) {
          list[i] = makePetal(false);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.col + "," + p.alpha + ")";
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

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, b.r, b.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + b.col + "," + (0.75 * b.life) + ")";
        ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(frame);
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
     9. Our song — local mp3 first, YouTube fallback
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
  var fellBack = false;

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" + s : s);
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

  function setState(state) {
    if (player) player.setAttribute("data-state", state);
  }

  function paint(p) {
    p = Math.min(1, Math.max(0, p || 0));
    if (seekFill) seekFill.style.width = (p * 100).toFixed(2) + "%";
    if (seekThumb) seekThumb.style.right = (p * 100).toFixed(2) + "%";
    if (seek) seek.setAttribute("aria-valuenow", Math.round(p * 100));
  }

  function fallbackToYouTube(reason) {
    if (fellBack || !stage) return;
    fellBack = true;
    try { audio.pause(); } catch (e) {}
    setState("fallback");
    stage.innerHTML = "";

    var wrapEl = document.createElement("div");
    wrapEl.className = "song-embed";
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + VIDEO_ID +
      "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
    iframe.title = "Perfect — Ed Sheeran";
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    wrapEl.appendChild(iframe);
    stage.appendChild(wrapEl);

    var note = document.createElement("p");
    note.className = "song-note";
    note.textContent = "الأغنية بتشتغل من يوتيوب";
    stage.appendChild(note);
  }

  if (audio && playBtn) {
    var dur = 0;

    audio.addEventListener("loadedmetadata", function () {
      dur = audio.duration || 0;
      if (tDur) tDur.textContent = fmt(dur);
    });
    audio.addEventListener("durationchange", function () {
      dur = audio.duration || 0;
      if (tDur && isFinite(dur)) tDur.textContent = fmt(dur);
    });
    audio.addEventListener("timeupdate", function () {
      if (!dur || !isFinite(dur)) dur = audio.duration || 0;
      if (dur > 0) paint(audio.currentTime / dur);
      if (tCur) tCur.textContent = fmt(audio.currentTime);
    });
    audio.addEventListener("play", function () {
      setState("playing");
      if (songNote) songNote.textContent = "شغالة";
    });
    audio.addEventListener("pause", function () {
      if (fellBack) return;
      setState(audio.currentTime > 0 ? "paused" : "idle");
      if (songNote) songNote.textContent = audio.currentTime > 0 ? "وقفت" : "دوس على الزرار وشغّلها";
    });
    audio.addEventListener("ended", function () {
      setState("idle");
      paint(0);
      if (tCur) tCur.textContent = fmt(0);
      if (songNote) songNote.textContent = "خلصت. شغّلها تاني وقت ما تحب";
    });
    audio.addEventListener("error", function () {
      fallbackToYouTube("error");
    });

    playBtn.addEventListener("click", function () {
      if (fellBack) return;
      if (!audio.paused) { audio.pause(); return; }

      var attempt;
      try {
        attempt = audio.play();
      } catch (err) {
        fallbackToYouTube("play-threw");
        return;
      }
      if (attempt && typeof attempt.catch === "function") {
        attempt.catch(function () {
          // Missing / unplayable file lands here; a user-gesture block would not,
          // because this is a real tap.
          fallbackToYouTube("play-rejected");
        });
      }
    });

    /* seeking */
    var dragging = false;

    function ratioFromEvent(e) {
      if (!seek) return 0;
      var r = seek.getBoundingClientRect();
      return Math.min(1, Math.max(0, (r.right - e.clientX) / r.width));
    }

    if (seek) {
      seek.addEventListener("pointerdown", function (e) {
        if (!dur) return;
        dragging = true;
        try { seek.setPointerCapture(e.pointerId); } catch (err) {}
        var p = ratioFromEvent(e);
        paint(p);
        audio.currentTime = p * dur;
      });
      seek.addEventListener("pointermove", function (e) {
        if (!dragging || !dur) return;
        var p = ratioFromEvent(e);
        paint(p);
        audio.currentTime = p * dur;
      });
      seek.addEventListener("pointerup", function () { dragging = false; });
      seek.addEventListener("pointercancel", function () { dragging = false; });

      seek.addEventListener("keydown", function (e) {
        if (!dur) return;
        var step = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
        if (!step) return;
        e.preventDefault();
        // RTL: left arrow moves forward in time
        audio.currentTime = Math.min(dur, Math.max(0, audio.currentTime - step));
        paint(audio.currentTime / dur);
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
