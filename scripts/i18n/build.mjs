// build.mjs — write /<lang>/… copies of every page whose text is fully translated.
// node scripts/i18n/build.mjs <lang> [--only <path-prefix>,…] [--drop]
// Each English page's segments (lib.mjs segmentsOf) are swapped for their translations in i18n/<lang>/*.json; a page
// with any segment missing is not written. The copy gets <html lang dir>, its own canonical, hreflang alternates,
// og:locale and og:url, and links to pages that exist in the same language point there.
//
// No run takes a page away by itself. A page already in /<lang>/ that this run can't write (its English has segments
// with no translation yet) is KEPT: the file stays byte for byte as it is, the English page keeps its 🌐 and hreflang
// link to it, pages written in this run link to it, and the sitemaps and llms.txt (read from disk) keep it. Its own 🌐
// and hreflang lines are restamp.mjs's to refresh, as they are for every page a run doesn't write.
// The one page a run may remove is one whose English page no longer exists. A full build lists those and stops, before
// writing anything, unless it is run with --drop; with --drop it removes them and says which.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT, I18N, LANGS, tagOf, segmentsOf, idOf, translations, readJson, fromTemplate, localizeFace } from "./lib.mjs";
import { stampGlobe } from "./globe.mjs";
import { writeSitemaps } from "./sitemap.mjs";
import { rtlPage } from "./rtl.mjs";

const lang = process.argv[2];
if (!lang || !LANGS[lang] || lang === "en") { console.error(`usage: build.mjs <${Object.keys(LANGS).filter((x) => x !== "en").join("|")}> [--only prefix,…] [--drop]`); process.exit(2); }
const only = (() => { const i = process.argv.indexOf("--only"); return i > 0 ? process.argv[i + 1].split(",").map((s) => s.replace(/^\//, "")) : null; })();
// --drop: remove the pages of this language whose English page no longer exists (the only pages a run removes)
const DROP = process.argv.includes("--drop");
const SITE = "https://recoverystarts.com";
const OG = { es: "es_LA", pt: "pt_BR", fr: "fr_CA", de: "de_DE", fa: "fa_IR", pl: "pl_PL", sv: "sv_SE", nl: "nl_NL", hi: "hi_IN", ja: "ja_JP", ru: "ru_RU", ar: "ar_AR", tr: "tr_TR", he: "he_IL", en: "en_US" };

// a language whose script needs its own type: a sheet loaded after /style.css on its pages
const LANG_CSS = { hi: "style.hi.css", ja: "style.ja.css", ru: "style.ru.css", he: "style.he.css" };
// the home page preloads its headline's font; Persian, Arabic, Russian and Hebrew h1s are drawn in Vazirmatn, Literata
// or Frank Ruhl Libre, so those pages preload that font instead of Fraunces
const H1_FONT = { fa: "vazirmatn-arabic.woff2", ru: "literata-cyrillic.woff2", ar: "vazirmatn-arabic.woff2", he: "frank-ruhl-libre-hebrew.woff2" };
const langCss = LANG_CSS[lang] ? `/${LANG_CSS[lang]}?v=${crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT, LANG_CSS[lang]))).digest("hex").slice(0, 10)}` : null;
// "our translation" note: languages where A.A.'s own wording isn't online for some fixed texts (Steps, Traditions,
// Concepts, prayers, Big Book quotes) translate those themselves and say so under the h1, with a link to the English
// page. The words are the language's core id <lang>_ours_note; false here takes the note off every page.
const OURS_NOTE = { hi: true, ja: true, ru: true, ar: true, tr: true, he: true };
const OURS_SKIP = /^(?:404\.html|about\/|add-meeting\/|download\/|maps\/|meetings\/)/;
const pageIds = readJson(path.join(I18N, "segments", "pages.json"), null);
if (!pageIds) { console.error("run extract.mjs first"); process.exit(2); }
const tr = translations(lang);
// a page path → its URL path, and back
const urlOf = (rel) => "/" + rel.replace(/(^|\/)index\.html$/, "$1");
const relOf = (url) => { const u = url.replace(/[?#].*$/, ""); if (!u.startsWith("/")) return null; const r = u.slice(1); return r === "" ? "index.html" : r.endsWith("/") ? r + "index.html" : r.endsWith(".html") ? r : r + "/index.html"; };

// which pages this language can have, and which every other built language already has (for hreflang)
const ready = new Set(Object.entries(pageIds).filter(([rel, ids]) => ids.every((id) => tr[id] != null)).map(([rel]) => rel));
// a section's "today" page only forwards the reader to that day's reading in the same language. While the section's
// hub isn't in this language (not translated, and not on disk from an earlier build), the page isn't written: the
// menu's Today link then stays on the English page, which forwards to the English reading.
for (const rel of [...ready]) { const m = rel.endsWith("/today/index.html") ? [rel, rel.slice(0, -"/today/index.html".length)] : null; if (m &&!ready.has(`${m[1]}/index.html`) && !fs.existsSync(path.join(ROOT, lang, m[1], "index.html"))) ready.delete(rel); }
const other = {};
// which pages each OTHER language has: the ones built on disk, so older live pages stay linked when the English moves
// ahead of a language
for (const l of Object.keys(LANGS)) if (l !== "en" && l !== lang) other[l] = new Set(Object.keys(pageIds).filter((r) => fs.existsSync(path.join(ROOT, l, r))));

// a JSON data string → its translation, or null. A string holding HTML (a badge) gets the translation's HTML; a text string
// (a title, a body with *emphasis*, which the page's script escapes itself) gets text, or null if tags would be left in it.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m);
function dataText(v) {
  if (!/\p{L}/u.test(v)) return null;
  if (tr[idOf(v)] != null) {
    const t = fromTemplate(tr[idOf(v)], v);
    if (/<[a-z/]/i.test(v)) return t;
    const x = unent(t);
    return /<[a-z/]/i.test(x) ? null : x;
  }
  const em = v.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  if (em !== v && tr[idOf(em)] != null) {
    const x = unent(fromTemplate(tr[idOf(em)], em).replace(/<em>([\s\S]*?)<\/em>/g, "*$1*"));
    return /<[a-z/]/i.test(x) ? null : x;
  }
  return null;
}

// the phrasebook for script-written words, if the language has one (i18n/<lang>/_phrases.json — not a segment file)
const ph = readJson(path.join(I18N, lang, "_phrases.json"), null);
const book = ph ? JSON.stringify({ p: ph.p, r: ph.r ?? [], skip: ph.skip ?? "" }).replace(/</g, "\\u003c") : null;
const outDir = path.join(ROOT, lang);
// What is in /<lang>/ now, before anything is written.
const onDisk = [];
(function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith(".html")) onDisk.push(path.relative(outDir, p).split(path.sep).join("/"));
  }
})(outDir);
const inScope = (rel) => !only || only.some((p) => rel.startsWith(p));
// kept: on disk, its English page exists, and this run can't write it whole → it stays exactly as it is
const kept = new Set(onDisk.filter((rel) => pageIds[rel] && !ready.has(rel)));
// gone: on disk, and its English page no longer exists → the only pages a run removes, and only with --drop
const gone = onDisk.filter((rel) => !pageIds[rel] && inScope(rel)).sort();
if (gone.length) {
  const say = DROP ? console.log : console.error;
  say(`${lang}: ${gone.length} page(s) in /${lang}/ have no English page any more (not in i18n/segments/pages.json)${DROP ? ", removed (--drop):" : ":"}`);
  for (const rel of gone) say(`  /${lang}/${rel}`);
  if (DROP) {
    for (const rel of gone) {
      fs.rmSync(path.join(outDir, rel));
      // …and the folders that held nothing else
      for (let d = path.dirname(path.join(outDir, rel)); d !== outDir && fs.readdirSync(d).length === 0; d = path.dirname(d)) fs.rmdirSync(d);
    }
  } else if (!only) {
    console.error(`${lang}: nothing written. A build removes a page only when told to: run again with --drop to remove the page(s) above,\n  or put the English page back and run extract.mjs.`);
    process.exit(1);
  } else console.error(`${lang}: left in place (--only removes nothing; a run with --drop removes them).`);
}
const L = LANGS[lang];
let built = 0;
const globes = new Map();
for (const rel of Object.keys(pageIds)) {
  if (!ready.has(rel)) continue;
  if (only && !only.some((p) => rel.startsWith(p))) continue;
  let html = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const segs = segmentsOf(html);
  // an attribute's translation is escaped once; one that already holds entities is decoded first, so it isn't
  // escaped twice into &amp;quot;
  const escAttr = (t) => unent(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const want = (s) => { const t = tr[idOf(s.en)]; if (t == null) throw new Error(`${rel}: segment ${idOf(s.en)} has no ${lang} (extract is out of date — run extract.mjs)`); return t; };
  // an attribute inside an html segment (a link's aria-label in a sentence) is translated as part of that segment: its
  // translated value goes into the segment's English tags before the segment is swapped, so the two never overlap
  const within = (a, h) => a !== h && a.kind === "attr" && h.kind === "html" && a.start >= h.start && a.end <= h.end;
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i], t = want(s);
    if (segs.some((h) => within(s, h))) continue;
    let en = s.en;
    if (s.kind === "html") for (const a of segs.filter((a) => within(a, s)).sort((x, y) => y.start - x.start)) en = en.slice(0, a.start - s.start) + escAttr(want(a)) + en.slice(a.end - s.start);
    html = html.slice(0, s.start) + (s.kind === "attr" ? escAttr(t) : fromTemplate(t, en)) + html.slice(s.end);
  }
  // a page's JSON data (<script type="application/json">, e.g. the Daily Tradition hub's readings, which its script draws
  // over the server-rendered one): a string whose English is a segment translated elsewhere takes that translation, so the
  // script draws it in this language too. A string with no translation stays English.
  html = html.replace(/(<script\b[^>]*\btype="application\/json"[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
    let data; try { data = JSON.parse(body); } catch { return m; }
    let n = 0;
    const walk = (v) => Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : typeof v === "string" ? ((t) => (t == null ? v : (n++, t)))(dataText(v)) : v;
    const out = walk(data);
    return n ? open + JSON.stringify(out).replace(/<\//g, "<\\/") + close : m;
  });
  // links to pages that exist in this language: the ones this build can write, and the kept ones (built earlier; their
  // English has moved ahead since, but the language's page is still there and live)
  // …and the meeting maps (the same origin, each with its own language switch: ?hl=<lang>): the main map under /meetings/
  // and /online/, and the family, substance, behaviors and balance maps under /family/, /substances/, /behaviors/ and
  // /balance/
  html = html.replace(/(\shref=")(\/[^"]*)"/g, (m, a, url) => {
    const r = relOf(url);
    if (r && (ready.has(r) || kept.has(r))) return `${a}/${lang}${url}"`;
    if (/^\/(meetings|online|family|substances|behaviors|balance)(\/|$)/.test(url) && !/[?&]hl=/.test(url)) { const [p, h = ""] = url.split("#"); return `${a}${p}${p.includes("?") ? "&amp;" : "?"}hl=${lang}${h ? "#" + h : ""}"`; }
    return m;
  });
  // "our translation" note, under the page's h1 (its link goes to the English page, so it's put in after the links above)
  if (OURS_NOTE[lang] && !OURS_SKIP.test(rel)) {
    const note = tr[`${lang}_ours_note`];
    if (!note) throw new Error(`OURS_NOTE.${lang} is on but i18n/${lang}/core.json has no ${lang}_ours_note`);
    const p = `<p class="rs-ours" role="note">${fromTemplate(note, `<a href="${urlOf(rel)}" hreflang="en">English</a>`)}</p>`;
    // the home page's only quote is the p. 417 card in its hero: the note goes in the card, under the quote
    if (rel === "index.html") html = html.replace(/(<div class="book-body">[\s\S]*?<\/p>\s*<p>[\s\S]*?<\/p>)/, (m) => `${m}\n              ${p}`);
    else html = html.replace(/<\/h1>/i, () => `</h1>\n      ${p}`);
  }
  if (H1_FONT[lang]) html = html.replace(/(<link rel="preload" as="font" type="font\/woff2" href=")\/assets\/fonts\/fraunces-latin\.woff2(" crossorigin>)(<!--[^>]*-->)?/, (m, a, b) => `${a}/assets/fonts/${H1_FONT[lang]}${b}<!-- the headline's font, fetched with the stylesheet so the h1 paints once -->`);
  if (langCss) html = html.replace(/(<link rel="stylesheet" href="\/style\.css[^"]*">)/i, (m) => `${m}\n  <link rel="stylesheet" href="${langCss}">`);
  // the head: language, direction, canonical, alternates, og
  const url = `${SITE}/${lang}${urlOf(rel)}`;
  html = html.replace(/<html\b[^>]*>/i, `<html lang="${tagOf(lang)}"${L.dir === "rtl" ? ' dir="rtl"' : ""}>`);
  html = html.replace(/^[ \t]*<link rel="(?:canonical|alternate)"[^>]*>[ \t]*\r?\n/gim, "").replace(/<link rel="(?:canonical|alternate)"[^>]*>/gi, "");
  const alts = [["en", `${SITE}${urlOf(rel)}`], [lang, url], ...Object.entries(other).filter(([, s]) => s.has(rel)).map(([l]) => [l, `${SITE}/${l}${urlOf(rel)}`])];
  const head = [`<link rel="canonical" href="${url}">`, ...alts.map(([l, u]) => `<link rel="alternate" hreflang="${tagOf(l)}" href="${u}">`), `<link rel="alternate" hreflang="x-default" href="${SITE}${urlOf(rel)}">`].map((x) => `  ${x}\n`).join("");
  html = html.replace(/<\/head>/i, () => `${head}</head>`);
  html = html.replace(/(<meta property="og:locale" content=")[^"]*"/i, `$1${OG[lang] ?? lang}"`);
  if (!/property="og:locale"/i.test(html)) html = html.replace(/(<meta property="og:type"[^>]*>)/i, `$1\n  <meta property="og:locale" content="${OG[lang] ?? lang}">`);
  html = html.replace(/(<meta property="og:url" content=")[^"]*"/i, `$1${url}"`);
  // the Big Book app's face in the top bar, in this language's words (lib.mjs localizeFace)
  html = localizeFace(html, ph?.p?.["Big Book app"]);
  // words the site's own scripts write in the browser (play-badge.js, the search page): the phrasebook, /rs-t.js
  if (book) { const tag = `<script>window.RS_T=${book};</script><script src="/rs-t.js?v=1"></script>\n</body>`; html = html.replace(/<\/body>/i, () => tag); }
  // the 🌐: English, this language, and every other language this page is built in
  const avail = { en: urlOf(rel), [lang]: `/${lang}${urlOf(rel)}`, ...Object.fromEntries(Object.entries(other).filter(([, s]) => s.has(rel)).map(([l]) => [l, `/${l}${urlOf(rel)}`])) };
  html = stampGlobe(html, lang, avail);
  // a right-to-left language: the page mirrored, its arrows and digits as the language writes them (rtl.mjs)
  if (L.dir === "rtl") html = rtlPage(html, lang);
  globes.set(rel, avail);
  const dest = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  built++;
}
// …and on the English page itself, so a reader can switch from where they are (the English page gets the globe and its
// hreflang alternates; nothing else in it changes). A page with no translation loses a globe it no longer needs. With
// --only, just the English pages under those prefixes.
for (const rel of Object.keys(pageIds)) {
  if (only && !only.some((p) => rel.startsWith(p))) continue;
  const file = path.join(ROOT, rel);
  let html = fs.readFileSync(file, "utf8");
  // a page this run didn't write but that is still on disk in this language (kept: its English has moved ahead, the
  // older page stays live; or, with --only, a page outside what this run could write) keeps its link from the English page
  const stays = !globes.has(rel) && fs.existsSync(path.join(outDir, rel)) ? { [lang]: `/${lang}${urlOf(rel)}` } : {};
  const avail = globes.get(rel) ?? { en: urlOf(rel), ...stays, ...Object.fromEntries(Object.entries(other).filter(([, s]) => s.has(rel)).map(([l]) => [l, `/${l}${urlOf(rel)}`])) };
  let out = stampGlobe(html, "en", avail);
  out = out.replace(/^[ \t]*<link rel="alternate" hreflang="[^"]*" href="[^"]*" data-i18n>\r?\n/gm, "");
  if (Object.keys(avail).length > 1) {
    const alts = Object.entries(avail).sort(([a], [b]) => Object.keys(LANGS).indexOf(a) - Object.keys(LANGS).indexOf(b)).map(([l, u]) => `<link rel="alternate" hreflang="${tagOf(l)}" href="${SITE}${u}" data-i18n>`).concat(`<link rel="alternate" hreflang="x-default" href="${SITE}${urlOf(rel)}" data-i18n>`);
    out = out.replace(/<\/head>/i, () => alts.map((x) => `  ${x}\n`).join("") + "</head>");
  }
  if (out !== html) fs.writeFileSync(file, out);
}
const total = Object.keys(pageIds).length;
// the per-language sitemaps and their index (sitemap.mjs), from what's now on disk
writeSitemaps({ quiet: true });
console.log(`${lang}: ${built} pages written to /${lang}/ (${ready.size} of ${total} pages fully translated; ${Object.keys(tr).length} translated segments)`);
// the kept pages, and why each could not be written
const keptHere = [...kept].filter(inScope).sort();
if (keptHere.length) {
  const untranslated = (rel) => pageIds[rel].filter((id) => tr[id] == null).length;
  console.log(`${lang}: ${keptHere.length} page(s) kept as they were, their English has segments with no ${lang} yet (the page is the older build, still live):`);
  for (const rel of keptHere.slice(0, 12)) console.log(`  /${lang}/${rel}  (${untranslated(rel)} untranslated)`);
  if (keptHere.length > 12) console.log(`  … and ${keptHere.length - 12} more (${keptHere.reduce((n, rel) => n + untranslated(rel), 0)} untranslated segment uses in all; node scripts/i18n/check.mjs ${lang} counts them by part)`);
}
if (gone.length && DROP) console.log(`${lang}: ${gone.length} page(s) removed (--drop)`);
