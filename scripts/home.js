#!/usr/bin/env node
/**
 * home.js — run by pages-dist.sh on dist/, before brand.js. The home page in every language leads with the readings:
 * the hero's buttons are Today's Reading and the Big Book page by page (beside the search engine and Recovery
 * Einstein); the meeting buttons and "Know a meeting we're missing?" become one line, "Looking for a meeting?
 * → recoverystarts.com"; the doors are Daily Reading, the Big Book, the 12 Steps, the Traditions, the Concepts and
 * AA Questions; the walkthrough video sits below the library. Words per language: scripts/home-strings.json.
 * The sources keep the old home page so the translation pipeline's segment ids (i18n/) stay the same.
 *
 *   node scripts/home.js dist
 */
const fs = require("fs");
const path = require("path");

const STRINGS = require("./home-strings.json");
const ICON = {
  bb: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z" />\n              <path d="M4 19a2 2 0 012-2h13" />',
  tr: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />\n              <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />',
  co: '<circle cx="12" cy="5" r="2" />\n              <circle cx="5" cy="19" r="2" />\n              <circle cx="19" cy="19" r="2" />\n              <path d="M12 7v5M12 12l-6 5M12 12l6 5" />',
  qa: '<circle cx="12" cy="12" r="9" />\n              <path d="M9.5 9a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.5M12 17h.01" />',
};
const door = (href, key, [t, d, g]) => `<a class="door-card" href="${href}">
          <div class="door-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              ${ICON[key]}
            </svg>
          </div>
          <h3>${t}</h3>
          <p>${d}</p>
          <span class="door-go">${g}</span>
        </a>`;

// replace exactly one match, or stop the build
function one(s, re, fn, what) {
  const n = (s.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) || []).length;
  if (n !== 1) throw new Error(`home: ${what}: ${n} matches`);
  return s.replace(re, fn);
}

function home(s, lang) {
  const t = STRINGS[lang];
  const nav = s.match(/<ul class="nav-links"[\s\S]*?<\/ul>\s*<details/)[0];
  const href = (suffix) => {
    const m = nav.match(new RegExp(`<a href="((?:/[a-z]{2})?/${suffix})"`));
    if (!m) throw new Error(`home: ${lang}: no menu link to ${suffix}`);
    return m[1];
  };
  const H = { today: href("daily-reflection/today/"), pages: href("big-book/pages/"), tr: href("12-traditions/"),
    co: href("12-concepts/"), qa: href("aa-questions/") };
  const arrow = ["ar", "fa", "he"].includes(lang) ? "←" : "→";
  const attr = (name) => new RegExp(`(<meta ${name} content=")[^"]*`);

  s = one(s, /<title>[\s\S]*?<\/title>/, () => `<title>${t.title}</title>`, "title");
  s = one(s, attr('name="description"'), (_, a) => a + t.desc, "description");
  s = one(s, attr('property="og:title"'), (_, a) => a + t.og_title, "og:title");
  s = one(s, attr('property="og:image:alt"'), (_, a) => a + t.og_alt, "og:image:alt");
  s = one(s, /"alternateName":\["RecoveryStarts","RecoveryStarts\.com","Recovery Starts Project"\]/,
    () => '"alternateName":["12StepReflections","12StepReflections.com"]', "organization alternateName");
  s = one(s, /"alternateName":"RecoveryStarts\.com"/, () => '"alternateName":"12StepReflections.com"', "website alternateName");
  s = one(s, /"description":"An independent recovery awareness project: [^"]*"/, () => '"description":"An independent recovery awareness project: free daily readings, the Big Book page by page, the Twelve Steps, Traditions and Concepts, and Recovery Einstein - an AI Big Book companion. Not affiliated with any fellowship."', "organization description");
  s = one(s, /"description":"Free recovery meeting directory, [^"]*"/, () => '"description":"Free daily readings, the Big Book page by page, the Twelve Steps, Traditions and Concepts, and Recovery Einstein - an AI Big Book companion."', "website description");
  s = one(s, /"The Twelve Traditions","recovery meetings","addiction recovery"\]/, () => '"The Twelve Traditions","The Twelve Concepts"]', "knowsAbout");

  s = one(s, /(<p class="lede">\s*)[\s\S]*?(\s*<\/p>)/, (_, a, b) => a + t.lede + b, "lede");
  s = one(s, /<a class="btn btn-violet" href="[^"]*">[^<]*<\/a>/, () => `<a class="btn btn-violet" href="${H.today}">${t.btn1}</a>`, "first button");
  s = one(s, /<a class="btn btn-online" href="[^"]*">[^<]*<\/a>/, () => `<a class="btn btn-online" href="${H.pages}">${t.btn2}</a>`, "second button");
  s = one(s, /<p class="hero-add-meeting">[\s\S]*?<\/p>/, () => `<p class="hero-add-meeting">\n          ${t.meet} <a class="finder-link" href="https://recoverystarts.com/">${arrow} recoverystarts.com</a>\n        </p>`, "meeting line");

  // doors: Daily Reading, Big Book, 12 Steps, Traditions, Concepts, Questions
  const grid = s.match(/(<div class="door-grid">)([\s\S]*?)(\n {6}<\/div>\n {4}<\/section>)/);
  if (!grid) throw new Error(`home: ${lang}: no door grid`);
  const cards = grid[2].match(/<a class="door-card"[\s\S]*?<\/a>/g);
  const steps = cards.filter((c) => c.includes("12-steps/")), daily = cards.filter((c) => c.includes("daily-reflection/today/"));
  if (steps.length !== 1 || daily.length !== 1) throw new Error(`home: ${lang}: steps/daily doors not found`);
  const doors = [daily[0], door(H.pages, "bb", t.bb), steps[0], door(H.tr, "tr", t.tr), door(H.co, "co", t.co), door(H.qa, "qa", t.qa)];
  s = s.slice(0, grid.index) + '<div class="door-grid door-grid-six">\n        ' + doors.join("\n        ") + s.slice(grid.index + grid[1].length + grid[2].length);
  s = one(s, /(<section class="section" id="doors">\s*<div class="section-head">\s*<p class="eyebrow">[^<]*<\/p>\s*<h2>)[^<]*/, (_, a) => a + t.h2, "doors heading");

  // the walkthrough video moves below the library: the page leads with the readings
  const demo = s.match(/\n {4}<section class="section" id="demo">[\s\S]*?<\/section>\n/);
  s = s.slice(0, demo.index) + s.slice(demo.index + demo[0].length);
  const lib = s.match(/<section class="section" id="library">[\s\S]*?<\/section>\n/);
  const at = lib.index + lib[0].length;
  s = s.slice(0, at) + demo[0].slice(1) + s.slice(at);

  // six doors sit three to a row on a wide screen
  s = one(s, /(<style>\.footer\{position:relative;z-index:1\}<\/style>)/, (_, a) => a + '<style>@media (min-width:960px){.door-grid-six{grid-template-columns:repeat(3,1fr)}}</style>', "footer style");
  return s;
}

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error("usage: node scripts/home.js <dir>"); process.exit(1); }
  for (const lang of Object.keys(STRINGS)) {
    const f = path.join(dir, lang === "en" ? "" : lang, "index.html");
    fs.writeFileSync(f, home(fs.readFileSync(f, "utf8"), lang));
  }
  console.log(`home: ${Object.keys(STRINGS).length} home pages lead with the readings`);
}

module.exports = { home };
