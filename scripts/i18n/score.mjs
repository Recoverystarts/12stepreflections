// score.mjs — compare translation files batch by batch with the same measurements, to find the segments a person
// should read first. None of these numbers say a translation is good.
// node scripts/i18n/score.mjs es                 the files in i18n/es/ here
// node scripts/i18n/score.mjs es --branches      every pushed origin/claude/<wave>-* branch's files (WAVE below;
//                                                --wave <name> reads another set; only files a branch changed are read)
// node scripts/i18n/score.mjs es --branches --out i18n/reports/score.json   + the flagged segments
//
//   done      ids translated / ids in the batch (i18n/batches/<batch>.json)
//   tags      placeholders that don't match the English (<0>…</0>, <1/>): would break a link or a bold on the page
//   same      segments of 4+ words left identical to the English: not translated
//   english   segments where English filler words ("the", "and", "with", "your" …) are ≥15% of the words: half-translated
//   short     long segments whose Spanish is under 60% of the English length: something probably left out
//   numbers   a number in the English (a page, a year, a count) missing from the Spanish
//   glossary  of the recovery words the glossary fixes (Big Book, sponsor, Higher Power, amends …), how often the Spanish
//             uses the glossary's word: low = drifting vocabulary, which is what readers notice across pages
//   usted     es: "usted/ustedes" forms: the site speaks as "tú" (a few are fine in quotes; many means the wrong register)
//   reg       pt: the column "usted" counts the wrong register for Brazil: "tu"/"vós" forms ("tu és",
//             "teu", "vosso", "contigo") and European-Portuguese words and grammar ("facto", "telemóvel", "equipa",
//             "está a fazer"). The site speaks Brazilian Portuguese as "você".
//             fr: "tu"/"toi"/"ton"/"ta"/"tes"/"t'" forms — the site says "vous" (a few are fine inside a quote).
//             fa: Arabic ي/ك for Persian ی/ک; می/نمی written apart or run together without the half-space
//             (U+200C); "تو"/"تویی"/"خودت" where the site says «شما»; Latin , ; ? in Persian prose (، ؛ ؟).
//             pl: the site says "ty" in lower case, as Polish A.A.'s Big Book does (i18n/pl/GLOSSARY.md):
//             Pan/Pani/Państwo and "wy" forms (możecie, wasz) are the wrong register; ASCII " or English “ in prose
//             (Polish quotes „…”); and stripped diacritics — "sie", "moze", "ktory", "zycie" for się, może, który, życie,
//             or a long segment with no ą ć ę ł ń ó ś ź ż at all. Stripped diacritics also cost score (×2, like English words).
//             de: the site says «Sie», as German-speaking A.A.'s Big Book does (i18n/de/GLOSSARY.md): du/dich/dir/
//             dein/euch/euer forms are the wrong register (fine inside a quote; the flag says which); ASCII " or English “…”
//             in prose (German quotes „…“); Swiss «ss» where standard German writes ß (gross, Strasse, heisst, weiss,
//             ausser…) and old «daß/muß»; umlauts written ae/oe/ue (fuer, ueber, koennen); a sentence starting lower case.
//             Each costs score (×2, like English words).
//             sv: the reader is «du», lower case (i18n/sv/GLOSSARY.md): ni/Ni/er/ert/era for the reader, and Du/Dig/Din
//             capitalised mid-sentence (fine in a prayer to God; the flag says which), are the wrong register; ASCII " or “ „ « »
//             in prose (Swedish quotes ”…”); stripped å ä ö («ar», «pa», «nar», «fran», «mote» for är, på, när, från, möte), or a
//             long segment with no å ä ö at all.
//             nl: the reader is «je/jij», lower case (i18n/nl/GLOSSARY.md): u/uw and «jullie» for the reader are the
//             wrong register (U/Uw for God stay); ASCII " or „ « » in prose (Dutch quotes “…”); a dropped trema («ideeen»,
//             «financiele», «geinteresseerd») or letters Dutch doesn't use (ä ö ü å ß ñ). Both cost score (×2, like English words).
//             hi: the reader is «आप», plural, polite (i18n/hi/GLOSSARY.md): तुम/तू/तेरा/तुम्हारा/तुझे… are the wrong
//             register; ASCII " or „ « » in prose (Hindi quotes “…”); Devanagari digits ०–९ (Hindi here writes Latin digits);
//             a Hindi sentence ending in a Latin "." instead of the danda «।» (initials and पृ./डॉ. are fine); English left in
//             (two or more English filler words, or five Latin words in a row, outside a “quoted” title). Each costs score (×2).
//             ja: です・ます prose (i18n/ja/GLOSSARY.md); the fixed texts (Steps, Traditions, prayers, Big Book
//             quotes) keep A.A. Japan's or the glossary's own form, so a plain «だ。/である。» counts only outside 「」 in a segment
//             that is otherwise です・ます (mixed register).
//             Flags: 君/お前/貴様 for the reader; ASCII or Western quote marks in prose (Japanese quotes 「」, 『』 inside or for
//             titles); full-width digits ０–９ or letters (write Latin 0–9); a Latin "." or "," after Japanese text (。、);
//             English left in (two English filler words, or five Latin words in a row, outside 「」『』“”). Each costs score (×2).
//             ru: «вы» lower case (i18n/ru/GLOSSARY.md); «ёлочки» with „лапки“ inside (a „…“ outside «» is flagged). Flags, outside «»:
//             ты-forms for the reader (ты/тебя/тебе/твой…); «Вы/Вас/Вам/Ваш» capitalised mid-sentence; ASCII " or ” or a “ with no „
//             before it; a Latin letter inside a Cyrillic word (the invisible typo: Latin a/e/o/p/c/x/y); «A.A.»/«AA» in Latin
//             (Russian writes «АА»; English names like "A.A. World Services" are fine, so it's a flag to read, not a ruling);
//             «спонсор» (A.A. Russia says «наставник»); English left in (two English filler words or five Latin words in a row
//             outside «» and “”). Each costs score (×2). Number words count as numbers («Двенадцать шагов», «четвёртое издание»).
//             ar: MSA, «أنت» (i18n/ar/GLOSSARY.md). Flags: Persian ی ک ۀ or a ZWNJ (fa's letters, wrong for ar);
//             Arabic-Indic ٠–٩ or Persian ۰–۹ digits (ar writes Western 0–9); Latin , ; ? between Arabic words (، ؛ ؟); ASCII or
//             English quotes outside «»; «كفيل/الكفالة» for sponsor (the Gulf's kafala word; the site says «المرشد»); a 988 segment
//             that offers text or doesn't name the US (the US/Canada split); English left in. Each costs score (×2).
//             tr: siz, lower case mid-sentence; “…” quotes and ’ (i18n/tr/GLOSSARY.md). Flags, outside “…”: «sen»
//             forms (sen, seni, sana, senin …) addressed to the reader (a prayer to God rightly says «sana»);
//             «Siz/Size/Sizin» capitalised mid-sentence; «adım» as a Step's name («12 adım», «Adım 4»); ASCII-ized words
//             («Adsiz», «ayiklik», «Turkiye»); an ASCII ' before a suffix (A.A.'nın → A.A.’nın); «…» or ASCII "…" quotes;
//             «sponsor» (A.A. Türkiye says «rehber»); «Allah» (the site says «Tanrı»); a 988 segment that offers text or
//             doesn't say ABD. A time «19:00» counts as the English "7:00 pm". Each costs score (×2).
//             he (wave helang1): plural «אתם», «א.א.» (i18n/he/GLOSSARY.md). Flags: masculine-singular «אתה» or a slash/dot gender
//             form («את/ה», «.ת»); Latin "A.A." in Hebrew text (it breaks in rtl: «א.א.»); niqqud (except «אֵל»), direction marks
//             or Persian/Arabic letters; «בשורה זו», «ביקשנוהו», «חונך» (the website's/N.A.-like Steps wording; sponsor is «ספונסר»);
//             a 988 segment that offers text or doesn't name the US (the US/Canada split); English left in. Each costs score (×2).
//             Hebrew number words count as numbers («שנים עשר הצעדים», «מהדורה רביעית»).
//             Length: Japanese runs about a third of the English in characters, so "short" for ja is under 18%, not 60%.
// score = 100 minus weighted problems per 100 segments, minus glossary drift; a comparison between rows, not a grade.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT, I18N, LANGS, placeholdersOf, writeJson } from "./lib.mjs";

const args = process.argv.slice(2);
const lang = args[0];
if (!lang || !LANGS[lang] || lang === "en") { console.error("usage: score.mjs <lang> [--branches] [--out file]"); process.exit(2); }
const useBranches = args.includes("--branches");
// each language's translation branches: origin/claude/<wave>-<line>
const WAVE = { es: "tr1", pt: "tr2", fr: "tr3", fa: "tr4", pl: "pl1", de: "de1", sv: "svnl1", nl: "svnl1", hi: "hi1", ja: "jalang1", ru: "rulang1", ar: "arlang1", tr: "trlang1", he: "helang1" };
const wave = args.indexOf("--wave") > 0 ? args[args.indexOf("--wave") + 1] : WAVE[lang] ?? "tr1";
const pre = `claude/${wave}-`;
const outAt = args.indexOf("--out") > 0 ? args[args.indexOf("--out") + 1] : null;
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
const quiet = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });

// where the files come from: { label, batch, json }
const files = [];
if (useBranches) {
  try { git("fetch", "-q", "origin", `+refs/heads/${pre}*:refs/remotes/origin/${pre}*`); } catch (e) { console.error("fetch failed:", e.message.split("\n")[0]); }
  const refs = git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/claude/").split("\n").filter((r) => r.startsWith(`origin/${pre}`));
  for (const ref of refs) {
    let names = [];
    try { names = git("ls-tree", "--name-only", ref, `i18n/${lang}/`).split("\n").map((n) => path.basename(n)); } catch { continue; }
    for (const n of names) {
      if (!n.endsWith(".json") || n.startsWith("_") || n === "core.json") continue;
      const batch = n.slice(0, -5);
      if (!fs.existsSync(path.join(I18N, "batches", `${batch}.json`))) continue;
      // skip files the branch didn't change from where it started
      try { const base = git("merge-base", ref, "HEAD").trim(); if (git("rev-parse", `${ref}:i18n/${lang}/${n}`).trim() === quiet("rev-parse", `${base}:i18n/${lang}/${n}`).trim()) continue; } catch {}
      try { files.push({ label: ref.slice(`origin/${pre}`.length), batch, json: JSON.parse(git("show", `${ref}:i18n/${lang}/${n}`)) }); }
      catch (e) { files.push({ label: ref.slice(`origin/${pre}`.length), batch, json: null, err: "not valid JSON" }); }
    }
  }
} else {
  const dir = path.join(I18N, lang);
  for (const n of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!n.endsWith(".json") || n.startsWith("_")) continue;
    const batch = n.slice(0, -5);
    const src = fs.existsSync(path.join(I18N, "batches", `${batch}.json`)) ? batch : null;
    if (!src && batch !== "core") continue;
    let json = null; try { json = JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")); } catch {}
    files.push({ label: batch, batch, json, err: json ? null : "not valid JSON" });
  }
}

// the English for a batch: i18n/batches/<batch>.json, or for core the core segments
const englishOf = (batch) => {
  if (batch === "core") return Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(I18N, "segments", "core.json"), "utf8"))).map(([id, v]) => [id, v.t]));
  return JSON.parse(fs.readFileSync(path.join(I18N, "batches", `${batch}.json`), "utf8"));
};

const strip = (s) => String(s).replace(/<\/?\d+\/?>/g, " ").replace(/&[a-z]+;|&#\d+;|&#x[0-9a-f]+;/gi, " ").replace(/\s+/g, " ").trim();
const words = (s) => strip(s).toLowerCase().match(/[\p{L}']+/gu) ?? [];
// words that are also German ("Was", "will", "also"): not English in a de segment
const DE_ALSO = new Set(["was", "will", "also"]);
// …and the same for sv («just») and nl («we», «was», «had», «been»)
const ALSO = { de: DE_ALSO, sv: new Set(["just"]), nl: new Set(["we", "was", "had", "been"]) };
const EN_FILLER = new Set("the and with your you our we are was were this that these those from have has had which would could should into about there their they them what when where who will been being because than then just also only very".split(" "));
// Persian/Arabic-Indic digits count as the same number (fa writes ۶۰ for 60)
const latin = (s) => s.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/٬/g, ",");
// pl writes 1 234 (a space between thousands) and 2,99 (a decimal comma): both count as the English 1,234 and 2.99
const plNum = (s) => (lang === "pl" || lang === "sv" || lang === "ru" ? s.replace(/(\d)[\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1") : s);
const nums = (s) => (plNum(latin(strip(s))).match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[.,]$/, "").replace(/[,.](?=\d{3}\b)/g, "")).map((n) => (lang === "pl" || lang === "de" || lang === "sv" || lang === "nl" || lang === "ru" || lang === "tr" ? n.replace(",", ".") : n)).filter((n) => n.length);
// fa: a number written as a word counts too («دوازده قدم» for "12 Steps", «ویرایش چهارم» for "4th Ed.", «شبانه‌روزی» for 24/7)
const FA_NUM = [["یک|اول|نخست", "1"], ["دو|دوم", "2"], ["سه|سوم", "3"], ["چهار|چهارم", "4"], ["پنج|پنجم", "5"], ["شش|ششم", "6"], ["هفت|هفتم", "7"], ["هشت|هشتم", "8"], ["نه|نُه|نهم", "9"], ["ده|دهم", "10"], ["یازده|یازدهم", "11"], ["دوازده|دوازدهم", "12"]];
const faWords = (s) => { const out = []; for (const [w, n] of FA_NUM) if (new RegExp(`(?<![\\p{L}])(?:${w})(?![\\p{L}])|(?<![\\p{L}])(?:${w})(?=\u200c?قدمی|\u200c?گانه)`, "u").test(s)) out.push(n); if (/شبانه[\u200c ]?روزی/.test(s)) out.push("24", "7"); return out; };
// pl: a number written as a word counts too («Dwanaście Kroków» for "12 Steps", «wydanie IV»/«czwarte» for "4th Ed.", «całą dobę» for 24/7)
const PL_NUM = [["jeden|jedna|jedno|pierwsz\\p{L}*", "1"], ["dwa|dwie|dwóch|dwoma|drug\\p{L}*", "2"], ["trzy|trzech|trzema|trzec\\p{L}*", "3"], ["cztery|czterech|czwart\\p{L}*", "4"], ["pięć|pięciu|piąt\\p{L}*", "5"], ["sześć|sześciu|szóst\\p{L}*", "6"], ["siedem|siedmiu|siódm\\p{L}*", "7"], ["osiem|ośmiu|ósm\\p{L}*", "8"], ["dziewięć|dziewięciu|dziewiąt\\p{L}*", "9"], ["dziesięć|dziesięciu|dziesiąt\\p{L}*", "10"], ["jedenaście|jedenastu|jedenast\\p{L}*", "11"], ["dwanaście|dwunastu|dwunast\\p{L}*", "12"]];
const plWords = (s) => { const out = []; for (const [w, n] of PL_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu").test(s)) out.push(n); const ROM = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12" }; for (const m of s.matchAll(/(?<!\p{L})(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?!\p{L})/gu)) if (m[1] !== "I" || /\b(?:wydani|edycj|Dodat|rozdzia)/i.test(s)) out.push(ROM[m[1]]); if (/całodob|całą dobę|przez całą dobę/i.test(s)) out.push("24", "7"); return out; };
// de: a number written as a word counts too («Zwölf Schritte» for "12 Steps", «Dritte Tradition», «4. Auflage», «rund um die Uhr» for 24/7)
const DE_NUM = [["eins|ein|eine|erste\\p{L}*", "1"], ["zwei|zweite\\p{L}*", "2"], ["drei|dritte\\p{L}*", "3"], ["vier|vierte\\p{L}*", "4"], ["fünf|fünfte\\p{L}*", "5"], ["sechs|sechste\\p{L}*", "6"], ["sieben|siebte\\p{L}*", "7"], ["acht|achte\\p{L}*", "8"], ["neun|neunte\\p{L}*", "9"], ["zehn|zehnte\\p{L}*", "10"], ["elf|elfte\\p{L}*", "11"], ["zwölf|zwölfte\\p{L}*", "12"]];
const deWords = (s) => { const out = []; for (const [w, n] of DE_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu").test(s)) out.push(n); const ROM = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12" }; for (const m of s.matchAll(/(?<!\p{L})(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?!\p{L})/gu)) if (m[1] !== "I" || /Konzept|Anhang|Teil/.test(s)) out.push(ROM[m[1]]); if (/rund um die Uhr|Tag und Nacht/i.test(s)) out.push("24", "7"); return out; };
// sv: a number written as a word counts too («Tolv Steg» for "12 Steps", «det Tredje Steget», «4:e utg.», «dygnet runt» for 24/7)
const SV_NUM = [["en|ett|första", "1"], ["två|andra", "2"], ["tre|tredje", "3"], ["fyra|fjärde", "4"], ["fem|femte", "5"], ["sex|sjätte", "6"], ["sju|sjunde", "7"], ["åtta|åttonde", "8"], ["nio|nionde", "9"], ["tio|tionde", "10"], ["elva|elfte", "11"], ["tolv|tolfte", "12"]];
const svWords = (s) => { const out = []; for (const [w, n] of SV_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu").test(s)) out.push(n); const ROM = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12" }; for (const m of s.matchAll(/(?<!\p{L})(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?!\p{L})/gu)) if (m[1] !== "I" || /Bilag|Koncept|del /.test(s)) out.push(ROM[m[1]]); if (/dygnet runt|dag och natt/i.test(s)) out.push("24", "7"); return out; };
// nl: the same («Twaalf Stappen», «de Derde Traditie», «4e editie», «dag en nacht» for 24/7)
const NL_NUM = [["een|één|eerste", "1"], ["twee|tweede", "2"], ["drie|derde", "3"], ["vier|vierde", "4"], ["vijf|vijfde", "5"], ["zes|zesde", "6"], ["zeven|zevende", "7"], ["acht|achtste", "8"], ["negen|negende", "9"], ["tien|tiende", "10"], ["elf|elfde", "11"], ["twaalf|twaalfde", "12"]];
const nlWords = (s) => { const out = []; for (const [w, n] of NL_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu").test(s)) out.push(n); const ROM = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12" }; for (const m of s.matchAll(/(?<!\p{L})(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?!\p{L})/gu)) if (m[1] !== "I" || /Bijlage|Concept|deel /.test(s)) out.push(ROM[m[1]]); if (/dag en nacht|24 uur per dag/i.test(s)) out.push("24", "7"); return out; };
// the glossary's fixed words (i18n/<lang>/GLOSSARY.md): English pattern → what the translation should contain
const GLOSS_BY = {};
GLOSS_BY.es = [
  [/\bBig Book\b/i, /Libro Grande/i, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /padrin|madrin|apadrin/i, "sponsor"],
  [/\bsponsees?\b/i, /ahijad/i, "sponsee"],
  [/\bHigher Power\b/i, /Poder Superior/i, "Higher Power"],
  [/\bhome groups?\b/i, /grupo base|grupos base/i, "home group"],
  [/\bnewcomers?\b/i, /reci[eé]n llegad/i, "newcomer"],
  [/\bamends\b/i, /enmienda|repar/i, "amends"],
  [/\bresentments?\b/i, /resentimiento/i, "resentment"],
  [/\binventory\b/i, /inventario/i, "inventory"],
  [/\bsobriety\b/i, /sobriedad/i, "sobriety"],
  [/\bspiritual awakening\b/i, /despertar espiritual/i, "spiritual awakening"],
  [/\bgroup conscience\b/i, /conciencia de grupo/i, "group conscience"],
  [/\banonymity\b/i, /anonimato/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /defectos de car[aá]cter/i, "defects of character"],
  [/\bfellowship\b/i, /comunidad|confraternidad|compa[nñ]erismo/i, "fellowship"],
  [/\bTraditions?\b/, /Tradici/i, "Tradition"],
  [/\bSteps?\b/, /Paso/i, "Step"],
  [/\bpowerless\b/i, /impotente/i, "powerless"],
  [/\bunmanageable\b/i, /ingobernable/i, "unmanageable"],
];
// Brazilian Portuguese (i18n/pt/GLOSSARY.md; JUNAAB's wording at aa.org.br)
GLOSS_BY.pt = [
  [/\bBig Book\b/i, /Livro Azul/i, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /padrinh|madrinh|apadrinh/i, "sponsor"],
  [/\bsponsees?\b/i, /afilhad/i, "sponsee"],
  [/\bHigher Power\b/i, /Poder Superior/i, "Higher Power"],
  [/\bhome groups?\b/i, /grupo base|grupos base/i, "home group"],
  [/\bnewcomers?\b/i, /rec[eé]m-chegad|ingressante/i, "newcomer"],
  [/\bamends\b/i, /repara[çc]/i, "amends"],
  [/\bresentments?\b/i, /ressentiment/i, "resentment"],
  [/\binventory\b/i, /invent[aá]rio/i, "inventory"],
  [/\bsobriety\b/i, /sobriedade/i, "sobriety"],
  [/\bspiritual awakening\b/i, /despertar espiritual/i, "spiritual awakening"],
  [/\bgroup conscience\b/i, /consci[eê]ncia (de grupo|coletiva)/i, "group conscience"],
  [/\banonymity\b/i, /anonimato/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /defeitos de car[aá]ter/i, "defects of character"],
  [/\bfellowship\b/i, /Irmandade/i, "fellowship"],
  [/\bTraditions?\b/, /Tradi[çc]/i, "Tradition"],
  [/\bSteps?\b/, /Passo/i, "Step"],
  [/\bpowerless\b/i, /impotentes?/i, "powerless"],
  [/\bunmanageable\b/i, /perdido o dom[ií]nio|dom[ií]nio/i, "unmanageable"],
];
// French (i18n/fr/GLOSSARY.md; A.A. World Services' French wording, aa.org)
GLOSS_BY.fr = [
  [/\bBig Book\b/i, /Gros Livre|Alcooliques anonymes/i, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /parrain|marraine/i, "sponsor"],
  [/\bsponsees?\b/i, /filleul/i, "sponsee"],
  [/\bHigher Power\b/i, /Puissance sup[ée]rieure/i, "Higher Power"],
  [/\bhome groups?\b/i, /groupe d['’]attache|groupes d['’]attache/i, "home group"],
  [/\bnewcomers?\b/i, /nouveaux?|nouvelles?|nouveaux venus|nouvelle venue/i, "newcomer"],
  [/\bamends\b/i, /r[ée]par/i, "amends"],
  [/\bresentments?\b/i, /ressentiment/i, "resentment"],
  [/\binventory\b/i, /inventaire/i, "inventory"],
  [/\bsobriety\b/i, /sobri[ée]t[ée]|abstinence/i, "sobriety"],
  [/\bspiritual awakening\b/i, /r[ée]veil spirituel/i, "spiritual awakening"],
  [/\bgroup conscience\b/i, /conscience de groupe/i, "group conscience"],
  [/\banonymity\b/i, /anonymat/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /d[ée]fauts/i, "defects of character"],
  [/\bTraditions?\b/, /Tradition/i, "Tradition"],
  [/\bSteps?\b/, /[ÉE]tape/i, "Step"],
  [/\bpowerless\b/i, /impuissant/i, "powerless"],
];
// Persian (i18n/fa/GLOSSARY.md; A.A. in Iran's own wording, aairan.org / iranaa.org)
GLOSS_BY.fa = [
  [/\bBig Book\b/i, /کتاب بزرگ|الکلی‌های گمنام/, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /راهنما/, "sponsor"],
  [/\bsponsees?\b/i, /رهجو/, "sponsee"],
  [/\bHigher Power\b/i, /نیروی برتر/, "Higher Power"],
  [/\bhome groups?\b/i, /گروه خانگی/, "home group"],
  [/\bnewcomers?\b/i, /تازه‌وارد|تازه وارد/, "newcomer"],
  [/\bamends\b/i, /جبران/, "amends"],
  [/\bresentments?\b/i, /رنجش/, "resentment"],
  [/\binventory\b/i, /ترازنامه/, "inventory"],
  [/\bsobriety\b/i, /هوشیار/, "sobriety"],
  [/\bspiritual awakening\b/i, /بیداری روحانی/, "spiritual awakening"],
  [/\bgroup conscience\b/i, /وجدان گروه/, "group conscience"],
  [/\banonymity\b/i, /گمنامی/, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /نواقص اخلاقی/, "defects of character"],
  [/\bTraditions?\b/, /سنت/, "Tradition"],
  [/\bSteps?\b/, /قدم/, "Step"],
  [/\bpowerless\b/i, /عاجز/, "powerless"],
];
// Polish (i18n/pl/GLOSSARY.md; Polish A.A.'s own wording, aa.org.pl and the BSK's published literature)
GLOSS_BY.pl = [
  [/\bBig Book\b/i, /Wielk\p{L}*\s+Księ(?:g|dz)|Anonimow\p{L}*\s+Alkoholik/iu, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /sponsor/i, "sponsor"],
  [/\bsponsees?\b/i, /sponsorowan|podopieczn/i, "sponsee"],
  [/\bHigher Power\b/i, /Sił\p{L}* Wyższ|Sił\p{L}* większ/iu, "Higher Power"],
  [/\bhome groups?\b/i, /macierzyst/i, "home group"],
  [/\bnewcomers?\b/i, /nowicjusz|nowo przyby/i, "newcomer"],
  [/\bamends\b/i, /zadośćuczyn/i, "amends"],
  [/\bresentments?\b/i, /uraz|urazy|urazami|urazach/i, "resentment"],
  [/\binventory\b/i, /inwentur/i, "inventory"],
  [/\bsobriety\b/i, /trzeźw/i, "sobriety"],
  [/\bspiritual awakening\b/i, /przebudz\p{L}* duchow|duchow\p{L}* przebudz|przebudzeni duchowo/iu, "spiritual awakening"],
  [/\bgroup conscience\b/i, /sumieni/i, "group conscience"],
  [/\banonymity\b/i, /anonimowoś/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /wad\p{L}* charakter/iu, "defects of character"],
  [/\bfellowship\b/i, /wspóln/i, "fellowship"],
  [/\bTraditions?\b/, /Tradycj/i, "Tradition"],
  [/\bSteps?\b/, /Krok/i, "Step"],
  [/\bpowerless\b/i, /bezsiln/i, "powerless"],
  [/\bunmanageable\b/i, /niekierowaln/i, "unmanageable"],
  [/\bmeetings?\b/i, /mityng/i, "meeting"],
];
// German (i18n/de/GLOSSARY.md; German-speaking A.A.'s own wording: anonyme-alkoholiker.de and its «Blaues Buch»)
GLOSS_BY.de = [
  [/\bBig Book\b/i, /Blaue\p{L}* Buch|Anonyme Alkoholiker|Alcoholics Anonymous/iu, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /Sponsor/i, "sponsor"],
  [/\bHigher Power\b/i, /Höhere\p{L}* Macht|Macht, größer als/iu, "Higher Power"],
  [/\bhome groups?\b/i, /Stammgruppe/i, "home group"],
  [/\bnewcomers?\b/i, /Neuling|Newcomer/i, "newcomer"],
  [/\bamends\b/i, /wiedergutzumach|wiedergutmach|Wiedergutmachung|wieder gut/i, "amends"],
  [/\bresentments?\b/i, /Groll/i, "resentment"],
  [/\binventory\b/i, /Inventur/i, "inventory"],
  [/\bsobriety\b/i, /nüchtern|Nüchternheit/i, "sobriety"],
  [/\bspiritual awakening\b/i, /spirituelle\p{L}* Erwachen/iu, "spiritual awakening"],
  [/\bgroup conscience\b/i, /Gruppengewissen|Gewissen unserer Gruppe/i, "group conscience"],
  [/\banonymity\b/i, /Anonymität/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /Charakterfehler|Charaktermängel/i, "defects of character"],
  [/\bfellowship\b/i, /Gemeinschaft/i, "fellowship"],
  [/\bTraditions?\b/, /Tradition/i, "Tradition"],
  [/\bSteps?\b/, /Schritt/i, "Step"],
  [/\bpowerless\b/i, /machtlos/i, "powerless"],
  [/\bunmanageable\b/i, /nicht mehr meistern/i, "unmanageable"],
  [/\bmeetings?\b/i, /Meeting/i, "meeting"],
];
// Swedish (i18n/sv/GLOSSARY.md; A.A. Sverige's own wording: aa.se, its cards and the Servicehandbok)
GLOSS_BY.sv = [
  [/\bBig Book\b/i, /Stora Bok|Anonyma Alkoholister|Alcoholics Anonymous/iu, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /sponsor/i, "sponsor"],
  [/\bHigher Power\b/i, /högre kraft|Kraft större än/iu, "Higher Power"],
  [/\bhome groups?\b/i, /hemgrupp/i, "home group"],
  [/\bnewcomers?\b/i, /nykomling/i, "newcomer"],
  [/\bamends\b/i, /gottgör|gottgjor/i, "amends"],
  [/\bresentments?\b/i, /förbittring/i, "resentment"],
  [/\binventory\b/i, /inventering/i, "inventory"],
  [/\bsobriety\b/i, /nykter/i, "sobriety"],
  [/\bspiritual awakening\b/i, /andligt uppvaknande/i, "spiritual awakening"],
  [/\bgroup conscience\b/i, /gruppsamvet/i, "group conscience"],
  [/\banonymity\b/i, /anonymitet/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /karaktärsdefekt/i, "defects of character"],
  [/\bfellowship\b/i, /gemenskap/i, "fellowship"],
  [/\bTraditions?\b/, /Tradition/i, "Tradition"],
  [/\bSteps?\b/, /steg/i, "Step"],
  [/\bpowerless\b/i, /maktlös/i, "powerless"],
  [/\bunmanageable\b/i, /ohanterlig/i, "unmanageable"],
  [/\bmeetings?\b/i, /möte/i, "meeting"],
  [/\brecovery\b/, /tillfrisk|Recovery/i, "recovery"],
];
// Dutch (i18n/nl/GLOSSARY.md; AA Nederland's wording, AA Vlaanderen for the Preamble)
GLOSS_BY.nl = [
  [/\bBig Book\b/i, /Grote Boek|Big Book|Anonieme Alcoholisten|Alcoholics Anonymous/iu, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /sponsor/i, "sponsor"],
  [/\bHigher Power\b/i, /Hogere Macht|Macht groter dan/iu, "Higher Power"],
  [/\bhome groups?\b/i, /thuisgroep/i, "home group"],
  [/\bnewcomers?\b/i, /nieuwkomer/i, "newcomer"],
  [/\bamends\b/i, /goed(?:\p{L}* )?(?:te )?ma[ak]|goedmaken|goedgemaakt/iu, "amends"],
  [/\bresentments?\b/i, /wrok/i, "resentment"],
  [/\binventory\b/i, /inventaris/i, "inventory"],
  [/\bsobriety\b/i, /nuchter/i, "sobriety"],
  [/\bspiritual awakening\b/i, /spiritu\p{L}* ontwaken/iu, "spiritual awakening"],
  [/\bgroup conscience\b/i, /groepsgeweten|geweten van onze groep/i, "group conscience"],
  [/\banonymity\b/i, /anonimiteit/i, "anonymity"],
  [/\bdefects of character\b|\bcharacter defects\b/i, /karaktergebrek/i, "defects of character"],
  [/\bfellowship\b/i, /gemeenschap/i, "fellowship"],
  [/\bTraditions?\b/, /Traditie/i, "Tradition"],
  [/\bSteps?\b/, /Stap/i, "Step"],
  [/\bpowerless\b/i, /machteloos/i, "powerless"],
  [/\bunmanageable\b/i, /stuurloos/i, "unmanageable"],
  [/\bmeetings?\b/i, /meeting|bijeenkomst/i, "meeting"],
  [/\brecovery\b/, /herstel|Recovery/i, "recovery"],
];
// Arabic (i18n/ar/GLOSSARY.md)
GLOSS_BY.ar = [
  [/\bBig Book\b/i, /الكتاب الكبير/, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /مرشد|المرشد|إرشاد|الإرشاد|مرشدك|مرشدي/, "sponsor"],
  [/\bsponsees?\b/i, /مُرشَد|مرشَد|المرشَدين|المُرشَدين/, "sponsee"],
  [/\bHigher Power\b/i, /القوة العليا|قوة عليا|قوة أعظم/, "Higher Power"],
  [/\bhome groups?\b/i, /المجموعة الأم|مجموعته الأم|مجموعتك الأم|مجموعتي الأم/, "home group"],
  [/\bnewcomers?\b/i, /قادم(?:ون|ين)? (?:ال)?جد(?:يد|د)/, "newcomer"],
  [/\bamends\b/i, /تعويض|التعويض|عوّض|عوض/, "amends"],
  [/\bspiritual awakening\b/i, /يقظة روحية|اليقظة الروحية/, "spiritual awakening"],
  [/\bsobriety\b/i, /الامتناع عن الشرب|امتناع|ممتنع/, "sobriety"],
  [/\bpowerless\b/i, /عاجز/, "powerless"],
  [/\bgroup conscience\b/i, /ضمير المجموعة|ضمير جماعت/, "group conscience"],
];
// Turkish (i18n/tr/GLOSSARY.md)
GLOSS_BY.tr = [
  [/\bBig Book\b/i, /Büyük Kitap/, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /rehber/i, "sponsor"],
  [/\bHigher Power\b/i, /Üstün (?:bir )?Güç/i, "Higher Power"],
  [/\bhome groups?\b/i, /ev grub/i, "home group"],
  [/\bnewcomers?\b/i, /yeni gel|yeni katıl/i, "newcomer"],
  [/\bamends\b/i, /telafi/i, "amends"],
  [/\bspiritual awakening\b/i, /manevi (?:bir )?uyanış/i, "spiritual awakening"],
  [/\bsobriety\b/i, /ayıklı|ayık/i, "sobriety"],
  [/\bpowerless\b/i, /güçsüz/i, "powerless"],
  [/\bgroup conscience\b/i, /grup bilinc/i, "group conscience"],
  [/\bresentments?\b/i, /kızgınlı/i, "resentment"],
  [/\bSteps?\b/, /[Bb]asamak/, "Step"],
];
// Hebrew (i18n/he/GLOSSARY.md; wave helang1)
GLOSS_BY.he = [
  [/\bBig Book\b/i, /הספר הגדול|בספר הגדול|לספר הגדול|מהספר הגדול|שבספר הגדול|והספר הגדול/, "Big Book"],
  [/\bsponsor(s|ed|ing|ship)?\b/i, /ספונסר/, "sponsor"],
  [/\bHigher Power\b/i, /כוח עליון|כוח גדול מאיתנו|כוח גדול מאתנו|הכוח העליון/, "Higher Power"],
  [/\bhome groups?\b/i, /קבוצת (?:ה)?בית|קבוצות בית/, "home group"],
  [/\bnewcomers?\b/i, /חד(?:ש|שה|שים|שות)/, "newcomer"],
  [/\bamends\b/i, /לכפר|כיפר|כפרה|תיקון|לתקן|תיקנו|נתקן|תיקונים/, "amends"],
  [/\bspiritual awakening\b/i, /התעוררות רוחנית/, "spiritual awakening"],
  [/\bsobriety\b/i, /פיכחון|מפוכח/, "sobriety"],
  [/\bpowerless\b/i, /חסר(?:י|ת)? אונים/, "powerless"],
  [/\bgroup conscience\b/i, /מצפון הקבוצה|מצפון קבוצתי/, "group conscience"],
];
const GLOSS = GLOSS_BY[lang] ?? [];
// sv: å ä ö stripped
const SV_BARE = /(?<!\p{L})(?:ar|pa|nar|fran|aven|ocksa|maste|gora|gor|mote|moten|motet|hjalp|hjalpa|manniska|manniskor|tva|sjalv|sjalva|forsta|overallt|bon|langre|harifran|dar|varld|nagon|nagot|nagra|fragor|fraga|ga|gar|sag|sager|lasa|lasning|kanner|kanna|sjalvforsorjande|aterfall|nastan|battre)(?!\p{L})/gu;
const SV_DIA = /[åäöÅÄÖ]/;
// nl: a dropped trema, or letters Dutch doesn't use
const NL_BAD = /(?<!\p{L})(?:ideeen|financiele|financielen|geinteresseerd\p{L}*|beinvloed\p{L}*|creeren|creeer\p{L}*|reeel|reele|naieve?|geillustreerd\p{L}*|zeeen|knieen|kopieren|kopieer\p{L}*|egoisme|egoist\p{L}*|egoistisch\p{L}*|coordin\p{L}*)(?!\p{L})|[äöüåßñÄÖÜÅ]/gu;
// hi: Devanagari digits, a Latin full stop after a Hindi word (not an initial or an abbreviation), English left in
const HI_DIG = /[०-९]/u;
const HI_ABBR = new Set("पृ डॉ श्री सं ए बी सी डी ई एफ़ एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड जेड".split(" "));
const HI_DOT = (s) => [...s.matchAll(/([\u0900-\u097F]+)\.(?=\s|$)/gu)].map((m) => m[1]).filter((w) => !HI_ABBR.has(w));
const HI_FILL = new Set("the and of to is are was were with you your our we this that for from have has not it in on at as by be".split(" "));
const hiEnglish = (s) => { const u = s.replace(/“[^”]*”|‘[^’]*’/g, " "), w = u.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [], fill = w.filter((x) => HI_FILL.has(x.toLowerCase())); const run = /(?:[A-Za-z]*[a-z][A-Za-z'’-]*[\s,]+){4}[A-Za-z]*[a-z]/.test(u); return fill.length >= 2 || run ? (fill.length >= 2 ? fill : w).slice(0, 4) : []; };
// hi: a number written as a word counts too («बारह चरण» for "12 Steps", «चौथा संस्करण», «20 लाख» for 2 million, «चौबीसों घंटे» for 24/7)
const HI_NUM = [["एक|पहला|पहली|पहले", "1"], ["दो|दूसरा|दूसरी|दूसरे", "2"], ["तीन|तीसरा|तीसरी|तीसरे", "3"], ["चार|चौथा|चौथी|चौथे", "4"], ["पाँच|पांच|पाँचवाँ|पाँचवीं|पाँचवें", "5"], ["छह|छः|छठा|छठी|छठे", "6"], ["सात|सातवाँ|सातवीं|सातवें", "7"], ["आठ|आठवाँ|आठवीं|आठवें", "8"], ["नौ|नौवाँ|नौवीं|नौवें", "9"], ["दस|दसवाँ|दसवीं|दसवें", "10"], ["ग्यारह|ग्यारहवाँ|ग्यारहवीं|ग्यारहवें", "11"], ["बारह|बारहवाँ|बारहवीं|बारहवें", "12"]];
const hiWords = (s) => { const out = []; for (const [w, n] of HI_NUM) if (new RegExp(`(?<![\\p{L}\\p{M}])(?:${w})(?![\\p{L}\\p{M}])`, "u").test(s)) out.push(n); for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(लाख|करोड़)/gu)) { const v = parseFloat(m[1].replace(",", ".")) * (m[2] === "लाख" ? 1e5 : 1e7); out.push(String(v), String(v / 1e6)); } if (/चौबीसों घंटे|24 घंटे|दिन-रात|हर समय/u.test(s)) out.push("24", "7"); return out; };
// ja: full-width digits/letters, a Latin "." or "," after Japanese, English left in, a plain-form sentence end outside 「」
const JA = "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}ー々";
const JA_WIDE = /[０-９Ａ-Ｚａ-ｚ]/u;
const JA_PUNCT = new RegExp(`[${JA}][.,](?=\\s|$|[${JA}])`, "u");
const JA_PLAIN = new RegExp(`(?:[^でま]だ|である|であった|だった)。`, "u");
const jaOut = (s) => s.replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu, " ");
const jaEnglish = (s) => { const u = jaOut(s), w = u.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [], fill = w.filter((x) => HI_FILL.has(x.toLowerCase())); const run = /(?:[A-Za-z]*[a-z][A-Za-z'’-]*[\s,]+){4}[A-Za-z]*[a-z]/.test(u); return fill.length >= 2 || run ? (fill.length >= 2 ? fill : w).slice(0, 4) : []; };
// ja: a number written in kanji counts too («十二のステップ», «第三», «二十四時間»), and 万/億 (200万 = 2 million)
const JA_D = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const jaKanji = (k) => { let n = 0, cur = 0; for (const ch of k) { if (ch in JA_D) cur = JA_D[ch]; else if (ch === "十") { n += (cur || 1) * 10; cur = 0; } else if (ch === "百") { n += (cur || 1) * 100; cur = 0; } else if (ch === "千") { n += (cur || 1) * 1000; cur = 0; } } return n + cur; };
const jaWords = (s) => { const out = []; for (const m of s.matchAll(/[〇一二三四五六七八九十百千]+/gu)) out.push(String(jaKanji(m[0]))); for (const m of s.matchAll(/(?<!\d)(\d{1,2}):\d{2}/gu)) { const h = +m[1]; out.push(String(h % 12 || 12)); } for (const m of s.matchAll(/(午前|午後)(\d{1,2})時/gu)) out.push(m[2], String(+m[2] + (m[1] === "午後" ? 12 : 0))); for (const m of s.matchAll(/(\d+)万(\d[\d,]*)/gu)) out.push(String(+m[1] * 1e4 + +m[2].replace(/,/g, ""))); for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(万|億)/gu)) { const v = parseFloat(m[1]) * (m[2] === "万" ? 1e4 : 1e8); out.push(String(v), String(v / 1e6), String(v / 1e9)); } if (/二十四時間|24時間|年中無休|いつでも/u.test(s)) out.push("24", "7"); return out; };
// ar: a number written as a word counts too («الخطوات الاثنتا عشرة» for "12 Steps", «الطبعة الرابعة» for "4th Ed.", «على مدار الساعة» for 24/7)
const AR_NUM = [["واحد|واحدة|الأول|الأولى|أول", "1"], ["اثنان|اثنين|اثنتان|اثنتين|الثاني|الثانية", "2"], ["ثلاث|ثلاثة|الثالث|الثالثة", "3"], ["أربع|أربعة|الأربعة|الرابع|الرابعة", "4"], ["خمس|خمسة|الخامس|الخامسة", "5"], ["ست|ستة|السادس|السادسة", "6"], ["سبع|سبعة|السابع|السابعة", "7"], ["ثماني|ثمانية|الثامن|الثامنة", "8"], ["تسع|تسعة|التاسع|التاسعة", "9"], ["عشر|عشرة|العاشر|العاشرة", "10"], ["أحد عشر|إحدى عشرة|الحادي عشر|الحادية عشرة", "11"], ["(?:ال)?اثن(?:ا|تا|ي|تي) عشرة?|الثاني عشر|الثانية عشرة", "12"]];
const arWords = (s) => { const out = []; for (const [w, n] of AR_NUM) if (new RegExp(`(?<!\\p{L})(?:[وبلف]|لل)?(?:${w})(?!\\p{L})`, "u").test(s)) out.push(n); if (/على مدار الساعة/.test(s)) out.push("24", "7"); return out; };
// tr: a number written as a word counts too («On İki Basamak», «dördüncü baskı», «7/24»), and a 24-hour time counts as its 12-hour English
const TR_NUM = [["bir|birinci", "1"], ["iki|ikinci", "2"], ["üç|üçüncü", "3"], ["dört|dördüncü", "4"], ["beş|beşinci", "5"], ["altı|altıncı", "6"], ["yedi|yedinci", "7"], ["sekiz|sekizinci", "8"], ["dokuz|dokuzuncu", "9"], ["on|onuncu", "10"], ["on ?bir|on ?birinci", "11"], ["on ?iki|on ?ikinci", "12"]];
const trWords = (s) => { const out = []; for (const [w, n] of TR_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?=\\p{L}{0,6}(?!\\p{L}))`, "iu").test(s.replace(/İ/g, "i").replace(/I/g, "ı"))) out.push(n); for (const m of s.matchAll(/(?<!\d)(\d{1,2}):\d{2}/gu)) { const h = +m[1]; out.push(String(h % 12 || 12)); } for (const m of s.matchAll(/(\d+(?:,\d+)?)\s*(bin|milyon)(?!\p{L})/gu)) { const v = parseFloat(m[1].replace(",", ".")) * (m[2] === "bin" ? 1e3 : 1e6); out.push(String(v), String(v / 1e6)); } if (/7\/24|günün her saati|gece gündüz/u.test(s)) out.push("24", "7"); return out; };
const TR_OUT = (s) => s.replace(/“[^”]*”|‘[^’]*’/gu, " ");
const TR_SEN = /(?<!\p{L})(?:sen|Sen|seni|Seni|sana|Sana|senin|Senin|sende|senden|seninle|Seninle)(?!\p{L})/u;
const TR_SIZ = /(?<=[\p{Ll},;:—–] )(?:Siz|Size|Sizi|Sizin|Sizde|Sizden|Sizinle)(?!\p{L})/u;
const TR_ADIM = /(?:(?<!\p{L})(?:on iki|On İki|12|\d+\.)\s?[Aa]dım)|(?:(?<!\p{L})[Aa]dım(?:lar)?\s\d)/u;
const TR_ASCII = /(?<!\p{L})(?:Adsiz|adsiz|ayiklik\p{L}*|Ayiklik\p{L}*|Buyuk|buyuk|Turkce|Türkce|Turkiye|Tanri|Tanriya|Tanrinin|toplanti|toplantilar\p{L}*|Toplanti\p{L}*|degil|icin|Icin|cok|Cok|simdi|yardim|Yardim|guc|Guc|gun|bugun|Bugun)(?!\p{L})/u;
// ru: register, quotes, mixed-script words, Latin A.A., «спонсор», English left in
const RU_OUT = (s) => s.replace(/«[^»]*»|„[^“]*“/gu, " ");
const RU_TY = /(?<!\p{L})(?:ты|Ты|тебя|Тебя|тебе|Тебе|тобой|Тобой|твой|Твой|твоя|Твоя|твоё|Твоё|твое|твои|Твои|твоего|твоей|твоему|твоим|твоих|твою|сам себе)(?!\p{L})/u;
const RU_VY = /(?<=[\p{Ll},;:—–] )(?:Вы|Вас|Вам|Вами|Ваш|Ваша|Ваше|Ваши|Вашего|Вашей|Вашему|Вашим|Ваших|Вашу)(?!\p{L})/u;
const RU_MIX = /[\p{sc=Cyrillic}][A-Za-z]|[A-Za-z][\p{sc=Cyrillic}]/u;
const RU_LATAA = /(?<![A-Za-z.])(?:A\.A\.|AA)(?![A-Za-z])(?! (?:World|Grapevine|General|Service|Comes|Way|Today|Fact|Tradition|Members?|Group))/u;
const ruQuote = (s) => /["”]/.test(s) || /“/.test(s.replace(/„[^“]*“/gu, " ")) || /„/.test(s.replace(/«[^«»]*»/gu, " ")); // a top-level „…“ too (check-Ru-14)
const ruEnglish = (s) => { const u = RU_OUT(s).replace(/“[^”]*”/g, " "), w = u.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [], fill = w.filter((x) => HI_FILL.has(x.toLowerCase())); const run = /(?:[A-Za-z]*[a-z][A-Za-z'’-]*[\s,]+){4}[A-Za-z]*[a-z]/.test(u); return fill.length >= 2 || run ? (fill.length >= 2 ? fill : w).slice(0, 4) : []; };
const RU_NUM = [["од(?:ин|на|но|ного|ной|ному|ним|ну)|перв\\p{L}+", "1"], ["дв(?:а|е|ух|ум|умя)|втор\\p{L}+", "2"], ["тр(?:и|ех|ёх|ем|ём|емя|ёмя)|трет\\p{L}+", "3"], ["четыр(?:е|ех|ёх|ем|ём|ьмя)|четв[её]рт\\p{L}+", "4"], ["пят(?:ь|и|ью)|пят\\p{L}*[ыо][йего]\\p{L}*", "5"], ["шест(?:ь|и|ью)|шест\\p{L}*[ыо][йего]\\p{L}*", "6"], ["сем(?:ь|и|ью)|седьм\\p{L}+", "7"], ["вос[её]м\\p{L}*|восьм\\p{L}+", "8"], ["девят(?:ь|и|ью)|девят[ыо]\\p{L}+", "9"], ["десят(?:ь|и|ью)|десят[ыо]\\p{L}+", "10"], ["одиннадцат\\p{L}+", "11"], ["двенадцат\\p{L}+", "12"]];
const ruWords = (s) => { const out = []; for (const [w, n] of RU_NUM) if (new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu").test(s)) out.push(n); for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(тыс\.|тысяч\p{L}*|млн|миллион\p{L}*)/gu)) { const v = parseFloat(m[1].replace(",", ".")) * (/^т/.test(m[2]) ? 1e3 : 1e6); out.push(String(v), String(v / 1e6)); } if (/круглосуточн|24\/7|24 часа/u.test(s)) out.push("24", "7"); return out; };
// he: a number written as a word counts too («שנים עשר הצעדים» for "12 Steps", «מהדורה רביעית» for "4th Ed.", «24 שעות ביממה»)
const HE_NUM = [["אחד|אחת|ראשון|ראשונה|הראשון|הראשונה", "1"], ["שניים|שתיים|שני|שתי|השני|השנייה|השניה", "2"], ["שלוש|שלושה|שלישי|שלישית|השלישי|השלישית", "3"], ["ארבע|ארבעה|רביעי|רביעית|הרביעי|הרביעית", "4"], ["חמש|חמישה|חמישי|חמישית|החמישי|החמישית", "5"], ["שש|שישה|שישי|שישית|השישי|השישית", "6"], ["שבע|שבעה|שביעי|שביעית|השביעי|השביעית", "7"], ["שמונה|שמיני|שמינית|השמיני|השמינית", "8"], ["תשע|תשעה|תשיעי|תשיעית|התשיעי|התשיעית", "9"], ["עשר|עשרה|עשירי|עשירית|העשירי|העשירית", "10"], ["אחד עשר|אחת עשרה|האחד עשר|האחת עשרה", "11"], ["שנים עשר|שניים עשר|שתים עשרה|שתיים עשרה|השנים עשר|השתים עשרה|השניים עשר|השתיים עשרה", "12"], ["מאה", "100"], ["אלף", "1000"]];
const heWords = (s) => { const out = []; for (const [w, n] of HE_NUM) if (new RegExp(`(?<!\\p{L})(?:[ובלמהש]|וה|וב|ול|מה|שה|כש)?(?:${w})(?!\\p{L})`, "u").test(s)) out.push(n); for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(אלף|מיליון|מיליארד)/gu)) { const v = parseFloat(m[1]) * (m[2] === "אלף" ? 1e3 : m[2] === "מיליון" ? 1e6 : 1e9); out.push(String(v), String(v / 1e6), String(v / 1e9)); } if (/24 שעות ביממה|24\/7|מסביב לשעון/u.test(s)) out.push("24", "7"); return out; };
// de: Swiss/old spellings, umlauts written out, a sentence starting lower case
const DE_SS = /(?<!\p{L})(?:gross|grosse[nmrs]?|grösse|grösser\p{L}*|grösst\p{L}*|Grösse|Strasse[n]?|heisst|heissen|weiss|weisst|ausser|ausserhalb|äussere?\p{L}*|schliesslich|Fuss|Füsse|Mass|massgeblich|gemäss|bloss|draussen|Spass|Gruss|grüssen|süss|liess|hiess|stiess|fliessen|beissen|reissen|schiessen|Bussgeld|daß|muß|mußte|läßt|faßt|Schluß|bißchen|Mißbrauch)(?!\p{L})/gu;
const DE_UML = /(?<!\p{L})(?:fuer|ueber\p{L}*|Ueber\p{L}*|koenn\p{L}*|moeglich\p{L}*|Moeglich\p{L}*|muess\p{L}*|waere\p{L}*|haette\p{L}*|naechst\p{L}*|taeglich\p{L}*|aender\p{L}*|Aender\p{L}*|Loesung\p{L}*|loes\p{L}*|Gefuehl\p{L}*|fuehl\p{L}*|hoer\p{L}*|schoen\p{L}*|Buecher|Maenner|Fruehling|frueh\p{L}*|spaet\p{L}*|Naechte|natuerlich|wuerde\p{L}*|duerf\p{L}*|moecht\p{L}*|Rueck\p{L}*|rueck\p{L}*|Schluessel|Naehe|Faehigkeit\p{L}*|Gespraech\p{L}*|Nuechtern\p{L}*|nuechtern\p{L}*)(?!\p{L})/gu;
const DE_LOW = /(?<!(?:^|[\s.(])(?:\p{L}|bzw|ca|vgl|ggf|usw|inkl|evtl|zzgl|bspw|Nr|Dr|S|St))[.!?]\s+[„‚(]?(?!(?:z|d|u|o|s)\.|(?:x{0,3}(?:ix|iv|v?i{0,3})){1,6}(?![a-zäöü]))[a-zäöü][\p{L}]{2,}/u;
// pl: diacritics stripped — words that don't exist without their ą ć ę ł ń ó ś ź ż
const PL_BARE = /(?<!\p{L})(?:sie|juz|moze|mozesz|mozna|mozemy|ktory|ktora|ktore|ktorego|ktorej|ktorzy|ktorych|takze|rowniez|wiecej|bedzie|beda|bedziesz|byc|zycie|zycia|zyciu|zeby|sa|wlasnie|wlasny|czlowiek|trzezwosc|trzezwosci|trzezwy|alkoholikow|krokow|mityngow|dzien|prosze|Bog)(?!\p{L})/gu;
const PL_DIA = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
// the wrong register: es "usted"; pt "tu"/"vós" forms and European-Portuguese words (Brazil says "você", "fato", "celular")
const REG = {
  es: /\busted(es)?\b/gi,
  fr: /(?<!\p{L})(?:(?:tu|toi|ton|ta|tes|tien|tienne)(?!\p{L})|t['’](?=\p{L}))/giu,
  fa: /[يك]|(?<![\p{L}\u200c])ن?می (?=\p{L})|(?<![\p{L}\u200c])ن?می(?!ز|ان|ل|وه|راث|لیون|لیارد|هن|همان|زان|ثاق|کروب|ترا|گرن|نیمم|ناکاری|نو)(?=[\u0622-\u06cc])|(?<!\p{L})(?:تو|تویی|خودت|برایت|داری|هستی)(?!\p{L})|(?<=\p{Script=Arabic})\s?[,;?](?=\s?\p{Script=Arabic})/gu,
  de: /(?<!\p{L})(?:du|dich|dir|dein|deine|deinen|deinem|deiner|deines|euch|euer|eure|euren|eurem|eurer|eures|bist|hast|kannst|willst|musst|sollst|weißt)(?!\p{L})|["”]|(?<=^|[\s(])“(?=\p{L})/gu,
  sv: /(?<![\p{L}:])(?:ni|Ni|er|Er|ert|Ert|era|Era|eder|Eder)(?!\p{L})|(?<=[\p{L},;:] )(?:Du|Dig|Din|Ditt|Dina)(?!\p{L})|["“„«»]/gu,
  nl: /(?<!\p{L})(?:u|uw|uzelf|jullie|Jullie)(?!\p{L})|["„«»]/gu,
  hi: /(?<![\p{L}\p{M}])(?:तुम|तू|तुम्हारा|तुम्हारी|तुम्हारे|तुम्हें|तुमको|तुमसे|तेरा|तेरी|तेरे|तुझे|तुझको|तुझसे)(?![\p{L}\p{M}])|["„«»]/gu,
  ja: /君(?=は|が|を|に|の|も|と|へ|、|。)|きみ(?=は|が|を|に|の)|お前|おまえ|貴様|["“”„«»]/gu,
  pl: /(?<!\p{L})(?:Pan|Pana|Panu|Panem|Pani|Panią|Państwo|Państwa|Państwu|Państwem|możecie|jesteście|macie|chcecie|wasz|wasza|wasze|waszego|waszej|waszym|waszych)(?!\p{L})|["“]/gu,
  pt: /(?<!\p{L})(tu|vós|teu|teus|tua|tuas|vosso|vossa|vossos|vossas|contigo|convosco|és|estás|tens|podes|queres|facto|factos|contacto|contactos|telemóvel|telemóveis|equipa|equipas|utilizador|utilizadores|ecrã|autocarro|casa de banho|registo|registos|(?:está|estão|estamos|estou) a \p{L}+r)(?!\p{L})/giu,
};

const rows = [], report = {};
for (const f of files) {
  const en = englishOf(f.batch), ids = Object.keys(en);
  const r = { line: f.label, batch: f.batch, n: ids.length, done: 0, tags: 0, same: 0, english: 0, short: 0, numbers: 0, gHit: 0, gAll: 0, usted: 0, dia: 0, err: f.err ?? null };
  const flags = [];
  const flag = (id, why) => flags.push({ id, why, en: String(en[id]).slice(0, 300), [lang]: String(f.json?.[id] ?? "").slice(0, 300) });
  if (f.json) for (const id of ids) {
    const t = f.json[id], e = en[id];
    if (typeof t !== "string" || !t.trim()) continue;
    r.done++;
    if (placeholdersOf(t).join(" ") !== placeholdersOf(e).join(" ")) { r.tags++; flag(id, "placeholders differ"); }
    const ew = words(e), tw = words(t);
    if (ew.length >= 4 && strip(t) === strip(e)) { r.same++; flag(id, "left in English"); continue; }
    if (tw.length >= 6 && tw.filter((w) => EN_FILLER.has(w) && !ALSO[lang]?.has(w)).length / tw.length >= 0.15) { r.english++; flag(id, "English words in the Spanish"); }
    const el = strip(e).length, tl = strip(t).length;
    if (el >= 80 && tl / el < (lang === "ja" ? 0.18 : 0.6)) { r.short++; flag(id, `short (${Math.round((100 * tl) / el)}% of the English length)`); }
    const tn = new Set([...nums(t), ...(lang === "fa" ? faWords(t) : []), ...(lang === "pl" ? plWords(strip(t)) : []), ...(lang === "de" ? deWords(strip(t)) : []), ...(lang === "sv" ? svWords(strip(t)) : []), ...(lang === "nl" ? nlWords(strip(t)) : []), ...(lang === "hi" ? hiWords(strip(t)) : []), ...(lang === "ja" ? jaWords(strip(t)) : []), ...(lang === "ru" ? ruWords(strip(t)) : []), ...(lang === "ar" ? arWords(strip(t)) : []), ...(lang === "tr" ? trWords(strip(t)) : []), ...(lang === "he" ? heWords(strip(t)) : [])]); const miss = nums(e).filter((n) => !tn.has(n));
    if (miss.length) { r.numbers++; flag(id, `number missing: ${miss.join(", ")}`); }
    for (const [ep, sp, name] of GLOSS) if (ep.test(strip(e))) { r.gAll++; if (sp.test(t)) r.gHit++; else flag(id, `glossary: "${name}"`); }
    // the share bar's segment is live JS (this.textContent='…'): its quotes and its missing diacritics are code, not prose
    const code = /textContent|return false/.test(t);
    const reg = code ? 0 : (strip(t).match(REG[lang] ?? /(?!)/g) ?? []).length;
    if (reg && lang !== "es") flag(id, `register: ${(strip(t).match(REG[lang]) ?? []).slice(0, 3).join(", ")}`);
    r.usted += reg;
    if (lang === "de" && !code) {
      const st = strip(t), bad = [...(st.match(DE_SS) ?? []), ...(st.match(DE_UML) ?? [])], low = DE_LOW.exec(st);
      if (bad.length || low) { r.dia++; r.usted++; flag(id, bad.length ? `spelling: ${bad.slice(0, 3).join(", ")}` : `lower case at sentence start: ${low[0].trim().slice(0, 20)}`); }
    }
    if (lang === "sv" && !code) {
      const bare = strip(t).match(SV_BARE) ?? [];
      const plain = tw.length >= 12 && !SV_DIA.test(strip(t));
      if (bare.length || plain) { r.dia++; r.usted++; flag(id, bare.length ? `å ä ö: ${bare.slice(0, 3).join(", ")}` : "å ä ö: none in a long segment"); }
    }
    if (lang === "nl" && !code) {
      const bad = strip(t).match(NL_BAD) ?? [];
      if (bad.length) { r.dia++; r.usted++; flag(id, `diacritics: ${bad.slice(0, 3).join(", ")}`); }
    }
    if (lang === "hi" && !code) {
      const st = strip(t), dig = HI_DIG.test(st), dot = HI_DOT(st), eng = hiEnglish(st);
      if (dig || dot.length) { r.dia++; r.usted++; flag(id, dig ? "Devanagari digits (write Latin 0–9)" : `Latin "." for «।» after: ${dot.slice(0, 3).join(", ")}`); }
      if (eng.length) { r.english++; flag(id, `English left: ${eng.join(" ")}`); }
    }
    if (lang === "ja" && !code) {
      const st = strip(t), wide = JA_WIDE.test(st), punct = JA_PUNCT.exec(st), plain = JA_PLAIN.exec(jaOut(st)), eng = jaEnglish(st);
      if (wide || punct) { r.dia++; r.usted++; flag(id, wide ? "full-width digits or letters (write Latin 0–9, A–Z)" : `Latin "${punct[0].slice(-1)}" for 。/、 after: ${punct[0].slice(0, -1)}`); }
      // A.A. Japan's fixed texts and Big Book lines are rightly in plain form; a segment that MIXES です・ます prose with a
      // plain-form sentence outside 「」 is the slip (an unquoted quote, or prose that lost its register)
      if (plain && /(?:です|ます|ません|でした|ました|ください)[。？！]/u.test(jaOut(st))) { r.usted++; flag(id, `plain form outside 「」 in です・ます prose: …${plain[0]}`); }
      if (eng.length) { r.english++; flag(id, `English left: ${eng.join(" ")}`); }
    }
    if (lang === "ru" && !code) {
      const st = strip(t), o = RU_OUT(st), ty = RU_TY.exec(o), vy = RU_VY.exec(o), q = ruQuote(st), mix = RU_MIX.exec(st), aa = RU_LATAA.exec(o), sp = /спонсор/iu.test(o), eng = ruEnglish(st);
      if (ty || vy) { r.usted++; flag(id, ty ? `register: «${ty[0]}» (the site says «вы»)` : `register: «${vy[0]}» capitalised mid-sentence (lower-case «вы»)`); }
      if (q || mix) { r.dia++; r.usted++; flag(id, q ? "quote marks: Russian uses «…» with „…“ inside" : `Latin letter inside a Cyrillic word: …${mix[0]}…`); }
      if (aa || sp) { r.usted++; flag(id, aa ? `«${aa[0]}» in Latin (Russian writes «АА»; fine in an English name)` : "«спонсор» (A.A. Russia says «наставник»)"); }
      if (eng.length) { r.english++; flag(id, `English left: ${eng.join(" ")}`); }
    }
    if (lang === "ar" && !code) {
      // ar: Arabic letters only, Western digits, Arabic punctuation, «…» quotes, «المرشد» for sponsor, 988 said
      // with the US/Canada split (i18n/ar/GLOSSARY.md). (fa's rules differ: ی ک and Persian digits.)
      const st = strip(t), o = RU_OUT(st);
      const fa = /[\u06cc\u06a9\u06c0\u200c]/.exec(st), dig = /[٠-٩۰-۹]/.exec(st), punct = /(?<=\p{Script=Arabic})\s?[,;?](?=\s?\p{Script=Arabic})/u.exec(st), q = /["“”]/.test(o);
      const kafil = /(?<!\p{L})(?:ال|و|ب|ل|لل|ف)?(?:كفيل|كفلاء|مكفول|كفالة|الكفالة)\p{L}*/u.exec(st);
      const c988 = /988/.test(st) && /(?<!\d)988(?!\d)/.test(strip(e)) && (/رسالة نصية|رسائل نصية|نصيًا|نصّيًا|أرسل رسالة/.test(st) || !/الولايات المتحدة/.test(st));
      const eng = ruEnglish(st);
      if (fa || dig) { r.dia++; r.usted++; flag(id, fa ? "Persian letter or ZWNJ (Arabic writes ي ك ة, no half-space)" : `digit «${dig[0]}»: Arabic here writes Western 0–9`); }
      if (punct || q) { r.dia++; r.usted++; flag(id, punct ? `Latin "${punct[0].trim()}" between Arabic words (، ؛ ؟)` : "quote marks: Arabic uses «…»"); }
      if (kafil) { r.usted++; flag(id, `«${kafil[0]}»: sponsor is «المرشد»`); }
      if (c988) { r.usted++; flag(id, "988: say it by call, US apart from Canada, with the interpreter (GLOSSARY crisis table)"); }
      if (eng.length) { r.english++; flag(id, `English left: ${eng.join(" ")}`); }
    }
    if (lang === "tr" && !code) {
      // tr: siz, “…” and ’, «basamak», «rehber», «Tanrı», 988 by call with the US apart (i18n/tr/GLOSSARY.md)
      const st = strip(t), o = TR_OUT(st), sen = TR_SEN.exec(o), siz = TR_SIZ.exec(o), adim = TR_ADIM.exec(st), asc = TR_ASCII.exec(st);
      const apo = /[A-Za-z0-9.]'(?=\p{Ll})/u.exec(st), q = /[«»"]/.test(o), sp = /sponsor/iu.exec(o), allah = /(?<!\p{L})Allah/u.exec(o);
      const c988 = /(?<!\d)988(?!\d)/.test(strip(e)) && /988/.test(st) && (/mesaj at|kısa mesaj|SMS|metin gönder|yazışarak/iu.test(st) || !/ABD/.test(st));
      if (sen || siz) { r.usted++; flag(id, sen ? `register: «${sen[0]}» (the site says siz; a prayer to God may say «sana»)` : `register: «${siz[0]}» capitalised mid-sentence (lower-case siz)`); }
      if (adim) { r.usted++; flag(id, `«${adim[0]}»: a Step is «basamak»`); }
      if (asc || apo || q) { r.dia++; r.usted++; flag(id, asc ? `ASCII-ized: «${asc[0]}» (ç ğ ı ö ş ü)` : apo ? `ASCII apostrophe: …${apo[0]}… (’)` : "quote marks: Turkish uses “…” (‘…’ inside)"); }
      if (sp || allah) { r.usted++; flag(id, sp ? "«sponsor» (A.A. Türkiye says «rehber»)" : "«Allah» (the site says «Tanrı»)"); }
      if (c988) { r.usted++; flag(id, "988: by call, in the US (ABD), with a Turkish interpreter; Canada «tercüman bulunabilir»"); }
    }
    if (lang === "he" && !code) {
      // he (wave helang1): plural אתם, «א.א.», no niqqud or direction marks, the pamphlets' Steps, «ספונסר», 988 with the US/Canada
      // split (i18n/he/GLOSSARY.md, CHECKED-he). Flags to read, not rulings: «אתה» can be right in a first-person quote.
      const st = strip(t);
      const sing = /(?<!\p{L})(?:אתה|את\/ה|אתה\/את)(?!\p{L})|\p{Script=Hebrew}\.(?:ת|ה|י|ות)(?!\p{L})|\p{Script=Hebrew}\/(?:ה|ת|ית|ות)(?!\p{L})/u.exec(st);
      const latAA = /\p{Script=Hebrew}[\s"'-]*A\.A\.(?![A-Za-z])(?!\s+[A-Z][a-z])|(?<![A-Za-z.])A\.A\.[\s"'-]*\p{Script=Hebrew}/u.exec(st); // A.A. against Hebrew, not inside an English title ("A.A. Comes of Age")
      const marks = /[\u0591-\u05C7\u200E\u200F\u202A-\u202E\u0600-\u06FF]/u.exec(st.replace(/אֵל/g, ""));
      const naw = /בשורה זו|ביקשנוהו|חונך|חונכות/.exec(st);
      const c988 = /(?<!\d)988(?!\d)/.test(strip(e)) && /988/.test(st) && (/הודעה|הודעת|SMS|טקסט|צ'אט/.test(st) || !/ארצות הברית/.test(st));
      const eng = ruEnglish(st);
      if (sing) { r.usted++; flag(id, `address: «${sing[0]}» (the site says «אתם»; never slash or dot forms)`); }
      if (latAA || marks) { r.dia++; r.usted++; flag(id, latAA ? "Latin «A.A.» in Hebrew text: write «א.א.»" : `niqqud, a direction mark or a Persian/Arabic letter (U+${marks[0].codePointAt(0).toString(16).toUpperCase()})`); }
      if (naw) { r.usted++; flag(id, `«${naw[0]}»: not our wording (the pamphlets' Steps; sponsor is «ספונסר»)`); }
      if (c988) { r.usted++; flag(id, "988: by call, the US apart from Canada, with the interpreter (GLOSSARY crisis table); never by text"); }
      if (eng.length) { r.english++; flag(id, `English left: ${eng.join(" ")}`); }
    }
    if (lang === "pl" && !code) {
      const bare = strip(t).match(PL_BARE) ?? [];
      const plain = tw.length >= 10 && !PL_DIA.test(strip(t));
      if (bare.length || plain) { r.dia++; r.usted++; flag(id, bare.length ? `diacritics: ${bare.slice(0, 3).join(", ")}` : "diacritics: none in a long segment"); }
    }
  }
  const per = (x) => (100 * x) / Math.max(1, r.done);
  const gloss = r.gAll ? r.gHit / r.gAll : 1;
  r.score = Math.max(0, Math.round(100 - per(r.tags) * 5 - per(r.same) * 3 - per(r.english) * 2 - per(r.short) * 2 - per(r.numbers) - per(r.dia) * 2 - (1 - gloss) * 30 - (r.done < r.n ? 30 * (1 - r.done / r.n) : 0)));
  r.glossary = r.gAll ? `${Math.round(gloss * 100)}% of ${r.gAll}` : "–";
  rows.push(r);
  report[`${f.label}:${f.batch}`] = { ...r, flags };
}

rows.sort((a, b) => a.score - b.score);
const pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n);
console.log(`${lang}: ${rows.length} file(s)${useBranches ? ` from origin/${pre}* branches` : ""}, weakest first.\n`);
console.log(pad("line", 9) + pad("batch", 20) + lp("score", 6) + lp("done", 12) + lp("tags", 6) + lp("same", 6) + lp("engl", 6) + lp("short", 6) + lp("nums", 6) + lp(lang === "es" ? "usted" : "reg", 6) + "  glossary");
for (const r of rows) console.log(pad(r.line, 9) + pad(r.batch, 20) + lp(r.err ? "ERR" : r.score, 6) + lp(`${r.done}/${r.n}`, 12) + lp(r.tags, 6) + lp(r.same, 6) + lp(r.english, 6) + lp(r.short, 6) + lp(r.numbers, 6) + lp(r.usted, 6) + "  " + r.glossary + (r.err ? `  (${r.err})` : ""));
if (outAt) { writeJson(path.resolve(ROOT, outAt), report); console.log(`\nflagged segments → ${outAt}`); }
