#!/usr/bin/env node
/**
 * brand.js — run by pages-dist.sh on dist/, before own-domain.js. This repo started as a copy of recoverystarts-site;
 * its pages carry that site's name and its meeting links. Here the site is 12 Step Reflections, the readings site;
 * the meeting finder is recoverystarts.com. The sources keep the old words so the translation pipeline's segment ids
 * (i18n/) stay the same; this step changes them in the build.
 *
 *   node scripts/brand.js dist
 *
 *  - "Recovery Starts" → "12 Step Reflections" in every .html, .xml, .txt, .json and .webmanifest file: the header
 *    brand, title suffixes, og:site_name, application-name, structured data, the footer, the pages' own notes.
 *    "RecoveryStarts.com" in the footer's copyright line → "12StepReflections.com".
 *  - In the right-to-left languages (ar, fa, he) the name sits between invisible left-to-right isolate marks
 *    (U+2066 … U+2069), so it reads "12 Step Reflections" and not "Step Reflections 12".
 *  - The top menu loses Meetings Map, Online Meetings and Add a Meeting, in every language.
 */
const fs = require("fs");
const path = require("path");

const NAME = "12 Step Reflections";
const RTL = /(?:^|[\\/])(?:ar|fa|he)[\\/]/;
const MENU_ITEMS = [
  /\s*<li><a [^>]*class="nav-cta nav-cta-(?:map|online)"[^>]*>[^<]*<\/a><\/li>/g,
  /\s*<li class="nav-group-start nav-util"><a [^>]*class="nav-add-meeting"[^>]*>[^<]*<\/a><\/li>/g,
];

function rebrand(text, file) {
  let out = text
    .replace(/((?:&copy;|©)\s*\S+\s+)RecoveryStarts\.com/g, "$1" + "12StepReflections.com")
    .replace(/Recovery Starts/g, NAME);
  if (RTL.test(file)) out = out.replace(/(?<!\u2066)12 Step Reflections/g, "\u2066" + NAME + "\u2069");
  if (/\.html?$/.test(file)) {
    for (const re of MENU_ITEMS) out = out.replace(re, "");
    // the menu's first item no longer follows the meeting pills: no divider before it
    out = out.replace(/(<ul class="nav-links" id="nav-menu">\s*<li class="has-sub) nav-group-start"/, '$1"');
  }
  return out;
}

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error("usage: node scripts/brand.js <dir>"); process.exit(1); }
  let changed = 0;
  for (const f of walk(dir)) {
    if (!/\.(html?|xml|txt|json|webmanifest)$/.test(f)) continue;
    const before = fs.readFileSync(f, "utf8"), after = rebrand(before, f);
    if (after !== before) { fs.writeFileSync(f, after); changed++; }
  }
  const html = walk(dir).filter((f) => /\.html?$/.test(f));
  const named = html.filter((f) => /Recovery Starts/.test(fs.readFileSync(f, "utf8"))).length;
  const menu = html.filter((f) => /nav-cta-map|nav-cta-online|nav-add-meeting/.test(fs.readFileSync(f, "utf8"))).length;
  console.log(`brand: ${changed} file(s) now say ${NAME}; ${named} page(s) still say Recovery Starts; ${menu} page(s) still carry a meeting item in the menu`);
  if (named || menu) process.exit(1);
}

module.exports = { NAME, rebrand };
