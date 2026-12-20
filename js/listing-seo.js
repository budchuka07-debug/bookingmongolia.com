/**
 * Per-listing SEO for the hotel, guide and driver detail pages.
 * Each page serves every listing from one HTML file, so the static head
 * describes the page type. Once a listing loads, this points the canonical,
 * description, Open Graph and Twitter tags at that listing's own URL, using
 * only fields the listing already shows. Missing, unknown or sample listings
 * are marked noindex.
 */
(function (root) {
  var ORIGIN = "https://bookingmongolia.com";

  function head() {
    return document.head;
  }

  function upsert(selector, create, attr, value) {
    var h = head();
    if (!h) return;
    var node = h.querySelector(selector);
    if (!node) {
      node = document.createElement(create.tag);
      Object.keys(create.attrs).forEach(function (k) { node.setAttribute(k, create.attrs[k]); });
      h.appendChild(node);
    }
    node.setAttribute(attr, value);
  }

  function setMetaName(name, value) {
    upsert('meta[name="' + name + '"]', { tag: "meta", attrs: { name: name } }, "content", value);
  }

  function setMetaProperty(prop, value) {
    upsert('meta[property="' + prop + '"]', { tag: "meta", attrs: { property: prop } }, "content", value);
  }

  function setLink(rel, value, extra) {
    var selector = 'link[rel="' + rel + '"]' + (extra ? '[hreflang="' + extra + '"]' : "");
    var attrs = { rel: rel };
    if (extra) attrs.hreflang = extra;
    upsert(selector, { tag: "link", attrs: attrs }, "href", value);
  }

  function clean(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  }

  function clip(text, max) {
    var s = clean(text);
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1);
    var space = cut.lastIndexOf(" ");
    return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "") + "…";
  }

  function absoluteImage(url) {
    var s = clean(url);
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) return s.replace(/^http:\/\//i, "https://");
    return ORIGIN + (s.charAt(0) === "/" ? s : "/" + s);
  }

  function joinSentences(parts, max) {
    return clip(parts.map(clean).filter(Boolean).map(function (p) {
      return /[.!?…]$/.test(p) ? p : p + ".";
    }).join(" "), max);
  }

  /**
   * opts: { path, id, title, description, image }
   * path is the extensionless page path, e.g. "/hotel-detail".
   */
  function apply(opts) {
    var url = ORIGIN + opts.path + "?id=" + encodeURIComponent(String(opts.id));
    var title = clip(opts.title, 70);
    var description = clip(opts.description, 160);

    document.title = title;
    setMetaName("robots", "index,follow");
    setLink("canonical", url);
    setLink("alternate", url, "en");
    setLink("alternate", url, "x-default");
    setMetaProperty("og:url", url);
    setMetaProperty("og:title", title);
    setMetaName("twitter:title", title);
    if (description) {
      setMetaName("description", description);
      setMetaProperty("og:description", description);
      setMetaName("twitter:description", description);
    }
    var image = absoluteImage(opts.image);
    if (image) {
      setMetaProperty("og:image", image);
      setMetaName("twitter:image", image);
    }
  }

  function noindex() {
    setMetaName("robots", "noindex,follow");
  }

  root.BMListingSEO = {
    apply: apply,
    noindex: noindex,
    clip: clip,
    joinSentences: joinSentences
  };
})(typeof window !== "undefined" ? window : globalThis);
