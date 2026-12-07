"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");
const indexnow = require("./indexnow");

const root = path.join(__dirname, "..");
let failed = 0;
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok  " + name);
  } catch (err) {
    failed += 1;
    console.error("FAIL  " + name);
    console.error("      " + (err && err.message ? err.message : err));
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("ok  " + name);
  } catch (err) {
    failed += 1;
    console.error("FAIL  " + name);
    console.error("      " + (err && err.message ? err.message : err));
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || "assertion failed");
}

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function redirects() {
  return indexnow.loadRedirectMap(read("_redirects"));
}

function urlsFor(relativePath) {
  const html = read(relativePath);
  return indexnow.collectFromEntries([{ path: relativePath, html }], redirects()).urls;
}

test("key file matches its name and has no extra bytes", () => {
  const key = indexnow.loadKey(root);
  indexnow.maskKeyInCi(key);
  const filePath = path.join(root, key + ".txt");
  const raw = fs.readFileSync(filePath);
  assert(raw.toString("utf8") === key, "key file contents do not match its name");
  assert(raw.length === key.length, "key file contains extra bytes");
  const diff = execFileSync("git", ["diff", "--", key + ".txt"], { cwd: root, encoding: "utf8" });
  assert(diff === "", "IndexNow key file was modified");
  const source = read("scripts/indexnow.js") + "\n" + read(".github/workflows/indexnow.yml");
  assert(!source.includes(key), "API key is hard-coded outside the key file");
});

test("canonical tags become extensionless bookingmongolia.com URLs", () => {
  const cases = [
    ["index.html", "https://bookingmongolia.com/"],
    ["tours/gobi-desert-tour.html", "https://bookingmongolia.com/tours/gobi-desert-tour"],
    ["destinations/khuvsgul.html", "https://bookingmongolia.com/destinations/khuvsgul"],
    ["guide/safety-guide.html", "https://bookingmongolia.com/guide/safety-guide"],
    ["winter-tours/terelj-winter.html", "https://bookingmongolia.com/winter-tours/terelj-winter"],
    ["winter-tours/index.html", "https://bookingmongolia.com/winter-tours"],
  ];
  for (const [filePath, expected] of cases) {
    const urls = urlsFor(filePath);
    assert(urls.length === 1 && urls[0] === expected, filePath + " did not resolve to its extensionless canonical URL");
    assert(!urls[0].endsWith(".html"), filePath + " kept a .html URL");
  }
});

test("redirecting .html canonicals are replaced by the extensionless URL", () => {
  const map = redirects();
  const html = '<link rel="canonical" href="https://bookingmongolia.com/about.html" />';
  const result = indexnow.collectFromEntries([{ path: "about.html", html }], map);
  assert(result.urls.length === 1, "expected one URL");
  assert(result.urls[0] === "https://bookingmongolia.com/about", "about.html did not resolve to /about");
  assert(!result.urls.some((url) => url.endsWith(".html")), "redirecting .html URL was submitted");

  const chained = '<link href="https://bookingmongolia.com/tours/winter-mongolia.html" rel="canonical">';
  const chainResult = indexnow.collectFromEntries([{ path: "tours/winter-mongolia.html", html: chained }], map);
  assert(
    chainResult.urls[0] === "https://bookingmongolia.com/winter-mongolia",
    "chained .html redirect did not resolve to the extensionless URL"
  );
});

test("multilingual canonical URLs are kept", () => {
  const cases = [
    ["about-ko.html", "https://bookingmongolia.com/about-ko"],
    ["disclaimer-ja.html", "https://bookingmongolia.com/disclaimer-ja"],
    ["privacy-policy-ko.html", "https://bookingmongolia.com/privacy-policy-ko"],
    ["terms-ja.html", "https://bookingmongolia.com/terms-ja"],
  ];
  for (const [filePath, expected] of cases) {
    const urls = urlsFor(filePath);
    assert(urls[0] === expected, filePath + " lost its language URL");
  }

  const mongolian = '<html lang="mn"><link rel="canonical" href="https://bookingmongolia.com/about-mn" /></html>';
  const mn = indexnow.collectFromEntries([{ path: "about-mn.html", html: mongolian }], redirects());
  assert(mn.urls[0] === "https://bookingmongolia.com/about-mn", "Mongolian canonical URL was dropped");

  const aboutJa = indexnow.collectFromEntries(
    [{ path: "about-ja.html", html: read("about-ja.html") }],
    redirects()
  );
  assert(aboutJa.urls.length === 0, "noindex about-ja was submitted");
  assert(aboutJa.skipped[0].reason === "noindex", "about-ja was not skipped as noindex");
});

test("duplicate canonical URLs are submitted once", () => {
  const home = read("index.html");
  const result = indexnow.collectFromEntries(
    [
      { path: "index.html", html: home },
      { path: "index-copy.html", html: home },
      { path: "also-home.html", html: '<link rel="canonical" href="https://bookingmongolia.com/" />' },
    ],
    redirects()
  );
  assert(result.urls.length === 1, "duplicate homepage URLs were not removed");
  assert(result.urls[0] === "https://bookingmongolia.com/", "duplicate removal kept the wrong URL");
});

test("deleted pages use the previous canonical URL", () => {
  const previous = indexnow.readAtRevision(root, "HEAD", "destinations/khuvsgul.html");
  const deleted = indexnow.collectFromEntries(
    [{ status: "D", path: "destinations/khuvsgul.html", html: previous }],
    redirects()
  );
  assert(
    deleted.urls[0] === "https://bookingmongolia.com/destinations/khuvsgul",
    "deleted page did not keep its previous canonical URL"
  );

  const removedPrivate = indexnow.collectFromEntries(
    [{ status: "D", path: "admin.html", html: read("admin.html") }],
    redirects()
  );
  assert(removedPrivate.urls.length === 0, "deleted admin page was submitted");
});

test("private, off-site, and noindex URLs are excluded", () => {
  const map = redirects();
  const samples = [
    ["admin.html", read("admin.html"), "noindex"],
    ["review.html", read("review.html"), "noindex"],
    ["travel-agreement.html", read("travel-agreement.html"), "noindex"],
    ["agreement-viewer.html", read("agreement-viewer.html"), "noindex"],
    ["outside.html", '<link rel="canonical" href="https://example.com/tours" />', "other-host"],
    ["query.html", '<link rel="canonical" href="https://bookingmongolia.com/hotel-detail?id=1" />', "query-or-hash"],
    ["private.html", '<link rel="canonical" href="https://bookingmongolia.com/admin" />', "private"],
  ];
  for (const [filePath, html, reason] of samples) {
    const result = indexnow.collectFromEntries([{ path: filePath, html }], map);
    assert(result.urls.length === 0, filePath + " produced a URL");
    assert(result.skipped[0].reason === reason, filePath + " skipped for " + result.skipped[0].reason);
  }
});

test("git change detection ignores CSS, JavaScript, and images", () => {
  const parsed = indexnow.parseNameStatus(
    [
      "A\tindex.html",
      "M\ttours/gobi-desert-tour.html",
      "D\tdestinations/old.html",
      "M\tcommon.css",
      "M\tjs/site-nav.js",
      "A\timages/hero/new.webp",
      "R100\thorse-riding-tour.html\ttours/horse-riding-tour.html",
      "C100\tterms.html\tterms-copy.html",
    ].join("\n")
  );
  const paths = parsed.map((change) => change.status + " " + change.path);
  assert(paths.includes("A index.html"), "added HTML was missed");
  assert(paths.includes("M tours/gobi-desert-tour.html"), "modified HTML was missed");
  assert(paths.includes("D destinations/old.html"), "deleted HTML was missed");
  assert(paths.includes("D horse-riding-tour.html"), "rename did not record the old HTML path");
  assert(paths.includes("A tours/horse-riding-tour.html"), "rename did not record the new HTML path");
  assert(paths.includes("A terms-copy.html"), "copy did not record the new HTML path");
  assert(!paths.some((item) => item.includes(".css") || item.includes(".js") || item.includes(".webp")), "unrelated files were included");

  const changes = indexnow.listHtmlChanges(root, "HEAD~1", "HEAD");
  assert(Array.isArray(changes), "git diff did not return a list");
  assert(changes.every((change) => change.path.endsWith(".html")), "git diff returned a non-HTML path");
});

test("IndexNow JSON body uses the official fields and 10000 URL batches", () => {
  const key = indexnow.loadKey(root);
  const payload = indexnow.buildPayload(["https://bookingmongolia.com/tours"], key);
  const fields = Object.keys(payload).sort().join(",");
  assert(fields === "host,key,keyLocation,urlList", "payload fields are not host, key, keyLocation, urlList");
  assert(payload.host === "bookingmongolia.com", "host is wrong");
  assert(payload.urlList.length === 1, "urlList was not copied");
  assert(payload.keyLocation === "https://bookingmongolia.com/" + key + ".txt", "keyLocation does not match the key file");
  assert(indexnow.ENDPOINT === "https://api.indexnow.org/indexnow", "IndexNow endpoint changed");

  const many = Array.from({ length: 10001 }, (_, index) => "https://bookingmongolia.com/p" + index);
  const chunks = indexnow.chunkUrls(many);
  assert(chunks.length === 2, "10001 URLs were not split");
  assert(chunks[0].length === 10000, "first batch is not 10000 URLs");
  assert(chunks[1].length === 1, "second batch is not the remaining URL");
  let rejected = false;
  try {
    indexnow.chunkUrls(many, 10001);
  } catch (err) {
    rejected = true;
  }
  assert(rejected, "batch larger than 10000 was accepted");
});

test("IndexNow status codes distinguish acceptance from failure", () => {
  const accepted = [200, 202];
  const rejected = [400, 403, 422, 429, 500];
  for (const status of accepted) {
    const described = indexnow.describeStatus(status);
    assert(described.ok, "HTTP " + status + " was treated as a failure");
    assert(!/successfully indexed|indexing succeeded|indexed successfully/i.test(described.message), "HTTP " + status + " claimed indexing");
    assert(/not that the URLs were indexed|does not mean the URLs were indexed/i.test(described.message), "HTTP " + status + " did not limit the claim to acceptance");
  }
  for (const status of rejected) {
    assert(!indexnow.describeStatus(status).ok, "HTTP " + status + " was treated as success");
  }
  assert(/invalid/i.test(indexnow.describeStatus(400).message), "HTTP 400 message is unclear");
  assert(/key/i.test(indexnow.describeStatus(403).message), "HTTP 403 message is unclear");
  assert(/host or key/i.test(indexnow.describeStatus(422).message), "HTTP 422 message is unclear");
  assert(/rate limit/i.test(indexnow.describeStatus(429).message), "HTTP 429 message is unclear");
});

test("public pages resolve once, without private or .html URLs", () => {
  const files = indexnow.listTrackedHtml(root);
  const entries = files.map((filePath) => ({ path: filePath, html: read(filePath) }));
  const collected = indexnow.collectFromEntries(entries, redirects());
  const urls = collected.urls;
  assert(new Set(urls).size === urls.length, "public URL list still has duplicates");
  const required = [
    "https://bookingmongolia.com/",
    "https://bookingmongolia.com/destinations/arkhangai",
    "https://bookingmongolia.com/tours/horse-riding-tour",
    "https://bookingmongolia.com/tours/naadam-festival-tour",
    "https://bookingmongolia.com/guide/nomadic-culture",
    "https://bookingmongolia.com/winter-tours/khuvsgul-winter-adventure",
    "https://bookingmongolia.com/about-ko",
    "https://bookingmongolia.com/privacy-policy-ja",
    "https://bookingmongolia.com/terms-ko",
  ];
  for (const url of required) assert(urls.includes(url), "missing " + url);
  const blocked = [
    "https://bookingmongolia.com/admin",
    "https://bookingmongolia.com/review",
    "https://bookingmongolia.com/agreement-viewer",
    "https://bookingmongolia.com/travel-agreement",
    "https://bookingmongolia.com/about-ja",
    "https://bookingmongolia.com/tours/naadam-festival",
    "https://bookingmongolia.com/horse-riding-tour.html",
    "https://bookingmongolia.com/tours/gobi-desert-tour.html",
  ];
  for (const url of blocked) assert(!urls.includes(url), "submitted blocked URL " + url);
  for (const url of urls) {
    assert(url.startsWith("https://bookingmongolia.com/"), "URL is outside the site: " + url);
    assert(!url.includes("?") && !url.includes("#") && !url.toLowerCase().endsWith(".html"), "URL is not canonical: " + url);
  }
  console.log("      public canonical URLs: " + urls.length);
});

test("workflow triggers on main and manual dispatch", () => {
  const workflow = read(".github/workflows/indexnow.yml");
  assert(workflow.includes("branches:") && workflow.includes("- main"), "push branch is missing");
  assert(workflow.includes("workflow_dispatch:"), "manual dispatch is missing");
  assert(workflow.includes("*.html") && workflow.includes("**/*.html"), "HTML path filters are missing");
  assert(workflow.includes("node scripts/indexnow.js"), "workflow does not run the IndexNow script");
  assert(!workflow.includes("netlify/functions"), "workflow references Netlify functions");
  assert(!/^\t/m.test(workflow), "workflow contains tabs");

  const push = indexnow.resolveRun(
    { INDEXNOW_EVENT: "push", INDEXNOW_BEFORE: "a".repeat(40), INDEXNOW_SHA: "b".repeat(40) },
    []
  );
  assert(push.scope === "changed" && push.before === "a".repeat(40), "push range was not preserved");
  const manual = indexnow.resolveRun(
    { INDEXNOW_EVENT: "workflow_dispatch", INDEXNOW_SCOPE: "changed" },
    []
  );
  assert(manual.before === "HEAD~1" && manual.after === "HEAD", "manual run did not use the latest commit");
  const backfill = indexnow.resolveRun(
    { INDEXNOW_EVENT: "workflow_dispatch", INDEXNOW_SCOPE: "all-public" },
    []
  );
  assert(backfill.scope === "all-public", "manual all-public scope was ignored");
  const initial = indexnow.resolveRun({ INDEXNOW_EVENT: "push", INDEXNOW_BEFORE: "0".repeat(40) }, []);
  assert(initial.before === null, "initial push was not treated as a full HTML set");
});

test("Netlify functions and netlify.toml are unchanged", () => {
  const diff = execFileSync("git", ["diff", "--", "netlify.toml", "netlify/functions"], {
    cwd: root,
    encoding: "utf8",
  });
  assert(diff === "", "Netlify configuration or functions changed");
  const toml = read("netlify.toml");
  assert(toml.includes('directory = "netlify/functions"'), "functions directory changed");
  assert(toml.includes('node_bundler = "esbuild"'), "functions bundler changed");
  assert(fs.existsSync(path.join(root, "index.html")), "homepage is missing");
  execFileSync(process.execPath, ["--check", path.join(root, "scripts/indexnow.js")], { cwd: root });
});

test("dry run does not print the API key or send a request", () => {
  const key = indexnow.loadKey(root);
  const result = spawnSync(process.execPath, [path.join(root, "scripts/indexnow.js"), "--dry-run"], {
    cwd: root,
    encoding: "utf8",
    env: Object.assign({}, process.env, {
      INDEXNOW_EVENT: "push",
      INDEXNOW_BEFORE: "",
      INDEXNOW_SHA: "HEAD",
      INDEXNOW_SCOPE: "changed",
      GITHUB_ACTIONS: "",
    }),
  });
  const raw = (result.stdout || "") + "\n" + (result.stderr || "");
  const visible = raw
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("::add-mask::"))
    .join("\n");
  const redacted = visible.split(key).join("[redacted]");
  assert(result.status === 0, "dry run exited " + result.status + "\n" + redacted);
  assert(!visible.includes(key), "dry run exposed the API key");
  assert(
    visible.includes("No public canonical URLs to submit.") || visible.includes("Dry run: IndexNow request was not sent."),
    "dry run did not explain that no request was sent"
  );
});

test("workflow YAML parses", () => {
  const workflowPath = path.join(root, ".github/workflows/indexnow.yml");
  const commands = ["python", "python3", "py"];
  let parsed = false;
  let missingParser = true;
  for (const command of commands) {
    const result = spawnSync(
      command,
      [
        "-c",
        "import pathlib,sys\n" +
          "p=pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')\n" +
          "try:\n import yaml\nexcept Exception:\n sys.exit(2)\n" +
          "data=yaml.safe_load(p)\n" +
          "assert isinstance(data, dict)\n" +
          "assert 'jobs' in data\n",
        workflowPath,
      ],
      { encoding: "utf8" }
    );
    const parserOutput = (result.stderr || "") + (result.stdout || "");
    if (result.error && result.error.code === "ENOENT") continue;
    if (result.status === 2) continue;
    if (/was not found|not recognized as an internal or external command/i.test(parserOutput)) continue;
    missingParser = false;
    if (result.status === 0) {
      parsed = true;
      break;
    }
    throw new Error((result.stderr || result.stdout || "YAML parser failed").trim());
  }
  if (parsed) return;
  if (missingParser) {
    console.log("      YAML parser not installed; structural checks already passed");
    return;
  }
  throw new Error("workflow YAML did not parse");
});

async function main() {
  await testAsync("public key URL returns the repository key", async () => {
    const key = indexnow.loadKey(root);
    await indexnow.verifyPublicKey(key);
  });

  console.log(passed + " passed, " + failed + " failed");
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err && err.message ? err.message : err);
  process.exitCode = 1;
});
