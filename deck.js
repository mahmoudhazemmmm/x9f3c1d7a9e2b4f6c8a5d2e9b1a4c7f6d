/* ============================================================
   VAULT — stacked photo deck
   Reads the same photos.json as app.js and turns the vault into
   a deck of cards: one card in front, the next ones peeking out
   behind it. Swipe with a finger, drag with a mouse, or use the
   arrow keys. Falls back to the plain grid if anything here
   cannot run.
   ============================================================ */

(function () {
  "use strict";

  if (window.__ronniDeck) return;
  window.__ronniDeck = true;

  var gallery = document.getElementById("gallery");
  if (!gallery || !gallery.parentNode) return;

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var CAPTION_CSS = [
    ".deck-caption{position:relative;z-index:5;margin:.55rem 0 0;text-align:center;font-family:var(--font-ui);font-weight:400;",
    "font-size:.72rem;line-height:1.5;letter-spacing:.09em;color:var(--gold-deep);opacity:.74;",
    "min-height:1.5em;transition:opacity .26s ease,transform .26s ease;}",
    ".deck-caption.is-out{opacity:0;transform:translateY(2px);}",
    ".deck-caption[hidden]{display:none;}",
    "@media (prefers-reduced-motion:reduce){.deck-caption{transition:none;}}"
  ].join("");
  var captionStyle = document.createElement("style");
  captionStyle.id = "deck-caption-style";
  captionStyle.appendChild(document.createTextNode(CAPTION_CSS));
  document.head.appendChild(captionStyle);

  var SWIPE_RATIO = 0.2; // share of the card width that commits a swipe
  var VELOCITY_COMMIT = 0.45; // px per ms
  var FLY_MS = 430;

  fetch("photos.json", { cache: "no-store" })
    .then(function (res) {
      if (!res.ok) throw new Error("photos.json " + res.status);
      return res.json();
    })
    .then(function (data) {
      var list = (Array.isArray(data) ? data : (data && data.photos) || []).filter(function (p) {
        return p && p.src;
      });
      if (!list.length) return;
      mount(list);
    })
    .catch(function () {
      /* leave the grid app.js renders as it is */
    });

  function mount(photos) {
    var count = photos.length;
    var current = 0;
    var flying = false;
    var pointerId = null;
    var startX = 0;
    var startY = 0;
    var startTime = 0;
    var dx = 0;
    var axis = null;
    var moved = false;
    var suppressClick = false;

    var deck = document.createElement("div");
    deck.className = "deck";
    deck.setAttribute("role", "group");
    deck.setAttribute("aria-roledescription", "معرض صور");
    deck.setAttribute("aria-label", "صورنا");
    if (count > 1) deck.tabIndex = 0;

    var cards = photos.map(function (photo, i) {
      var card = document.createElement("figure");
      card.className = "deck-card";
      card.setAttribute("data-depth", "off");

      var bg = document.createElement("img");
      bg.className = "deck-bg";
      bg.src = photo.src;
      bg.alt = "";
      bg.decoding = "async";
      bg.setAttribute("aria-hidden", "true");

      var img = document.createElement("img");
      img.className = "deck-photo";
      img.src = photo.src;
      img.alt = photo.caption || "صورة";
      img.decoding = "async";
      if (i === 0) img.loading = "eager";

      if (photo.fit === "contain") card.setAttribute("data-fit", "contain");
      if (photo.position) img.style.objectPosition = photo.position;

      card.appendChild(bg);
      card.appendChild(img);
      /* depth is shown with a plain black veil instead of a brightness()
         filter: a filter change re-rasterises the whole card (photo plus its
         blurred backing) on the main thread, which is what made a swipe stall
         on a phone. Opacity on a layer is free. */
      var shade = document.createElement("div");
      shade.className = "deck-shade";
      shade.setAttribute("aria-hidden", "true");
      card.appendChild(shade);
      deck.appendChild(card);
      return card;
    });

    var caption = document.createElement("p");
    caption.className = "deck-caption";
    caption.setAttribute("aria-live", "polite");

    var meta = document.createElement("div");
    meta.className = "deck-meta";
    var counter = document.createElement("span");
    counter.className = "deck-count";
    counter.setAttribute("aria-live", "polite");
    meta.appendChild(rule());
    meta.appendChild(counter);
    meta.appendChild(rule());
    if (count < 2) meta.hidden = true;

    gallery.style.display = "none";
    gallery.parentNode.insertBefore(deck, gallery.nextSibling);
    deck.parentNode.insertBefore(meta, deck.nextSibling);
    deck.parentNode.insertBefore(caption, meta.nextSibling);

    /* the front card's date, faded in place, correct before the first paint */
    var captionText = photos[0] && photos[0].caption ? photos[0].caption : "";
    if (captionText) {
      caption.textContent = captionText;
    } else {
      caption.hidden = true;
    }
    var captionTimer = 0;

    function showCaption(text) {
      text = text || "";
      if (text === captionText) return;
      captionText = text;
      clearTimeout(captionTimer);
      var apply = function () {
        if (!text) {
          caption.textContent = "";
          caption.hidden = true;
          return;
        }
        caption.hidden = false;
        caption.textContent = text;
      };
      if (reduceMotion) {
        apply();
        return;
      }
      caption.classList.add("is-out");
      captionTimer = setTimeout(function () {
        apply();
        caption.classList.remove("is-out");
      }, 150);
    }

    paint();

    function rule() {
      var span = document.createElement("span");
      span.className = "deck-rule";
      span.setAttribute("aria-hidden", "true");
      return span;
    }

    function front() {
      return cards[current];
    }

    function paint() {
      cards.forEach(function (card, i) {
        var depth = (i - current + count) % count;
        card.setAttribute("data-depth", depth > 2 ? "off" : String(depth));
        card.classList.toggle("is-front", depth === 0);
      });
      counter.textContent = current + 1 + " / " + count;
      showCaption(photos[current] && photos[current].caption);
    }

    function clearInline(card) {
      card.style.transform = "";
      card.style.opacity = "";
      card.style.transition = "";
    }

    function settle(card) {
      current = (current + 1) % count;
      card.classList.add("no-anim");
      clearInline(card);
      paint();
      void card.offsetWidth; // let the reset land before animating again
      card.classList.remove("no-anim");
      flying = false;
      freeBouquet();
    }

    /* the bouquet is a second animating canvas on the same thread: it stands
       down while a swipe is in flight so the card owns the frame */
    function holdBouquet() {
      if (window.__bouquet && window.__bouquet.pause) window.__bouquet.pause();
    }
    function freeBouquet() {
      if (window.__bouquet && window.__bouquet.resume) window.__bouquet.resume();
    }

    function fly(card, distance, rotation) {
      if (flying) return;
      flying = true;
      if (reduceMotion) {
        settle(card);
        return;
      }
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        card.removeEventListener("transitionend", onEnd);
        settle(card);
      };
      var onEnd = function (event) {
        if (event.propertyName === "transform") finish();
      };
      card.style.transition = "transform " + FLY_MS + "ms var(--ease), opacity 300ms linear";
      card.style.transform = "translateX(" + distance + "px) rotate(" + rotation + "deg)";
      card.style.opacity = "0";
      card.addEventListener("transitionend", onEnd);
      var timer = setTimeout(finish, FLY_MS + 140);
    }

    function flip(direction) {
      var card = front();
      var width = deck.clientWidth || 320;
      holdBouquet();
      fly(card, direction * Math.max(width * 1.15, 180), direction * 12);
    }

    deck.addEventListener("pointerdown", function (event) {
      if (count < 2 || flying || pointerId !== null) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startTime = event.timeStamp;
      dx = 0;
      axis = null;
      moved = false;
      suppressClick = false;
      try {
        deck.setPointerCapture(pointerId);
      } catch (err) {
        /* older browsers: no capture, drag still works */
      }
    });

    deck.addEventListener("pointermove", function (event) {
      if (pointerId === null || event.pointerId !== pointerId) return;
      var mx = event.clientX - startX;
      var my = event.clientY - startY;

      if (axis === null) {
        if (Math.abs(mx) < 6 && Math.abs(my) < 6) return;
        if (Math.abs(mx) > Math.abs(my)) {
          axis = "x";
          moved = true;
          front().classList.add("is-dragging");
        } else {
          axis = "y";
          pointerId = null; // let the page scroll
          return;
        }
      }
      if (axis !== "x") return;

      dx = mx;
      var width = deck.clientWidth || 320;
      var fade = 1 - Math.min(Math.abs(dx) / width, 0.55);
      front().style.transform = "translateX(" + dx + "px) rotate(" + dx * 0.035 + "deg)";
      front().style.opacity = String(fade);
    });

    function endDrag(event) {
      if (pointerId === null || (event && event.pointerId !== pointerId)) return;
      pointerId = null;
      var card = front();
      card.classList.remove("is-dragging");

      if (axis !== "x") {
        clearInline(card);
        axis = null;
        return;
      }

      var width = deck.clientWidth || 320;
      var elapsed = Math.max(event.timeStamp - startTime, 1);
      var velocity = Math.abs(dx) / elapsed;
      var commit = Math.abs(dx) > width * SWIPE_RATIO || velocity > VELOCITY_COMMIT;

      if (moved) suppressClick = true;
      axis = null;

      if (!commit) {
        clearInline(card);
        freeBouquet();
        return;
      }
      var direction = dx < 0 ? -1 : 1;
      holdBouquet();
      fly(card, direction * Math.max(width * 1.15, Math.abs(dx) + 90), direction * 12);
    }

    deck.addEventListener("pointerup", endDrag);
    deck.addEventListener("pointercancel", endDrag);

    deck.addEventListener("keydown", function (event) {
      if (count < 2 || flying) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        flip(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        flip(1);
      }
    });

    deck.addEventListener("click", function (event) {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      var card = event.target && event.target.closest ? event.target.closest(".deck-card") : null;
      if (!card || card.getAttribute("data-depth") !== "0") return;
      var img = card.querySelector(".deck-photo");
      openLightbox(img ? img.getAttribute("src") : "", photos[current] && photos[current].caption);
    });

    var closeButton = document.getElementById("lightboxClose");
    if (closeButton) {
      closeButton.addEventListener("click", closeLightbox);
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeLightbox();
    });
  }

  function openLightbox(src, caption) {
    var box = document.getElementById("lightbox");
    var boxImg = document.getElementById("lightboxImg");
    var boxCap = document.getElementById("lightboxCap");
    if (!box || !boxImg || !src) return;
    boxImg.src = src;
    boxImg.alt = caption || "";
    if (boxCap) boxCap.textContent = caption || "";
    box.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    var box = document.getElementById("lightbox");
    if (!box || box.hidden) return;
    box.hidden = true;
    var boxImg = document.getElementById("lightboxImg");
    if (boxImg) boxImg.src = "";
    document.body.style.overflow = "";
  }
})();
