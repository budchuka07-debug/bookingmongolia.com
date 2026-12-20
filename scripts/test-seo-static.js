"use strict";

// Offline technical SEO checks over the published HTML, sitemap.xml and _redirects.

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.resolve(__dirname, "..");
const ORIGIN = "https://bookingmongolia.com";
let failed = 0;
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok  " + name);
  } catch (err) {
    failed += 1;
    console.log("FAIL  " + name + "\n      " + String(err.message).split("\n").join("\n      "));
  }
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function listHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".git", "netlify", "scripts", "supabase", ".github"].includes(entry.name)) continue;
      out.push(...listHtml(rel));
    } else if (entry.name.endsWith(".html")) {
      out.push(rel.replace(/^\.\//, ""));
    }
  }
  return out;
}

function parseRedirects() {
  const rules = [];
  for (const line of read("_redirects").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    const status = parts[parts.length - 1];
    const to = parts[parts.length - 2];
    const from = parts[0];
    const hasQuery = parts.length > 3;
    rules.push({ from, to, status: parseInt(status, 10), hasQuery });
  }
  return rules;
}

const rules = parseRedirects();
const rewrites = new Map(rules.filter((r) => r.status === 200 && !r.hasQuery).map((r) => [r.from, r.to]));
const redirects = new Map(rules.filter((r) => r.status === 301 && !r.hasQuery && !r.from.includes(":")).map((r) => [r.from, r.to]));

function fileForPath(urlPath) {
  const target = rewrites.get(urlPath) || urlPath;
  const clean = target.split("?")[0];
  const candidates = [clean, clean + ".html", path.posix.join(clean, "index.html")];
  for (const c of candidates) {
    const rel = c.replace(/^\//, "");
    if (rel && rel.endsWith(".html") && fs.existsSync(path.join(root, rel))) return rel;
  }
  if (urlPath === "/") return "index.html";
  return null;
}

function tags(html, re) {
  return html.match(re) || [];
}

function attr(tag, name) {
  const m = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i").exec(tag);
  return m ? (m[1] !== undefined ? m[1] : m[2]) : null;
}

function isNoindex(html) {
  return tags(html, /<meta\b[^>]*name=["']robots["'][^>]*>/gi).some((t) => /noindex/i.test(attr(t, "content") || ""));
}

function jsonLdBlocks(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
}

const sitemapUrls = [...read("sitemap.xml").matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
const sitemapSet = new Set(sitemapUrls);
const allHtml = listHtml(".");

const MOJIBAKE = [
  /â€/, /Ã[\u0080-\u00bf]/, /ðŸ/, /ã[\u0080-\u00bf‚ƒ]/, /æ—¥|í•œ/,
  /[A-Za-z]\u2122s\b/, /\d\u201c\d/, / \u201c [A-Z]/,
];

test("no double-encoded or stripped UTF-8 characters in any HTML page", () => {
  const bad = [];
  for (const rel of allHtml) {
    const html = read(rel);
    const hit = MOJIBAKE.find((re) => re.test(html));
    if (hit) bad.push(rel + " matches " + hit);
  }
  assert.deepStrictEqual(bad, []);
});

test("sitemap.xml lists unique https URLs on the canonical host", () => {
  assert.ok(sitemapUrls.length > 50, "sitemap has pages");
  assert.strictEqual(sitemapSet.size, sitemapUrls.length, "no duplicate <loc>");
  sitemapUrls.forEach((u) => assert.ok(u.startsWith(ORIGIN + "/"), u));
  sitemapUrls.forEach((u) => assert.ok(!/\.html$/.test(u), u + " uses the extensionless URL"));
});

const sitemapPages = sitemapUrls.map((u) => {
  const urlPath = u.slice(ORIGIN.length) || "/";
  return { url: u, urlPath, file: fileForPath(urlPath) };
});

test("every sitemap URL is served by an HTML file and is not a redirect source", () => {
  const bad = sitemapPages.filter((p) => !p.file || redirects.has(p.urlPath)).map((p) => p.url);
  assert.deepStrictEqual(bad, []);
});

test("every sitemap page is indexable, self-canonical and has one title, description and H1", () => {
  const bad = [];
  for (const p of sitemapPages) {
    if (!p.file) continue;
    const html = read(p.file);
    const canon = tags(html, /<link\b[^>]*rel=["']canonical["'][^>]*>/gi).map((t) => attr(t, "href"));
    const titles = tags(html.replace(/<svg\b[\s\S]*?<\/svg>/gi, ""), /<title\b[^>]*>[^<]*<\/title>/gi);
    const descs = tags(html, /<meta\b[^>]*name=["']description["'][^>]*>/gi);
    const h1 = tags(html, /<h1[\s>]/gi);
    if (isNoindex(html)) bad.push(p.url + " is noindex");
    if (canon.length !== 1 || canon[0] !== p.url) bad.push(p.url + " canonical " + JSON.stringify(canon));
    if (titles.length !== 1) bad.push(p.url + " has " + titles.length + " titles");
    if (descs.length !== 1 || !(attr(descs[0], "content") || "").trim()) bad.push(p.url + " description");
    if (h1.length !== 1) bad.push(p.url + " has " + h1.length + " H1");
  }
  assert.deepStrictEqual(bad, []);
});

test("hreflang alternates point at sitemap pages and are reciprocal", () => {
  const bad = [];
  const byUrl = new Map(sitemapPages.filter((p) => p.file).map((p) => [p.url, read(p.file)]));
  for (const [url, html] of byUrl) {
    const alts = tags(html, /<link\b[^>]*hreflang=[^>]*>/gi).map((t) => ({ lang: attr(t, "hreflang"), href: attr(t, "href") }));
    for (const a of alts) {
      if (!["en", "ja", "ko", "mn", "x-default"].includes(a.lang)) bad.push(url + " unexpected hreflang " + a.lang);
      if (!sitemapSet.has(a.href)) { bad.push(url + " hreflang " + a.lang + " -> " + a.href + " is not in sitemap"); continue; }
      if (a.lang === "x-default" || a.href === url) continue;
      const back = byUrl.get(a.href) || "";
      if (!back.includes('href="' + url + '"')) bad.push(a.href + " does not link back to " + url);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test("JSON-LD parses, has no HTML entities, and breadcrumbs are sequential with live URLs", () => {
  const bad = [];
  const known = new Set([...sitemapSet, ORIGIN + "/"]);
  for (const rel of allHtml) {
    for (const raw of jsonLdBlocks(read(rel))) {
      let data;
      try {
        data = JSON.parse(raw);
      } catch (err) {
        bad.push(rel + " JSON-LD does not parse: " + err.message);
        continue;
      }
      if (/&amp;|&quot;|&#39;/.test(raw)) bad.push(rel + " JSON-LD contains an HTML entity");
      const visit = (node) => {
        if (Array.isArray(node)) return node.forEach(visit);
        if (!node || typeof node !== "object") return;
        if (node["@type"] === "BreadcrumbList") {
          (node.itemListElement || []).forEach((item, i) => {
            if (item.position !== i + 1) bad.push(rel + " breadcrumb position " + item.position + " at " + (i + 1));
            if (!item.name) bad.push(rel + " breadcrumb without name");
            if (item.item && !known.has(item.item)) bad.push(rel + " breadcrumb URL " + item.item + " is not a sitemap page");
          });
        }
        Object.values(node).forEach(visit);
      };
      visit(data);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test("_redirects has no 301 chains or loops", () => {
  const bad = [];
  for (const [from, to] of redirects) {
    const target = to.split("?")[0];
    if (redirects.has(target)) bad.push(from + " -> " + to + " -> " + redirects.get(target));
    if (target === from) bad.push(from + " redirects to itself");
  }
  assert.deepStrictEqual(bad, []);
});

test("internal links in sitemap pages do not point at redirecting or .html URLs", () => {
  const bad = [];
  for (const p of sitemapPages) {
    if (!p.file) continue;
    const html = read(p.file).replace(/<script\b[\s\S]*?<\/script>/gi, "");
    for (const t of tags(html, /<a\b[^>]*href=(?:"[^"]+"|'[^']+')[^>]*>/gi)) {
      let href = attr(t, "href");
      if (!href) continue;
      if (href.startsWith(ORIGIN)) href = href.slice(ORIGIN.length) || "/";
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      const clean = href.split(/[?#]/)[0];
      if (redirects.has(clean)) bad.push(p.url + " links " + href + " (301 to " + redirects.get(clean) + ")");
      else if (/\.html$/.test(clean)) bad.push(p.url + " links " + href);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test("a noindex 404 page exists", () => {
  const html = read("404.html");
  assert.ok(isNoindex(html), "404.html is noindex");
  assert.ok(!/<link\b[^>]*rel=["']canonical/i.test(html), "404.html has no canonical");
});

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed) process.exitCode = 1;
