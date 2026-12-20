/**
 * Parses every browser script and inline <script> block without running it.
 * One syntax error stops a whole file, so a single bad character can blank
 * every listing that file renders.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const tracked = execSync("git ls-files", { cwd: root }).toString().trim().split("\n");

let failed = 0;

function check(label, source) {
  try {
    new vm.Script(source, { filename: label });
  } catch (err) {
    failed += 1;
    console.error("FAIL  " + label + ": " + err.message);
  }
}

tracked
  .filter((f) => /^(js|data)\/.*\.js$/.test(f) || f === "common.js")
  .forEach((f) => check(f, fs.readFileSync(path.join(root, f), "utf8")));

tracked
  .filter((f) => f.endsWith(".html"))
  .forEach((f) => {
    const html = fs.readFileSync(path.join(root, f), "utf8");
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
    let m;
    let n = 0;
    while ((m = re.exec(html))) {
      n += 1;
      const attrs = m[1] || "";
      if (/\bsrc=/i.test(attrs)) continue;
      if (/type=["']?(module|application\/ld\+json|application\/json|text\/template|importmap)/i.test(attrs)) continue;
      check(f + " inline script #" + n, m[2]);
    }
  });

if (failed) {
  console.error(failed + " script(s) failed to parse");
  process.exit(1);
}
console.log("ok  all browser scripts parse");
