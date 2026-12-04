/* Only the Bennie Studio homepage may reveal this static first-paint shell.
   The same index.html also serves protected and customer-domain routes. */
(function () {
  var host = location.hostname.toLowerCase();
  var platform = host === "app.bennietay.com" || host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app");
  if (!platform) return;
  var shell = document.getElementById("bt-public-start");
  if (!shell) return;
  var actualPath = location.pathname.replace(/\/+$/, "") || "/";
  if (actualPath !== (shell.getAttribute("data-bt-path") || "/")) return;
  // Preserve previously selected maintenance mode on a returning session.
  try {
    var settings = JSON.parse(sessionStorage.getItem("bts_platform_settings") || "null");
    if (settings && settings.maintenanceMode) return;
  } catch (_) {}
  document.documentElement.setAttribute("data-bt-public-start", "");
  shell.hidden = false;
  // The shared index.html also serves private and customer-domain paths. Keep
  // the large, high-priority study image off those pages; request it only after
  // the platform homepage has passed the host, path, and maintenance checks.
  if (actualPath === "/") {
    var heroImage = shell.querySelector("img[data-bt-home-src]");
    if (heroImage) {
      heroImage.fetchPriority = "high";
      heroImage.src = heroImage.getAttribute("data-bt-home-src");
      shell.querySelectorAll("img[data-bt-home-src]").forEach(function (image) {
        if (image === heroImage) return;
        image.loading = "lazy";
        image.src = image.getAttribute("data-bt-home-src");
      });
    }
  }
  // The generated homepage module is requested before React boots, only on the actual homepage.
  if (actualPath === "/") {
    var entry = document.currentScript && document.currentScript.getAttribute("data-bt-home-module");
    if (entry && /^\/assets\/[A-Za-z0-9_.-]+\.js$/.test(entry)) {
      var preload = document.createElement("link");
      preload.rel = "modulepreload";
      preload.href = entry;
      preload.crossOrigin = "anonymous";
      document.head.appendChild(preload);
    }
  }
})();
