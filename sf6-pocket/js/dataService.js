import { parseLeadingFrame } from './notation.js';

const FAT_RAW_URL =
  'https://raw.githubusercontent.com/D4RKONION/FAT/main/src/js/constants/framedata/SF6FrameData.json';

const DB_NAME = 'sf6-pocket-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';

const LS_KEYS = {
  pins: 'sf6p_pinned_mains',
  activeChar: 'sf6p_active_char',
  notation: 'sf6p_notation',
  customCombos: 'sf6p_custom_combos',
  syncMeta: 'sf6p_sync_meta'
};

// Accurate character slug overrides for public SF6 websites
const SUPERCOMBO_SLUGS = {
  'C.Viper': 'C._Viper',
  'Dee Jay': 'Dee_Jay',
  'E.Honda': 'E._Honda',
  'M.Bison': 'M.Bison',
  'A.K.I.': 'A.K.I.'
};

const CAPCOM_SLUGS = {
  'A.K.I.': 'aki',
  'Akuma': 'gouki_akuma',
  'C.Viper': 'cviper',
  'Chun-Li': 'chunli',
  'Dee Jay': 'deejay',
  'E.Honda': 'ehonda',
  'M.Bison': 'vega_mbison'
};

// Official Capcom SF6 character select headshot filenames (select_character<N>.png)
const CAPCOM_PORTRAIT_FILES = {
  'Ryu': 'select_character1.png',
  'Luke': 'select_character2.png',
  'Jamie': 'select_character3.png',
  'Chun-Li': 'select_character4.png',
  'Guile': 'select_character5.png',
  'Kimberly': 'select_character6.png',
  'Juri': 'select_character7.png',
  'Ken': 'select_character8.png',
  'Blanka': 'select_character9.png',
  'Dhalsim': 'select_character10.png',
  'E.Honda': 'select_character11.png',
  'Dee Jay': 'select_character12.png',
  'Manon': 'select_character13.png',
  'Marisa': 'select_character14.png',
  'JP': 'select_character15.png',
  'Zangief': 'select_character16.png',
  'Lily': 'select_character17.png',
  'Cammy': 'select_character18.png',
  'Rashid': 'select_character19.png',
  'A.K.I.': 'select_character20.png',
  'Ed': 'select_character21.png',
  'Akuma': 'select_character22_gouki.png',
  'M.Bison': 'select_character23_vega.png',
  'Terry': 'select_character24.png',
  'Mai': 'select_character25.png',
  'Elena': 'select_character26.png',
  'Sagat': 'select_character27.png',
  'C.Viper': 'select_character28.png',
  'Alex': 'select_character29.png',
  'Ingrid': 'select_character30.png',
  'Yasmine': 'select_character31.png',
  'Arjun': 'select_character32.png'
};

export function getCharacterPortraitUrl(charName) {
  const file = CAPCOM_PORTRAIT_FILES[charName];
  if (!file) return '';
  return `https://www.streetfighter.com/6/assets/images/character/${file}`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(key, value) {
  try {
    const db = await openDb();
    if (!db) return false;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadFrameData() {
  const cached = await idbGet('fat_sf6_framedata');
  if (cached && typeof cached === 'object' && cached.Ryu) {
    return { data: cached, source: 'cache' };
  }
  const res = await fetch('./data/SF6FrameData.json');
  if (!res.ok) throw new Error('Failed to load bundled SF6FrameData.json');
  const data = await res.json();
  return { data, source: 'bundled' };
}

export async function loadCuratedCombos() {
  try {
    const res = await fetch('./data/combos.json');
    if (!res.ok) return {};
    return await res.json();
  } catch {
    return {};
  }
}

export async function syncLiveFatData() {
  const res = await fetch(FAT_RAW_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`GitHub returned ${res.status}`);
  }
  const json = await res.json();
  if (!json || !json.Ryu || !json.Ryu.moves) {
    throw new Error('Unexpected FAT JSON payload');
  }
  await idbSet('fat_sf6_framedata', json);
  const meta = {
    syncedAt: new Date().toISOString(),
    characterCount: Object.keys(json).length
  };
  localStorage.setItem(LS_KEYS.syncMeta, JSON.stringify(meta));
  return { data: json, meta };
}

export function getSyncMeta() {
  try {
    const raw = localStorage.getItem(LS_KEYS.syncMeta);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getPinnedMains() {
  try {
    const raw = localStorage.getItem(LS_KEYS.pins);
    const arr = raw ? JSON.parse(raw) : ['Ryu'];
    return Array.isArray(arr) && arr.length ? arr : ['Ryu'];
  } catch {
    return ['Ryu'];
  }
}

export function savePinnedMains(pins) {
  localStorage.setItem(LS_KEYS.pins, JSON.stringify(pins));
}

export function getSavedActiveChar() {
  return localStorage.getItem(LS_KEYS.activeChar) || 'Ryu';
}

export function saveActiveChar(name) {
  localStorage.setItem(LS_KEYS.activeChar, name);
}

export function getSavedNotation() {
  return localStorage.getItem(LS_KEYS.notation) || 'classic';
}

export function saveNotation(mode) {
  localStorage.setItem(LS_KEYS.notation, mode);
}

export function getAllCustomCombos() {
  try {
    const raw = localStorage.getItem(LS_KEYS.customCombos);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveAllCustomCombos(map) {
  localStorage.setItem(LS_KEYS.customCombos, JSON.stringify(map));
}

export function getCharacterPublicLinks(charName) {
  const scSlug = SUPERCOMBO_SLUGS[charName] || charName.replace(/\s+/g, '_');
  const capSlug =
    CAPCOM_SLUGS[charName] || charName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const fatSlug = encodeURIComponent(charName);
  const ehSlug = charName.toLowerCase().replace(/[^a-z0-9]/g, '');

  return [
    {
      site: 'SuperCombo Wiki',
      desc: 'Community Bible: frame data, hitboxes, combos, oki & matchup guides.',
      links: [
        { label: 'Overview', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}` },
        { label: 'Frame Data', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Frame_Data` },
        { label: 'Combos', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Combos` },
        { label: 'Strategy', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Strategy` }
      ]
    },
    {
      site: 'Capcom Official SF6 & Buckler',
      desc: 'First-party Capcom frame tables, command lists, and player stats.',
      links: [
        { label: 'Official Frame Data', url: `https://www.streetfighter.com/6/character/${capSlug}/frame.html` },
        { label: 'Command List', url: `https://www.streetfighter.com/6/character/${capSlug}/command.html` },
        { label: "Buckler's Boot Camp", url: 'https://www.streetfighter.com/6/buckler/' }
      ]
    },
    {
      site: 'FAT Online (Full Meter)',
      desc: 'Full spreadsheet frame tables, punish calculator & move comparisons.',
      links: [
        { label: `${charName} on FAT`, url: `https://fullmeter.com/fatonline/#/framedata/SF6/${fatSlug}` },
        { label: 'FAT GitHub Source', url: 'https://github.com/D4RKONION/FAT' }
      ]
    },
    {
      site: 'EventHubs & Guides',
      desc: 'Quick tier discussions, matchup polls, and player tips.',
      links: [
        { label: 'EventHubs Character', url: `https://www.eventhubs.com/moves/sf6/${ehSlug}/` },
        { label: 'SF6 Wiki Search', url: `https://streetfighter.fandom.com/wiki/Special:Search?query=${fatSlug}+SF6` }
      ]
    }
  ];
}

export async function getCachedSuperComboCombos(charName) {
  const cached = await idbGet(`sc_combos_${charName}`);
  return Array.isArray(cached) ? cached : [];
}

/**
 * Fetches character combos from SuperCombo MediaWiki API (CORS-enabled with origin=*)
 * and extracts concise combo strings into Pocket Combo cards.
 */
export async function pullSuperComboCombos(charName) {
  const scSlug = SUPERCOMBO_SLUGS[charName] || charName.replace(/\s+/g, '_');
  const pagesToTry = [
    `Street_Fighter_6/${scSlug}/Combos`,
    `Street_Fighter_6/${scSlug}`
  ];

  let html = '';
  let usedPage = '';
  for (const page of pagesToTry) {
    const apiUrl = `https://wiki.supercombo.gg/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&origin=*`;
    const res = await fetch(apiUrl);
    if (!res.ok) continue;
    const payload = await res.json();
    if (payload?.parse?.text?.['*']) {
      html = payload.parse.text['*'];
      usedPage = page;
      break;
    }
  }

  if (!html) {
    throw new Error('SuperCombo page unavailable or blocked.');
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const extracted = [];
  const seen = new Set();

  // Extract from wiki tables (common for Combo pages)
  doc.querySelectorAll('table tr').forEach((tr) => {
    const cells = Array.from(tr.querySelectorAll('td')).map((td) =>
      td.textContent.replace(/\s+/g, ' ').trim()
    );
    if (cells.length >= 2 && cells[0].length > 5 && /[>~]|xx|LP|MP|HP|LK|MK|HK|SA/i.test(cells[0])) {
      const route = cells[0];
      if (seen.has(route)) return;
      seen.add(route);
      extracted.push({
        id: `sc-${extracted.length}`,
        category: 'SuperCombo Wiki',
        title: cells[2] ? cells[2].slice(0, 48) : 'Wiki Route',
        route,
        dmg: /^\d{3,4}/.test(cells[1]) ? cells[1] : '',
        cost: '',
        notes: cells.slice(1).filter(Boolean).join(' · ').slice(0, 140),
        source: 'SuperCombo'
      });
    }
  });

  // Also check <li> elements containing combo notation if few table rows found
  if (extracted.length < 4) {
    doc.querySelectorAll('li').forEach((li) => {
      const txt = li.textContent.replace(/\s+/g, ' ').trim();
      if (
        txt.length >= 10 &&
        txt.length <= 160 &&
        />/.test(txt) &&
        /(LP|MP|HP|LK|MK|HK|SA[123]|DRC|DR)/i.test(txt)
      ) {
        if (seen.has(txt)) return;
        seen.add(txt);
        extracted.push({
          id: `sc-${extracted.length}`,
          category: 'SuperCombo Wiki',
          title: 'Wiki Combo',
          route: txt,
          dmg: '',
          cost: '',
          notes: `Pulled from ${usedPage}`,
          source: 'SuperCombo'
        });
      }
    });
  }

  const trimmed = extracted.slice(0, 18);
  if (trimmed.length) {
    await idbSet(`sc_combos_${charName}`, trimmed);
  }
  return { combos: trimmed, page: usedPage };
}

/**
 * Normalizes a character's moves across all stance/install categories into a clean array.
 */
export function getCharacterMoves(charObj) {
  if (!charObj || !charObj.moves) return [];
  const all = [];
  for (const [stance, moveMap] of Object.entries(charObj.moves)) {
    if (!moveMap || typeof moveMap !== 'object') continue;
    for (const [key, move] of Object.entries(moveMap)) {
      if (!move || typeof move !== 'object') continue;
      if (move.moveType === 'taunt') continue;
      all.push({
        ...move,
        _key: key,
        _stance: stance
      });
    }
  }
  all.sort((a, b) => (a.i ?? 999) - (b.i ?? 999));
  return all;
}

/**
 * Generates baseline starter combos directly from a character's actual frame data
 * so every single fighter (all 32, including newest DLC) has useful routes immediately.
 */
export function buildAutoStarterCombos(charName, moves) {
  const cancelableLight = moves.find(
    (m) =>
      m.moveType === 'normal' &&
      m._stance === 'normal' &&
      (parseLeadingFrame(m.startup) ?? 99) <= 4 &&
      Array.isArray(m.xx) &&
      m.xx.includes('sp')
  );
  const cancelableCrMk = moves.find(
    (m) =>
      m._stance === 'normal' &&
      (m.numCmd === '2MK' || m.numCmd === '2MP') &&
      Array.isArray(m.xx) &&
      m.xx.includes('sp')
  );
  const heavyNormal = moves.find(
    (m) =>
      m._stance === 'normal' &&
      m.moveType === 'normal' &&
      ['5HP', '2HP', '5HK'].includes(m.numCmd) &&
      Array.isArray(m.xx) &&
      m.xx.includes('sp')
  );
  const fastSpecial = moves.find(
    (m) =>
      (m.moveType === 'special' || m.moveType === 'movement-special') &&
      m._stance === 'normal' &&
      (parseLeadingFrame(m.startup) ?? 99) <= 18 &&
      !/OD/i.test(m.moveName) &&
      m.dmg
  );
  const level3 = moves.find(
    (m) =>
      m.moveType === 'super' &&
      /SA3|CA|Level 3|Critical Art/i.test(`${m.moveName} ${(m.extraInfo || []).join(' ')}`)
  ) || moves.filter((m) => m.moveType === 'super').pop();

  const starterLight = cancelableLight ? cancelableLight.numCmd : '2LP';
  const starterMid = cancelableCrMk ? cancelableCrMk.numCmd : '2MK';
  const starterHeavy = heavyNormal ? heavyNormal.numCmd : '5HP';
  const spCmd = fastSpecial ? `${fastSpecial.numCmd} (${fastSpecial.moveName})` : 'Special';
  const saCmd = level3 ? `${level3.numCmd} (${level3.moveName})` : 'SA3';

  return [
    {
      id: `auto-1-${charName}`,
      category: 'Fast Confirm',
      title: '4f Light Jab Confirm',
      route: `${starterLight} > ${starterLight} xx ${spCmd}`,
      dmg: '~1300-1700',
      cost: '0 Drive',
      notes: 'Auto-built from frame data. Hit-confirm during the second light.'
    },
    {
      id: `auto-2-${charName}`,
      category: 'Drive Rush Cancel',
      title: 'Cancelable Poke into DRC',
      route: `${starterMid} xx DRC > ${starterHeavy} xx ${spCmd}`,
      dmg: '~2400-2900',
      cost: '3 Drive',
      notes: 'Reliable midscreen meter-burn for corner carry and oki.'
    },
    {
      id: `auto-3-${charName}`,
      category: 'Punish Counter',
      title: 'Blocked Reversal / Heavy Punish',
      route: `${starterHeavy} (PC) xx ${spCmd} xx ${saCmd}`,
      dmg: '~4200+',
      cost: '3 Super',
      notes: 'Use on blocked invincible OD reversals or whiffed supers.'
    }
  ];
}
