// luychlat.com — the colour (founder, 30/11/2026): «តាមទូរសព្ទ» follows the phone, «ភ្លឺ» / «ងងឹត» stay as chosen on this
// device. Loaded in <head> before the page paints, so a chosen colour never flashes the other one (the CSP allows no inline script).
(function () {
  var KEY = "luychlat-site-theme", root = document.documentElement;
  function saved() { try { return localStorage.getItem(KEY) || "auto"; } catch (e) { return "auto"; } }
  function apply(mode) {
    if (mode === "light" || mode === "dark") root.setAttribute("data-theme", mode);
    else { root.removeAttribute("data-theme"); mode = "auto"; }
    var b = document.querySelectorAll("[data-theme-set]");
    for (var i = 0; i < b.length; i++) b[i].setAttribute("aria-pressed", String(b[i].getAttribute("data-theme-set") === mode));
  }
  apply(saved());
  document.addEventListener("DOMContentLoaded", function () { apply(saved()); });
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-theme-set]") : null;
    if (!b) return;
    var mode = b.getAttribute("data-theme-set");
    try { if (mode === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (x) {}
    apply(mode);
  });
})();
