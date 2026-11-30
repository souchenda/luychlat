// luychlat.com/pay (founder, 30/11/2026): the KHQR for PRO / ULTRA from the app (Admin › Payment details), shown only once
// the super admin ticked «បង្ហាញលើ luychlat.com/pay». The image arrives as a data: URL (the site's CSP allows no outside
// image); anything else, or no answer, keeps the «pay in the app» card — never a broken image.
(function () {
  var box = document.getElementById("pay-qr"), wait = document.getElementById("pay-wait");
  if (!box || !window.fetch) return;
  fetch("https://app.luychlat.com/api/pay/site").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || d.show !== true || typeof d.qr !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.qr)) return;
    document.getElementById("pay-img").src = d.qr;
    document.getElementById("pay-name").textContent = d.name || "";
    document.getElementById("pay-bank").textContent = d.bank || "";
    box.hidden = false;
    if (wait) wait.hidden = true;
  }).catch(function () {});
})();
