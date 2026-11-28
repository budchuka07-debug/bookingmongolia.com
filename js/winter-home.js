(function () {
  var box = document.querySelector("#winter-mongolia .cards");
  if (!box) return;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function cardPrice(item) {
    var seed = window.BM_WINTER && Array.isArray(window.BM_WINTER.tours)
      ? window.BM_WINTER.tours.filter(function (tour) { return tour.id === item.id; })[0]
      : null;
    if (seed && seed.priceLabel && seed.priceLabel !== "Request a Quote") return seed.priceLabel;
    if (window.BMPricing && typeof window.BMPricing.publicCard === "function" && item.durationMin) {
      return window.BMPricing.publicCard({
        id: item.id,
        name: item.title,
        days: item.durationMin,
        daysMax: item.durationMax
      });
    }
    return item.priceLabel || "Request a Quote";
  }

  function paint(items) {
    var featured = items.filter(function (item) {
      return item.kind === "tour" && item.featured && item.published !== false;
    }).slice(0, 3);
    if (featured.length < 3) return;
    box.innerHTML = featured.map(function (item) {
      return (
        '<a href="winter-mongolia.html#' + esc(item.id) + '" class="tour-link">' +
          '<article class="card tour-card">' +
            '<img src="' + esc(item.image) + '" alt="' + esc(item.alt || item.title) + '" loading="lazy">' +
            '<div class="card-body">' +
              '<span class="tag">' + esc(item.category || "Winter") + "</span>" +
              "<h3>" + esc(item.title) + "</h3>" +
              '<p class="muted">' + esc(item.summary) + "</p>" +
              '<div class="price">' + esc(cardPrice(item)) + "</div>" +
            "</div>" +
          "</article>" +
        "</a>"
      );
    }).join("");
  }

  fetch("/api/winter-catalog", { headers: { Accept: "application/json" } })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data || !data.items || !data.items.length) return;
      paint(data.items);
    })
    .catch(function () {});
})();
