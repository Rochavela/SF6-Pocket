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
    .replace(/\bOd\b/g, 'OD');
}

export function parseCombos(wikitext) {
  const items = [];
  const headingRe = /^==+\s*(.*?)\s*==+\s*$/gm;
  const headings = [];
  let h;
  while ((h = headingRe.exec(wikitext))) headings.push({ index: h.index, title: cleanWikitext(h[1]) });

  const marker = '{{SF6-ComboTableItem';
  let pos = 0;
  while ((pos = wikitext.indexOf(marker, pos)) !== -1) {
    const end = templateEnd(wikitext, pos);
    if (end === -1) break;
    const params = splitParams(wikitext.slice(pos + 2, end - 2));
    const heading = [...headings].reverse().find((x) => x.index < pos)?.title || 'Combos';
    const route = cleanWikitext(params.combo, { lineBreak: ' / ' });
    if (route) {
      items.push({
        section: prettySection(heading),
        route,
        position: cleanWikitext(params.position),
        damage: cleanWikitext(params.damage),
        drive: cleanWikitext(params.drive),
        super: cleanWikitext(params.super),
        difficulty: cleanWikitext(params.difficulty),
        notes: shorten(cleanWikitext(params.notes), NOTE_MAX),
        modern: /modern/i.test(heading)
      });
    }
    pos = end;
  }
  return items;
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
