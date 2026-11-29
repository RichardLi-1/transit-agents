// A link to a study from before the app moved to /app, such as /#ontario-line-don-mills,
// opens the landing: this sends it on to the app, query and all, before the landing
// paints. A script of its own, as the page allows no inline scripts. It marks the page
// as leaving, so track.js counts the visit in the app, not here.
(function () {
  if (!location.hash) return;
  globalThis.__leaving = true;
  location.replace("/app/" + location.search + location.hash);
})();
