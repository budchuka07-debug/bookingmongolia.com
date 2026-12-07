"use strict";

/**
 * Select public Booking Mongolia canonical URLs and submit them to IndexNow.
 * Acceptance (HTTP 200 or 202) means the request was received, not that the
 * URLs were indexed.
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const HOST = "bookingmongolia.com";
const ORIGIN = "https://bookingmongolia.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS_PER_REQUEST = 10000;
const PRIVATE_ROOTS = new Set([
  "admin",
  "review",
  "agreement-viewer",
  "travel-agreement",
  "api",
  ".netlify",
]);

function discoverKeyFile(root) {
  const names = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => /^[a-f0-9]{32}\.txt$/i.test(name));
  if (names.length !== 1) {
    throw new Error("Expected exactly one IndexNow key file in the repository root.");
  }
  return names[0];
}

function loadKey(root) {
  const filename = discoverKeyFile(root);
  const raw = fs.readFileSync(path.join(root, filename));
  const text = raw.toString("utf8");
  if (!/^[a-fA-Z0-9-]{8,128}$/.test(text)) {
    throw new Error("IndexNow key file must contain only the key, with no extra characters.");
  }
  if (filename.toLowerCase() !== text.toLowerCase() + ".txt") {
    throw new Error("IndexNow key file name does not match its contents.");
  }
  return text;
}

function maskKeyInCi(key) {
  if (process.env.GITHUB_ACTIONS === "true" && key) {
    process.stdout.write("::add-mask::" + key + "\n");
  }
}

function redact(text, key) {
  const value = String(text || "");
  if (!key) return value;
  return value.split(key).join("[redacted]");
}

function stripComments(html) {
  return String(html || "").replace(/<!--[\s\S]*?-->/g, "");
}

function isNoindex(html) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const name = /\bname\s*=\s*(['"])([^'"]+)\1/i.exec(tag);
    if (!name) continue;
    const normalized = name[2].toLowerCase();
    if (normalized !== "robots" && normalized !== "googlebot") continue;
    const content = /\bcontent\s*=\s*(['"])([^'"]+)\1/i.exec(tag);
    if (content && /(^|[\s,])noindex([\s,]|$)/i.test(content[2])) return true;
  }
  return false;
}

function extractCanonicals(html) {
  const tags = String(html || "").match(/<link\b[^>]*>/gi) || [];
  const found = [];
  for (const tag of tags) {
    const rel = /\brel\s*=\s*(['"])([^'"]+)\1/i.exec(tag);
    if (!rel) continue;
    const rels = rel[2].toLowerCase().split(/\s+/);
    if (!rels.includes("canonical")) continue;
    const href = /\bhref\s*=\s*(['"])([^'"]+)\1/i.exec(tag);
    if (href && href[2].trim()) found.push(href[2].trim());
  }
  return found;
}

function loadRedirectMap(text) {
  const map = new Map();
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length !== 3) continue;
    const [from, to, status] = parts;
    if (!/^301!?$/.test(status)) continue;
    if (!from.startsWith("/") || from.includes("*") || from.includes(":")) continue;
    if (!to.startsWith("/") || to.startsWith("//") || to.includes("?") || to.includes(":")) continue;
    map.set(from, to);
  }
  return map;
}

function isPrivatePath(pathname) {
  const head = pathname.split("/").filter(Boolean)[0];
  if (!head) return false;
  return PRIVATE_ROOTS.has(head.toLowerCase());
}

function normalizeCanonical(raw, redirectMap) {
  let parsed;
  try {
    parsed = new URL(String(raw || "").trim());
  } catch {
    return { reason: "invalid-url" };
  }
  if (parsed.protocol === "http:" && parsed.hostname === HOST) parsed.protocol = "https:";
  if (parsed.protocol !== "https:") return { reason: "invalid-url" };
  if (parsed.username || parsed.password || parsed.port) return { reason: "invalid-url" };
  if (parsed.hostname !== HOST) return { reason: "other-host" };
  if (parsed.search || parsed.hash) return { reason: "query-or-hash" };

  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return { reason: "invalid-url" };
  }
  if (!pathname.startsWith("/") || pathname.includes("\\") || pathname.split("/").includes("..")) {
    return { reason: "unsafe-path" };
  }
  pathname = pathname.replace(/\/{2,}/g, "/") || "/";

  const seen = new Set();
  for (let hop = 0; hop < 5; hop += 1) {
    const next = redirectMap.get(pathname);
    if (!next || seen.has(pathname)) break;
    seen.add(pathname);
    pathname = next;
  }
  if (pathname.length > 1 && pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  if (pathname.toLowerCase().endsWith(".html") && (seen.size > 0 || redirectMap.has(pathname))) {
    return { reason: "redirecting-html" };
  }
  if (isPrivatePath(pathname)) return { reason: "private" };

  const url = pathname === "/" ? ORIGIN + "/" : ORIGIN + pathname;
  return { url };
}

function decideUrl(html, redirectMap) {
  if (html == null) return { reason: "unreadable" };
  const source = stripComments(html);
  if (isNoindex(source)) return { reason: "noindex" };
  const canonicals = extractCanonicals(source);
  if (canonicals.length === 0) return { reason: "missing-canonical" };
  const unique = [...new Set(canonicals)];
  if (unique.length > 1) return { reason: "ambiguous-canonical" };
  return normalizeCanonical(unique[0], redirectMap);
}

function uniqueSorted(urls) {
  return [...new Set(urls)].sort();
}

function collectFromEntries(entries, redirectMap) {
  const urls = [];
  const skipped = [];
  for (const entry of entries) {
    const decision = decideUrl(entry.html, redirectMap);
    if (decision.url) urls.push(decision.url);
    else skipped.push({ path: entry.path, reason: decision.reason || "skipped" });
  }
  return { urls: uniqueSorted(urls), skipped };
}

function chunkUrls(urls, size) {
  const limit = size || MAX_URLS_PER_REQUEST;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_URLS_PER_REQUEST) {
    throw new Error("IndexNow batch size must be from 1 to 10000.");
  }
  const chunks = [];
  for (let i = 0; i < urls.length; i += limit) chunks.push(urls.slice(i, i + limit));
  return chunks;
}

function buildPayload(urlList, key) {
  return {
    host: HOST,
    key,
    keyLocation: ORIGIN + "/" + key + ".txt",
    urlList,
  };
}

function describeStatus(status) {
  switch (status) {
    case 200:
      return {
        ok: true,
        message:
          "IndexNow accepted the submission (HTTP 200). This confirms receipt only, not that the URLs were indexed.",
      };
    case 202:
      return {
        ok: true,
        message:
          "IndexNow accepted the submission for processing (HTTP 202). Key validation may still be pending. This does not mean the URLs were indexed.",
      };
    case 400:
      return { ok: false, message: "IndexNow rejected the request as invalid (HTTP 400)." };
    case 403:
      return { ok: false, message: "IndexNow could not verify the API key (HTTP 403)." };
    case 422:
      return {
        ok: false,
        message: "IndexNow rejected the submission because a URL does not match the host or key (HTTP 422).",
      };
    case 429:
      return { ok: false, message: "IndexNow rate limited the submission (HTTP 429). Re-run the workflow later." };
    default:
      return { ok: false, message: "IndexNow returned an unexpected HTTP " + status + "." };
  }
}

function isWebsiteHtml(filePath) {
  const normalized = String(filePath || "").replace(/\\/g, "/");
  if (!normalized.toLowerCase().endsWith(".html")) return false;
  const blocked = ["node_modules/", "scripts/", "netlify/", ".github/", ".cursor/"];
  return !blocked.some((prefix) => normalized.startsWith(prefix));
}

function unquoteGitPath(value) {
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return value;
}

function parseNameStatus(text) {
  const changes = [];
  for (const line of String(text || "").split(/\n/)) {
    if (!line.trim()) continue;
    const parts = line.split("\t").map(unquoteGitPath);
    const status = parts[0];
    if (status.startsWith("R") && parts[2]) {
      if (isWebsiteHtml(parts[1])) changes.push({ status: "D", path: parts[1] });
      if (isWebsiteHtml(parts[2])) changes.push({ status: "A", path: parts[2] });
    } else if (status.startsWith("C") && parts[2]) {
      if (isWebsiteHtml(parts[2])) changes.push({ status: "A", path: parts[2] });
    } else if ((status === "A" || status === "M" || status === "D") && isWebsiteHtml(parts[1])) {
      changes.push({ status, path: parts[1] });
    }
  }
  return changes;
}

function assertRevision(rev) {
  if (rev === "HEAD" || rev === "HEAD~1") return;
  if (!/^[0-9a-f]{40}$/.test(rev)) throw new Error("Unexpected git revision.");
}

function git(root, args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
  });
}

function readAtRevision(root, rev, filePath) {
  assertRevision(rev);
  const spec = rev + ":" + filePath.replace(/\\/g, "/");
  return git(root, ["show", spec]);
}

function listTrackedHtml(root) {
  const listed = git(root, ["ls-files", "-z"]);
  return listed
    .split("\0")
    .filter(Boolean)
    .map((filePath) => filePath.replace(/\\/g, "/"))
    .filter(isWebsiteHtml);
}

function listHtmlChanges(root, before, after) {
  if (before == null) {
    return listTrackedHtml(root).map((filePath) => ({ status: "A", path: filePath }));
  }
  assertRevision(before);
  assertRevision(after);
  const text = git(root, ["diff", "--name-status", "--find-renames", before, after]);
  return parseNameStatus(text);
}

function resolveRun(env, argv) {
  const event = env.INDEXNOW_EVENT || "";
  const wantsAll =
    argv.includes("--all-public") ||
    (event === "workflow_dispatch" && env.INDEXNOW_SCOPE === "all-public");
  if (wantsAll) return { scope: "all-public" };

  let before = (env.INDEXNOW_BEFORE || "").trim();
  let after = (env.INDEXNOW_SHA || "HEAD").trim();
  if (event === "workflow_dispatch" || !before) {
    before = "HEAD~1";
    after = "HEAD";
  }
  if (/^0+$/.test(before)) return { scope: "changed", before: null, after };
  return { scope: "changed", before, after };
}

function loadEntries(root, run) {
  if (run.scope === "all-public") {
    return listTrackedHtml(root).map((filePath) => ({
      status: "A",
      path: filePath,
      html: fs.readFileSync(path.join(root, filePath), "utf8"),
    }));
  }
  return listHtmlChanges(root, run.before, run.after).map((change) => {
    let html = null;
    try {
      html =
        change.status === "D"
          ? readAtRevision(root, run.before, change.path)
          : fs.readFileSync(path.join(root, change.path), "utf8");
    } catch {
      html = null;
    }
    return { status: change.status, path: change.path, html };
  });
}

function summarizeSkips(skipped) {
  const counts = new Map();
  for (const item of skipped) counts.set(item.reason, (counts.get(item.reason) || 0) + 1);
  if (counts.size === 0) return "Skipped 0.";
  const parts = [...counts.entries()].map(([reason, count]) => reason + " " + count);
  return "Skipped " + skipped.length + " (" + parts.join(", ") + ").";
}

async function verifyPublicKey(key) {
  let response;
  try {
    response = await fetch(ORIGIN + "/" + key + ".txt", {
      method: "GET",
      signal: AbortSignal.timeout(15000),
      redirect: "manual",
    });
  } catch (err) {
    throw new Error("The public IndexNow key URL could not be checked. " + redact(err && err.message ? err.message : err, key));
  }
  const body = await response.text();
  if (response.status !== 200 || body.trim() !== key) {
    throw new Error("The public IndexNow key URL did not match the repository key.");
  }
}

async function postBatches(urlList, key) {
  const results = [];
  const chunks = chunkUrls(urlList, MAX_URLS_PER_REQUEST);
  for (let index = 0; index < chunks.length; index += 1) {
    const payload = buildPayload(chunks[index], key);
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });
    } catch (err) {
      throw new Error("IndexNow request failed: " + redact(err && err.message ? err.message : err, key));
    }
    const text = redact(await response.text(), key).slice(0, 500);
    const described = describeStatus(response.status);
    results.push({ status: response.status, ok: described.ok, message: described.message, body: text });
    console.log("Batch " + (index + 1) + "/" + chunks.length + ": " + described.message);
    if (text) console.log(text);
    if (!described.ok) break;
  }
  return results;
}

function redactedPreview(urlList) {
  return {
    host: HOST,
    key: "[redacted]",
    keyLocation: ORIGIN + "/[redacted].txt",
    urlList,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes("--dry-run");
  const root = path.resolve(__dirname, "..");
  const key = loadKey(root);
  maskKeyInCi(key);
  const redirectMap = loadRedirectMap(fs.readFileSync(path.join(root, "_redirects"), "utf8"));
  const run = resolveRun(process.env, argv);
  const entries = loadEntries(root, run);
  const collected = collectFromEntries(entries, redirectMap);

  console.log(
    "IndexNow: " +
      collected.urls.length +
      " canonical URL(s) from " +
      entries.length +
      " HTML page change(s)."
  );
  console.log(summarizeSkips(collected.skipped));
  if (collected.urls.length === 0) {
    console.log("No public canonical URLs to submit.");
    return;
  }
  for (const url of collected.urls) console.log(url);

  if (dryRun) {
    console.log(JSON.stringify(redactedPreview(collected.urls), null, 2));
    console.log("Dry run: IndexNow request was not sent.");
    return;
  }

  await verifyPublicKey(key);
  const results = await postBatches(collected.urls, key);
  if (results.some((result) => !result.ok)) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(redact(err && err.message ? err.message : err, ""));
    process.exitCode = 1;
  });
}

module.exports = {
  HOST,
  ENDPOINT,
  MAX_URLS_PER_REQUEST,
  loadKey,
  maskKeyInCi,
  redact,
  isNoindex,
  extractCanonicals,
  loadRedirectMap,
  normalizeCanonical,
  decideUrl,
  collectFromEntries,
  chunkUrls,
  buildPayload,
  describeStatus,
  parseNameStatus,
  isWebsiteHtml,
  readAtRevision,
  listHtmlChanges,
  listTrackedHtml,
  resolveRun,
  verifyPublicKey,
};
