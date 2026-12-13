/* Counters. Loaded after app.js and takes the five number elements over from it,
   because the day count must be calendar days: elapsed-milliseconds maths drifts
   by an hour across a DST change and lands a whole day off, and the hours read
   as an offset clock instead of her local time. Days flip at her midnight. */
(function () {
  "use strict";

  var MEET = new Date(2025, 8, 1);
  var CONFESS = new Date(2025, 8, 4);
  var el = {};

  ["mDays", "mHours", "mMins", "mSecs", "cDays"].forEach(function (id) {
    var old = document.getElementById(id);
    if (!old) return;
    var fresh = old.cloneNode(false);
    old.parentNode.replaceChild(fresh, old);
    el[id] = fresh;
  });

  function calendarDaysSince(from) {
    var now = new Date();
    var a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    var b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((b - a) / 86400000);
  }

  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }

  function tick() {
    var now = new Date();
    if (el.mDays) el.mDays.textContent = String(calendarDaysSince(MEET));
    if (el.mHours) el.mHours.textContent = pad(now.getHours());
    if (el.mMins) el.mMins.textContent = pad(now.getMinutes());
    if (el.mSecs) el.mSecs.textContent = pad(now.getSeconds());
    if (el.cDays) el.cDays.textContent = String(calendarDaysSince(CONFESS));
  }

  tick();
  setInterval(tick, 1000);
})();

/* Photo vault: bring in the card deck. deck.css and deck.js are loaded from here
   because this is the small script the page already includes, and it runs after
   the DOM is parsed. If deck.js cannot run, the plain grid from app.js stays. */
(function () {
  "use strict";
  if (!document.getElementById("gallery")) return;
  if (!document.querySelector('link[href="deck.css"]')) {
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "deck.css";
    document.head.appendChild(css);
  }
  var deckScript = document.createElement("script");
  deckScript.src = "deck.js";
  document.body.appendChild(deckScript);
})();
