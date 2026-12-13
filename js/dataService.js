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


// Fighter headshots (200x200 PNG) from the FAT project, named exactly like the
// frame data keys. Loaded by link, not copied into this repo, since the art is Capcom's.
const PORTRAIT_BASE =
  'https://raw.githubusercontent.com/D4RKONION/FAT/main/public/assets/images/characters/sf6/';

export function getCharacterPortraitUrl(charName) {
  if (!charName) return '';
  return `${PORTRAIT_BASE}${encodeURIComponent(charName)}.png`;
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
  const fatSlug = encodeURIComponent(charName);
  const ehSlug = charName.toLowerCase().replace(/[^a-z0-9]/g, '');

  return [
    {
      site: 'SuperCombo Wiki',
      desc: 'Community Bible: frame data, hitboxes, combos, oki & matchup guides.',
      links: [
        { label: 'Overview', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}` },
        { label: 'Frame Data', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Frame_data` },
        { label: 'Combos', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Combos` },
        { label: 'Strategy', url: `https://wiki.supercombo.gg/w/Street_Fighter_6/${scSlug}/Strategy` }
      ]
    },
    {
      site: 'Capcom Official SF6 & Buckler',
      desc: 'First-party Capcom character pages (frame data and command lists live under each fighter) and player stats.',
      links: [
        { label: 'Official Character Pages', url: 'https://www.streetfighter.com/6/character' },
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
