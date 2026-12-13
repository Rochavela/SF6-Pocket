#!/usr/bin/env node
/**
 * Builds data/sc-combos.json: a short, readable set of combos per fighter,
 * taken from each fighter's SuperCombo Wiki "Combos" page.
 *
 * Runs on GitHub Actions (see .github/workflows/supercombo-combos.yml). It
 * reads the pages through the wiki's public MediaWiki API, keeps a few combos
 * from each section, strips wiki markup and shortens long notes.
 *
 * Usage: node scripts/supercombo-combos.mjs [Fighter ...]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const API = 'https://wiki.supercombo.gg/api.php';
const PAGE_URL = 'https://wiki.supercombo.gg/w/';
const PER_SECTION = 3;
const PER_FIGHTER = 12;
const NOTE_MAX = 140;

// SuperCombo page names, where they differ from the frame data name.
const PAGE_NAME_CANDIDATES = {
  'E.Honda': ['E.Honda', 'E._Honda'],
  'C.Viper': ['C.Viper', 'C._Viper'],
  'M.Bison': ['M.Bison', 'M._Bison']
};

/* ---------------- wikitext parsing ---------------- */

// Returns the index just past the "}}" that closes the template opened at `start`.
function templateEnd(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === '{' && text[i + 1] === '{') {
      depth++;
      i++;
    } else if (text[i] === '}' && text[i + 1] === '}') {
      depth--;
      i++;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

// Splits "Name | a = 1 | b = {{x|y}}" on top-level pipes only.
function splitParams(body) {
  const parts = [];
  let depthCurly = 0;
  let depthSquare = 0;
  let current = '';
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '{{') { depthCurly++; current += two; i++; continue; }
    if (two === '}}') { depthCurly--; current += two; i++; continue; }
    if (two === '[[') { depthSquare++; current += two; i++; continue; }
    if (two === ']]') { depthSquare--; current += two; i++; continue; }
    if (body[i] === '|' && depthCurly === 0 && depthSquare === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += body[i];
  }
  parts.push(current);
  const params = {};
  for (const part of parts.slice(1)) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    params[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
  }
  return params;
}

// Wiki markup -> plain text.
export function cleanWikitext(text, { lineBreak = ' ' } = {}) {
  let s = String(text ?? '');
  for (let pass = 0; pass < 4; pass++) {
    s = s.replace(/\{\{\s*clr\s*\|[^|{}]*\|([^{}]*)\}\}/gi, '$1');
    s = s.replace(/\{\{\s*(?:drive|super)[^{}]*\}\}/gi, '');
    s = s.replace(/\{\{[^{}]*\}\}/g, '');
  }
  return s
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1')
    .replace(/<br\s*\/?>/gi, lineBreak)
    .replace(/<[^>]+>/g, '')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/[\u3164\u200b\u00a0]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, lineBreak)
    .trim();
}

function shorten(text, max) {
  if (text.length <= max) return text;
  const firstSentence = text.match(/^.*?[.!?](\s|$)/);
  if (firstSentence && firstSentence[0].trim().length <= max) return firstSentence[0].trim();
  return text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

function prettySection(heading) {
  return heading
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bSa\b/g, 'SA')
    .replace(/\bDi\b/g, 'DI')
    .replace(/\bDr\b/g, 'DR')
    .replace(/\bOd\b/g, 'OD')
    .replace(/\bBnb'?s?\b/g, 'BnBs')
    .replace(/\bPc\b/g, 'PC')
    .replace(/\bCh\b/g, 'CH');
}

// Drive cost is written as repeated {{drive sf6}} icons, "{{drive sf6}}x3",
// a plain number, "-", or text like "-3 Drive".
export function parseDrive(raw) {
  const text = String(raw ?? '');
  const icons = (text.match(/\{\{\s*drive sf6\s*\}\}/gi) || []).length;
  const times = text.match(/\}\}\s*x\s*(\d+(?:\.\d+)?)/i);
  if (icons) return String(times ? Number(times[1]) * icons : icons);
  const plain = cleanWikitext(text);
  const num = plain.match(/^-?\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+)?)\s*(?:drive|bars?)?$/i);
  if (num) return num[1].replace(/\s+/g, '');
  if (/^[-–—]?$/.test(plain)) return '0';
  return plain;
}

function headingAt(headings, pos) {
  return [...headings].reverse().find((x) => x.index < pos)?.title || 'Combos';
}

function makeItem(heading, fields) {
  const route = cleanWikitext(fields.combo, { lineBreak: ' / ' }).replace(/\s*\/\s*\.\.\.\s*$/, '');
  if (!route || route.length > 160) return null;
  return {
    section: prettySection(heading),
    route,
    position: cleanWikitext(fields.position),
    damage: cleanWikitext(fields.damage, { lineBreak: ' / ' }),
    drive: parseDrive(fields.drive),
    super: cleanWikitext(fields.super).replace(/^[-–—]$/, '0'),
    difficulty: cleanWikitext(fields.difficulty),
    notes: shorten(cleanWikitext(fields.notes), NOTE_MAX),
    modern: /modern/i.test(heading)
  };
}

// {{Name | a = .. | b = ..}} templates, in page order
function templateItems(wikitext, name, headings, toFields) {
  const out = [];
  const re = new RegExp(`\\{\\{\\s*${name}\\b`, 'g');
  let m;
  while ((m = re.exec(wikitext))) {
    const end = templateEnd(wikitext, m.index);
    if (end === -1) break;
    const params = splitParams(wikitext.slice(m.index + 2, end - 2));
    const item = makeItem(headingAt(headings, m.index), toFields(params));
    if (item) out.push({ pos: m.index, item });
    re.lastIndex = end;
  }
  return out;
}

// Splits a table row on "||" outside templates and links.
function splitCells(row) {
  const cells = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < row.length; i++) {
    const two = row.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; current += two; i++; continue; }
    if (two === '}}' || two === ']]') { depth--; current += two; i++; continue; }
    if (two === '||' && depth === 0) { cells.push(current); current = ''; i++; continue; }
    current += row[i];
  }
  cells.push(current);
  // drop "style=..." cell attributes ("style="x" | value")
  return cells.map((c) => c.replace(/^\s*[a-z-]+\s*=\s*"[^"]*"\s*\|(?!\|)/i, '').trim());
}

const COLUMN_NAMES = [
  ['combo', /^(combo|route|recipe)/i],
  ['drive', /^(d|drive|dg|drive gauge)$/i],
  ['super', /^(s|sa|super|super art|meter)$/i],
  ['damage', /^(damage|dmg)/i],
  ['difficulty', /^(difficulty|diff)/i],
  ['position', /^(position|location|pos)/i],
  ['notes', /^(notes?|comments?|description)/i]
];

// Plain {| class="wikitable" |} tables with a "Combo" column
function tableItems(wikitext, headings) {
  const out = [];
  const re = /\{\|[^\n]*\n([\s\S]*?)\n\|\}/g;
  let m;
  while ((m = re.exec(wikitext))) {
    const rows = m[1].split(/\n\|-[^\n]*/);
    let columns = null;
    for (const rawRow of rows) {
      const row = rawRow.trim();
      if (!row || row.startsWith('|+')) continue;
      if (row.startsWith('!')) {
        const names = row.replace(/^!/, '').split(/!!|\n!/).map((h) => cleanWikitext(h.replace(/^[^|]*\|(?!\|)/, (x) => (x.includes('=') ? '' : x))));
        columns = names.map((n) => (COLUMN_NAMES.find(([, r]) => r.test(n.trim())) || [null])[0]);
        continue;
      }
      if (!columns || !columns.includes('combo')) continue;
      const cells = splitCells(row.replace(/^\|/, '').replace(/\n\|/g, '||'));
      const fields = {};
      columns.forEach((key, i) => {
        if (key && cells[i] !== undefined && fields[key] === undefined) fields[key] = cells[i];
      });
      const item = makeItem(headingAt(headings, m.index), fields);
      if (item) out.push({ pos: m.index, item });
    }
  }
  return out;
}

export function parseCombos(wikitext) {
  const headingRe = /^==+\s*(.*?)\s*==+\s*$/gm;
  const headings = [];
  let h;
  while ((h = headingRe.exec(wikitext))) headings.push({ index: h.index, title: cleanWikitext(h[1]) });

  const found = [
    ...templateItems(wikitext, 'SF6-ComboTableItem', headings, (p) => p),
    ...templateItems(wikitext, 'TheoryBox', headings, (p) => ({
      combo: p.recipe,
      damage: p.damage,
      drive: /drive/i.test(p.meter || '') ? p.meter : '',
      super: /super/i.test(p.meter || '') ? p.meter.replace(/super.*/i, '') : '',
      difficulty: p.difficulty,
      notes: p.oneliner || p.title
    })),
    ...tableItems(wikitext, headings)
  ];
  return found.sort((a, b) => a.pos - b.pos).map((x) => x.item);
}

// A few from each section, up to PER_FIGHTER, so every fighter gets a short list.
export function pickBiteSize(items) {
  const bySection = new Map();
  for (const item of items) {
    if (!bySection.has(item.section)) bySection.set(item.section, []);
    bySection.get(item.section).push(item);
  }
  const classic = [];
  const modern = [];
  for (const list of bySection.values()) {
    const target = list[0].modern ? modern : classic;
    target.push(...list.slice(0, PER_SECTION));
  }
  return [...classic.slice(0, PER_FIGHTER), ...modern.slice(0, PER_SECTION * 2)];
}

/* ---------------- fetching ---------------- */

async function fetchWikitext(pageName) {
  const url = `${API}?action=parse&page=${encodeURIComponent(pageName)}&prop=wikitext&redirects=1&format=json&formatversion=2`;
  const res = await fetch(url, { headers: { 'User-Agent': 'SF6-Pocket combo sync (GitHub Actions; weekly)' } });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  return json?.parse?.wikitext ? { title: json.parse.title, wikitext: json.parse.wikitext } : null;
}

async function combosFor(fighter) {
  const names = PAGE_NAME_CANDIDATES[fighter] || [fighter.replace(/\s+/g, '_')];
  for (const name of names) {
    const page = await fetchWikitext(`Street_Fighter_6/${name}/Combos`);
    if (!page) continue;
    const combos = pickBiteSize(parseCombos(page.wikitext));
    if (combos.length) {
      return { source: PAGE_URL + page.title.replace(/ /g, '_'), combos };
    }
  }
  return null;
}

async function main() {
  const frameData = JSON.parse(await readFile(new URL('../data/SF6FrameData.json', import.meta.url), 'utf8'));
  const only = process.argv.slice(2);
  const fighters = only.length ? only : Object.keys(frameData).sort();
  const out = { updated: new Date().toISOString().slice(0, 10), license: 'Combo text from SuperCombo Wiki (wiki.supercombo.gg); see each source link.', fighters: {} };
  const missing = [];
  for (const fighter of fighters) {
    try {
      const result = await combosFor(fighter);
      if (result) out.fighters[fighter] = result;
      else missing.push(fighter);
    } catch (err) {
      missing.push(`${fighter} (${err.message})`);
    }
    await new Promise((r) => setTimeout(r, 1500)); // be gentle with the wiki
  }
  const count = Object.values(out.fighters).reduce((n, f) => n + f.combos.length, 0);
  console.log(`Got ${count} combos for ${Object.keys(out.fighters).length} fighters.`);
  if (missing.length) console.log(`No combos found for: ${missing.join(', ')}`);
  if (!Object.keys(out.fighters).length) {
    console.error('Nothing fetched; leaving data/sc-combos.json unchanged.');
    process.exit(1);
  }
  await writeFile(new URL('../data/sc-combos.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
