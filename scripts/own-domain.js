#!/usr/bin/env node
/**
 * own-domain.js — run by pages-dist.sh on dist/. This repo started as a copy of recoverystarts-site, so its pages
 * name recoverystarts.com. Here every page names 12stepreflections.com as its main address; the meeting finder stays
 * at recoverystarts.com.
 *
 *   node scripts/own-domain.js dist
 *
 *  - https://recoverystarts.com/… (and www.) → https://12stepreflections.com/… in every .html, .xml and .txt file:
 *    canonical, og:url, hreflang alternates, structured data, sitemaps, llms.txt, links. A meeting-finder address
 *    (MEETING_FINDER below) keeps recoverystarts.com, and a relative link to one (href="/meetings/…") becomes an
 *    absolute recoverystarts.com link.
 *  - The meeting-finder pages leave dist/ (_redirects sends those addresses to recoverystarts.com).
 *  - Sitemaps keep only 12stepreflections.com addresses; robots.txt names only this domain's sitemaps.
 *  - read.recoverystarts.com and app.recoverystarts.com are other services and are left as they are, and so is a link
 *    marked class="finder-link" to the meeting finder's home page.
 */
const fs = require("fs");
const path = require("path");

const HOST = "https://12stepreflections.com";
const FINDER = "https://recoverystarts.com";
const LANGS = ["ar", "de", "es", "fa", "fr", "he", "hi", "ja", "nl", "pl", "pt", "ru", "sv", "tr"];
// the meeting finder's addresses, with or without /<lang>/: its pages here, and the Workers' routes on recoverystarts.com
const MEETING_FINDER = ["meetings", "maps", "add-meeting", "online", "family", "substances", "behaviors", "balance",
  "sitemap-meetings.xml", "sitemaps", "api/meeting-info"];
const LANG = `(?:(?:${LANGS.join("|")})/)?`;
const END = `(?=[/"'\\s<?#)\\]]|$)`;
const FINDER_PATH = new RegExp(`^/${LANG}(?:${MEETING_FINDER.join("|")})${END}`);
const ABSOLUTE = /https?:\/\/(?:www\.)?recoverystarts\.com(?=[/"'\s<?#)\]]|$)(\/[^"'\s<>)\]]*)?/g;
const RELATIVE_FINDER = new RegExp(`(href=["'])(/${LANG}(?:${MEETING_FINDER.join("|")})${END}[^"']*)`, "g");
const OTHER_SITEMAP_URL = /\s*<(url|sitemap)>\s*<loc>https?:\/\/(?:www\.)?recoverystarts\.com[\s\S]*?<\/\1>/g;
// recoverystarts.com sends /maps/ to its home page and /maps/online/ to /#online (its _redirects), so links go there
// in one step
const finderUrl = (p) =>
  /^\/maps\/?$/.test(p) ? FINDER + "/" : /^\/maps\/online\/?$/.test(p) ? FINDER + "/#online" : FINDER + p;

// a link marked class="finder-link" (the home page's "Looking for a meeting?") names the meeting finder's own home page
const FINDER_LINK = /<a class="finder-link" href="https?:\/\/(?:www\.)?recoverystarts\.com\/?"/g;

function rewrite(text, file) {
  const kept = [];
  let out = text.replace(FINDER_LINK, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  out = out.replace(ABSOLUTE, (m, p = "") => (FINDER_PATH.test(p) ? finderUrl(p) : HOST + p));
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  if (/\.html?$/.test(file)) out = out.replace(RELATIVE_FINDER, (_, a, p) => a + finderUrl(p));
  if (/sitemap[^/]*\.xml$/.test(file)) out = out.replace(OTHER_SITEMAP_URL, "").replace(/reading page on recoverystarts\.com/g, "reading page on 12stepreflections.com");
  if (path.basename(file) === "robots.txt") out = out.replace(/^Sitemap: https?:\/\/(?:www\.)?recoverystarts\.com\S*\r?\n/gm, "");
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
  if (!dir || !fs.existsSync(dir)) { console.error("usage: node scripts/own-domain.js <dir>"); process.exit(1); }
  let removed = 0;
  for (const l of ["", ...LANGS]) for (const f of ["meetings", "maps", "add-meeting"]) {
    const p = path.join(dir, l, f);
    if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); removed++; }
  }
  let changed = 0;
  for (const f of walk(dir)) {
    if (!/\.(html?|xml|txt)$/.test(f)) continue;
    const before = fs.readFileSync(f, "utf8"), after = rewrite(before, f);
    if (after !== before) { fs.writeFileSync(f, after); changed++; }
  }
  const left = walk(dir).filter((f) => /\.(html?|xml)$/.test(f)).filter((f) => {
    const t = fs.readFileSync(f, "utf8");
    return /<link rel="canonical" href="https?:\/\/(?:www\.)?recoverystarts\.com/.test(t) || /<meta property="og:url" content="https?:\/\/(?:www\.)?recoverystarts\.com/.test(t);
  });
  console.log(`own-domain: ${removed} meeting-finder folder(s) removed, ${changed} file(s) now name ${HOST}, ${left.length} still name recoverystarts.com as canonical or og:url`);
  if (left.length) { console.error("own-domain: canonical/og:url still on recoverystarts.com: " + left.slice(0, 5).join(", ")); process.exit(1); }
}

module.exports = { HOST, FINDER, rewrite };
