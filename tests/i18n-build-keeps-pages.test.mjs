// No run of the translation build, and no pull request, takes a language page away while its English page stays.
//     node --test tests/i18n-build-keeps-pages.test.mjs      (from the repo root)
// Two guards, each run for real on a small made-up site in a temp folder:
//   scripts/i18n/build.mjs    a full build keeps a page it can't rewrite (byte for byte), and stops before writing
//                             anything when a page's English is gone, unless run with --drop
//   scripts/ci/site-check.js  fails on a /<lang>/ page that is on the base branch and gone from dist/ while its English
//                             page is still in dist/ (also under the 2% rule's threshold)
// The build half needs the pipeline's own packages (cd scripts/i18n && npm ci); without them those tests are skipped.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const I18N_SRC = path.join(REPO, "scripts", "i18n");
const havePackages = fs.existsSync(path.join(I18N_SRC, "node_modules", "parse5"));
const node = (cwd, args) => spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
const write = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const read = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");
const page = (title, ...paras) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <link rel="canonical" href="https://recoverystarts.com/x/">
</head>
<body>
  <nav class="nav"><div class="nav-inner">
    <ul class="nav-links">
      <li><a href="/one/">One</a></li>
      <li><a href="/two/">Two</a></li>
    </ul>
  </div></nav>
  <main>
    <h1>${title}</h1>
${paras.map((p) => `    <p>${p}</p>`).join("\n")}
  </main>
</body>
</html>
`;

// a site with two English pages, both fully translated into Spanish and built
function site() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rs-i18n-"));
  fs.mkdirSync(path.join(root, "scripts", "i18n"), { recursive: true });
  for (const f of fs.readdirSync(I18N_SRC)) if (f !== "node_modules" && fs.statSync(path.join(I18N_SRC, f)).isFile()) fs.copyFileSync(path.join(I18N_SRC, f), path.join(root, "scripts", "i18n", f));
  fs.symlinkSync(path.join(I18N_SRC, "node_modules"), path.join(root, "scripts", "i18n", "node_modules"), "junction");
  write(root, "one/index.html", page("Page one", "The first sentence."));
  write(root, "two/index.html", page("Page two", "The second sentence."));
  write(root, "sitemap-en.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://recoverystarts.com/one/</loc>\n  </url>\n  <url>\n    <loc>https://recoverystarts.com/two/</loc>\n  </url>\n</urlset>\n`);
  extract(root);
  translateAll(root);
  const r = build(root);
  assert.equal(r.status, 0, r.stderr);
  return root;
}
const extract = (root) => { const r = node(root, ["scripts/i18n/extract.mjs"]); assert.equal(r.status, 0, r.stderr); };
const build = (root, ...flags) => node(root, ["scripts/i18n/build.mjs", "es", ...flags]);
// every segment that is in the list now gets a Spanish line ("ES …", placeholders kept)
function translateAll(root) {
  const dir = path.join(root, "i18n", "segments"), tr = {};
  for (const f of fs.readdirSync(dir)) if (f !== "pages.json") for (const [id, s] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))) tr[id] = `ES ${s.t}`;
  write(root, "i18n/es/core.json", JSON.stringify(tr, null, 1) + "\n");
}
const done = (root) => fs.rmSync(root, { recursive: true, force: true });

test("build: a full build writes what is translated", { skip: !havePackages && "scripts/i18n/node_modules is missing (cd scripts/i18n && npm ci)" }, () => {
  const root = site();
  try {
    assert.match(read(root, "es/one/index.html"), /ES The first sentence\./);
    assert.match(read(root, "es/two/index.html"), /ES The second sentence\./);
    assert.match(read(root, "one/index.html"), /hreflang="es" href="https:\/\/recoverystarts\.com\/es\/one\/"/);
  } finally { done(root); }
});

test("build: a page whose English moved ahead is kept as it was, and stays linked", { skip: !havePackages && "scripts/i18n/node_modules is missing" }, () => {
  const root = site();
  try {
    const before = read(root, "es/two/index.html");
    // the English of page two gains a sentence nobody has translated; page one gains one that is translated
    write(root, "two/index.html", page("Page two", "The second sentence.", "A new sentence with no Spanish yet."));
    write(root, "one/index.html", page("Page one", "The first sentence.", "Another translated sentence."));
    extract(root);
    const tr = JSON.parse(read(root, "i18n/es/core.json"));
    const segs = Object.assign({}, ...fs.readdirSync(path.join(root, "i18n", "segments")).filter((f) => f !== "pages.json").map((f) => JSON.parse(read(root, `i18n/segments/${f}`))));
    for (const [id, s] of Object.entries(segs)) if (s.t === "Another translated sentence.") tr[id] = "ES Another translated sentence.";
    write(root, "i18n/es/core.json", JSON.stringify(tr, null, 1) + "\n");

    const r = build(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /1 page\(s\) kept as they were/);
    assert.match(r.stdout, /\/es\/two\/index\.html\s+\(1 untranslated\)/);
    // kept: byte for byte
    assert.equal(read(root, "es/two/index.html"), before);
    // the page that could be written was written, and still links to the kept page in Spanish
    const one = read(root, "es/one/index.html");
    assert.match(one, /ES Another translated sentence\./);
    assert.match(one, /href="\/es\/two\/"/);
    // the English page keeps its hreflang and menu link to the kept page; the sitemap keeps it
    const enTwo = read(root, "two/index.html");
    assert.match(enTwo, /hreflang="es" href="https:\/\/recoverystarts\.com\/es\/two\/"/);
    assert.match(enTwo, /<a href="\/es\/two\/" data-hl="es"/);
    assert.match(read(root, "sitemap-es.xml"), /<loc>https:\/\/recoverystarts\.com\/es\/two\/<\/loc>/);
  } finally { done(root); }
});

test("build: a page whose English is gone stops the run until --drop", { skip: !havePackages && "scripts/i18n/node_modules is missing" }, () => {
  const root = site();
  try {
    const oneBefore = read(root, "es/one/index.html");
    fs.rmSync(path.join(root, "two"), { recursive: true });
    write(root, "one/index.html", page("Page one, renamed", "The first sentence."));
    extract(root);
    translateAll(root);

    // no flag: the page is named, nothing is written, nothing is removed
    const stopped = build(root);
    assert.equal(stopped.status, 1);
    assert.match(stopped.stderr, /1 page\(s\) in \/es\/ have no English page any more/);
    assert.match(stopped.stderr, /\/es\/two\/index\.html/);
    assert.match(stopped.stderr, /nothing written/);
    assert.ok(fs.existsSync(path.join(root, "es", "two", "index.html")));
    assert.equal(read(root, "es/one/index.html"), oneBefore);

    // --only never removes a page, and says so
    const scoped = build(root, "--only", "two/");
    assert.equal(scoped.status, 0, scoped.stderr);
    assert.match(scoped.stderr, /left in place/);
    assert.ok(fs.existsSync(path.join(root, "es", "two", "index.html")));

    // --drop: the page and its empty folder go, and the run says which
    const dropped = build(root, "--drop");
    assert.equal(dropped.status, 0, dropped.stderr);
    assert.match(dropped.stdout, /removed \(--drop\):\s+\/es\/two\/index\.html/);
    assert.ok(!fs.existsSync(path.join(root, "es", "two")));
    assert.match(read(root, "es/one/index.html"), /ES Page one, renamed/);
  } finally { done(root); }
});

// site-check.js on a temp git repo: `n` English pages, each with a copy in every language, committed; then dist/ built
// from an edited working tree
const CHECK_LANGS = ["de", "es", "fa", "fr", "hi", "ja", "nl", "pl", "pt", "ru", "sv", "ar", "tr", "he"];
function repo(n) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rs-check-"));
  write(root, "scripts/ci/site-check.js", fs.readFileSync(path.join(REPO, "scripts", "ci", "site-check.js"), "utf8"));
  for (let i = 0; i < n; i++) {
    write(root, `p${i}/index.html`, "<html><body>en</body></html>\n");
    for (const l of CHECK_LANGS) write(root, `${l}/p${i}/index.html`, `<html><body>${l}</body></html>\n`);
  }
  const git = (...a) => execFileSync("git", ["-C", root, "-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "core.autocrlf=false", ...a], { stdio: "pipe" });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  return root;
}
function check(root) {
  const dist = path.join(root, "dist");
  fs.rmSync(dist, { recursive: true, force: true });
  for (const e of fs.readdirSync(root)) if (![".git", "scripts", "dist"].includes(e)) fs.cpSync(path.join(root, e), path.join(dist, e), { recursive: true });
  return node(root, ["scripts/ci/site-check.js", "--base", "HEAD", "--only", "langs"]);
}

test("site-check: one language page gone while its English stays fails, under the 2% threshold too", () => {
  const root = repo(100);
  try {
    assert.equal(check(root).status, 0);
    fs.rmSync(path.join(root, "es", "p7"), { recursive: true }); // 1 of 100: the 2% rule alone lets this through
    const r = check(root);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /es: 1 page\(s\) on HEAD are gone though their English page is still here: es\/p7\/index\.html/);
    assert.doesNotMatch(r.stdout, /more than 2% gone/);
  } finally { done(root); }
});

test("site-check: a language page that goes together with its English page passes", () => {
  const root = repo(100);
  try {
    fs.rmSync(path.join(root, "es", "p7"), { recursive: true });
    fs.rmSync(path.join(root, "p7"), { recursive: true });
    const r = check(root);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /dropped while their English stays: 0/);
  } finally { done(root); }
});
