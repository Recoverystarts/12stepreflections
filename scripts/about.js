#!/usr/bin/env node
/**
 * about.js — run by pages-dist.sh on dist/, before brand.js. The About page in every language describes the readings
 * site: the meeting-directory paragraph becomes a paragraph about the free readings (scripts/about-strings.json) and
 * one line, "Looking for a meeting? → recoverystarts.com" (the home page's words, scripts/home-strings.json); the
 * "9 Fellowships Listed" card goes; the share-image text and the structured data no longer mention meetings.
 * The sources keep the old page so the translation pipeline's segment ids (i18n/) stay the same.
 *
 *   node scripts/about.js dist
 */
const fs = require("fs");
const path = require("path");

const ABOUT = require("./about-strings.json");
const HOME = require("./home-strings.json");

function one(s, re, fn, what) {
  const n = (s.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) || []).length;
  if (n !== 1) throw new Error(`about: ${what}: ${n} matches`);
  return s.replace(re, fn);
}

function about(s, lang) {
  const arrow = ["ar", "fa", "he"].includes(lang) ? "←" : "→";
  s = one(s, /<p>[^<]*<\/p>(?=\s*<p><strong style="color: var\(--gold\);">Addict2Influencer)/,
    () => `<p>${ABOUT[lang]}</p>\n            <p>${HOME[lang].meet} <a class="finder-link" href="https://recoverystarts.com/">${arrow} recoverystarts.com</a></p>`,
    `${lang}: meeting paragraph`);
  s = one(s, /\s*<div class="stat-card">\s*<div class="stat-number">[9۹९]<\/div>\s*<div class="stat-label">[^<]*<\/div>\s*<\/div>/,
    () => "", `${lang}: fellowships card`);
  s = one(s, /(<meta property="og:image:alt" content=")[^"]*/, (_, a) => a + HOME[lang].og_alt, `${lang}: og:image:alt`);
  s = one(s, /"description": "Independent recovery awareness project providing free meeting directories and Recovery Einstein AI Big Book companion\."/,
    () => '"description": "Independent recovery awareness project: free daily readings, the Big Book page by page, the Twelve Steps, Traditions and Concepts, and Recovery Einstein - an AI Big Book companion."',
    `${lang}: structured data`);
  return s;
}

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error("usage: node scripts/about.js <dir>"); process.exit(1); }
  for (const lang of Object.keys(ABOUT)) {
    const f = path.join(dir, lang === "en" ? "" : lang, "about", "index.html");
    fs.writeFileSync(f, about(fs.readFileSync(f, "utf8"), lang));
  }
  console.log(`about: ${Object.keys(ABOUT).length} About pages describe the readings site`);
}

module.exports = { about };
