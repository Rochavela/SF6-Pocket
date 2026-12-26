import {
  formatMoveInput,
  formatComboRoute,
  formatFrameVal,
  formatStartupVal,
  getFrameTone,
  renderColoredInputHtml,
  parseLeadingFrame
} from './notation.js';
import {
  loadFrameData,
  loadCuratedCombos,
  syncLiveFatData,
  getSyncMeta,
  getPinnedMains,
  savePinnedMains,
  getSavedActiveChar,
  saveActiveChar,
  getSavedNotation,
  saveNotation,
  getAllCustomCombos,
  saveAllCustomCombos,
  getCharacterPublicLinks,
  getCharacterPortraitUrl,
  loadSuperComboCombos,
  getCharacterMoves,
  cleanNotes
} from './dataService.js';
import { getMoveImageCandidates, getWikiFrameDataUrl } from './moveImages.js';

const state = {
  frameData: {},
  curatedCombos: {},
  customCombos: getAllCustomCombos(),
  superCombo: {},
  characters: [],
  activeChar: getSavedActiveChar(),
  pinnedMains: getPinnedMains(),
  notation: getSavedNotation(),
  activeTab: 'moves',
  activeCategory: 'all',
  activeFilters: new Set(),
  searchQuery: '',
  punishAttacker: getPinnedMains()[0] || 'Ryu',
  punishDefender: getSavedActiveChar(),
  punishMinus: 4
};

// DOM References
const els = {
  dataStatusBadge: document.getElementById('dataStatusBadge'),
  activeCharAvatar: document.getElementById('activeCharAvatar'),
  activeCharName: document.getElementById('activeCharName'),
  activeCharMeta: document.getElementById('activeCharMeta'),
  charPickerBtn: document.getElementById('charPickerBtn'),
  pinMainBtn: document.getElementById('pinMainBtn'),
  quickMainSwitchBtn: document.getElementById('quickMainSwitchBtn'),
  sidebarMains: document.getElementById('sidebarMains'),
  globalSearch: document.getElementById('globalSearch'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  fighterQuickStats: document.getElementById('fighterQuickStats'),
  fighterQuickLinks: document.getElementById('fighterQuickLinks'),
  moveCategoryBar: document.getElementById('moveCategoryBar'),
  moveFilterChips: document.getElementById('moveFilterChips'),
  movesCountMeta: document.getElementById('movesCountMeta'),
  movesList: document.getElementById('movesList'),
  combosSubtitle: document.getElementById('combosSubtitle'),
  combosContainer: document.getElementById('combosContainer'),
  addComboBtn: document.getElementById('addComboBtn'),
  punishAttackerSelect: document.getElementById('punishAttackerSelect'),
  punishDefenderSelect: document.getElementById('punishDefenderSelect'),
  minusPresetPills: document.getElementById('minusPresetPills'),
  punishResultsTitle: document.getElementById('punishResultsTitle'),
  punishMovesList: document.getElementById('punishMovesList'),
  oppPunishableTitle: document.getElementById('oppPunishableTitle'),
  oppPunishableList: document.getElementById('oppPunishableList'),
  sourcesCharLabel: document.getElementById('sourcesCharLabel'),
  sourcesGrid: document.getElementById('sourcesGrid'),
  syncDetailsText: document.getElementById('syncDetailsText'),
  charModal: document.getElementById('charModal'),
  charFilterInput: document.getElementById('charFilterInput'),
  charGrid: document.getElementById('charGrid'),
  moveModal: document.getElementById('moveModal'),
  moveModalInput: document.getElementById('moveModalInput'),
  moveModalTitle: document.getElementById('moveModalTitle'),
  moveModalBody: document.getElementById('moveModalBody'),
  comboModal: document.getElementById('comboModal'),
  comboForm: document.getElementById('comboForm'),
  toast: document.getElementById('toast')
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// For links built from outside data: https only, escaped for use in an attribute.
function safeHref(url) {
  return /^https:\/\//i.test(String(url ?? '')) ? escapeHtml(url) : '#';
}

function getFighterCode(charName) {
  const code = state.frameData[charName]?.stats?.threeLetterCode;
  if (code) return code;
  return charName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();
}

function renderAvatarHtml(charName, sizeClass = '') {
  const color = state.frameData[charName]?.stats?.color || '#38bdf8';
  const code = getFighterCode(charName);
  const cls = ['char-avatar', sizeClass].filter(Boolean).join(' ');
  return `<span class="${cls}" style="border-color:${escapeHtml(color)}">${avatarInnerHtml(charName, color, code)}</span>`;
}

// 3-letter badge underneath; the headshot covers it once it loads, and is removed if it fails (e.g. offline).
function avatarInnerHtml(charName, color, code) {
  const url = getCharacterPortraitUrl(charName);
  return `<span class="avatar-fallback" style="background:${escapeHtml(color)}33">${escapeHtml(code)}</span><img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async" data-avatar />`;
}

// Image load/error events don't bubble, so listen in the capture phase. Inline
// onload/onerror attributes are blocked by the Content Security Policy.
document.addEventListener('load', (e) => {
  if (e.target.matches?.('img[data-avatar]')) e.target.parentElement.classList.add('has-img');
}, true);
document.addEventListener('error', (e) => {
  if (e.target.matches?.('img[data-avatar]')) e.target.remove();
}, true);

// Categorize moves cleanly for pocket lookup
function getMoveBucket(move) {
  if (move._stance && move._stance !== 'normal') return move._stance;
  const mt = move.moveType;
  if (mt === 'super') return 'super';
  if (mt === 'special' || mt === 'movement-special' || mt === 'command-grab') return 'special';
  if (mt === 'throw' || mt === 'drive') return 'throw_drive';
  if (mt === 'normal') {
    const basicMotions = new Set(['N', 'D', 'U', 'UBorUF', 'UF']);
    const isTargetCombo = />|~/.test(move.numCmd || '');
    if (!basicMotions.has(move.moveMotion) || isTargetCombo) {
      return 'unique';
    }
    return 'normal';
  }
  return 'unique';
}

function getMoveTags(move) {
  const tags = [];
  const xx = Array.isArray(move.xx) ? move.xx : [];
  if (xx.includes('sp') && xx.includes('su')) {
    tags.push({ label: 'Cancel: SP/DRC/SA', cls: 'cancel' });
  } else if (xx.includes('sp')) {
    tags.push({ label: 'Cancel: SP/DRC', cls: 'cancel' });
  } else if (xx.some((x) => /^su/i.test(x))) {
    tags.push({ label: 'Cancel: SA', cls: 'cancel' });
  } else if (xx.includes('tc')) {
    tags.push({ label: 'Target Combo', cls: 'cancel' });
  }

  if (isLow(move)) tags.push({ label: 'Low', cls: 'low' });
  if (isGroundedOverhead(move)) tags.push({ label: 'Overhead', cls: 'oh' });

  if (hasInvuln(move)) {
    tags.push({ label: 'Invuln', cls: 'invuln' });
  } else if (hasArmor(move)) {
    tags.push({ label: 'Armor', cls: 'invuln' });
  }
  return tags;
}

// FAT atkLvl: H = high, M = must block standing, L = low, T = throw.
// Multi-hit moves look like "L*H"; the first hit is what you have to block first.
function firstHitLevel(move) {
  return String(move.atkLvl || '').charAt(0);
}

const AIRBORNE_MOTIONS = new Set(['U', 'UF', 'UB', 'UBorUF']);

function isLow(move) {
  return firstHitLevel(move) === 'L';
}

// Jump-ins are always "M" in FAT, so only count grounded moves as overheads.
function isGroundedOverhead(move) {
  return firstHitLevel(move) === 'M' && !AIRBORNE_MOTIONS.has(move.moveMotion);
}

function moveInfoText(move) {
  return `${move.moveName} ${(move.extraInfo || []).join(' ')}`;
}

// Normals often mention partial invincibility in notes (e.g. a 1f leg hurtbox);
// only flag real reversal-style moves.
// Notes like "projectile invincible hurtbox extension" describe a hurtbox detail,
// not a reversal, so lines about hurtboxes don't count.
function hasInvuln(move) {
  if (move.moveType === 'normal') return false;
  if (/invincib|invuln/i.test(move.moveName)) return true;
  return (move.extraInfo || []).some((line) => /invincib|invuln/i.test(line) && !/hurtbox/i.test(line));
}

// Only real armor ("1 hit of armor on frames 1-8", "gains armor"), not
// "Armor Break" or notes about beating someone else's armor.
const ARMOR_RE = /\b(\d+|one|two|three|a)[- ]hits? of armor\b|\bgains? (\d+[- ]hits? of )?armor\b|\bhas (\d+[- ]hits? of )?armor\b|\barmor on frames?\b/i;

function hasArmor(move) {
  if (move.moveType === 'drive') return false;
  return (move.extraInfo || []).some((line) => ARMOR_RE.test(line));
}

function matchesFilterChips(move) {
  if (state.activeFilters.size === 0) return true;
  const onBlockNum = parseLeadingFrame(move.onBlock);
  const startupNum = parseLeadingFrame(move.startup);
  const xx = Array.isArray(move.xx) ? move.xx : [];

  for (const f of state.activeFilters) {
    if (f === 'plus' && !(onBlockNum !== null && onBlockNum >= 1)) return false;
    if (f === 'punishable' && !(onBlockNum !== null && onBlockNum <= -4)) return false;
    if (f === 'cancel' && xx.length === 0) return false;
    if (f === 'fast' && !(startupNum !== null && startupNum <= 5)) return false;
    if (f === 'mixup' && !(isLow(move) || isGroundedOverhead(move))) return false;
    if (f === 'invuln' && !(hasInvuln(move) || hasArmor(move))) return false;
  }
  return true;
}

function matchesSearch(move, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const hay = [
    move.moveName,
    move.plnCmd,
    move.numCmd,
    move.ezCmd,
    formatMoveInput(move, state.notation),
    ...(move.extraInfo || [])
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (q.startsWith('+') || /^-\d/.test(q)) {
    const ob = formatFrameVal(move.onBlock).toLowerCase();
    if (ob.includes(q)) return true;
  }
  return hay.includes(q);
}

// Rendering functions
function renderStatusAndHeader() {
  const charObj = state.frameData[state.activeChar];
  const stats = charObj?.stats || {};
  const count = state.characters.length;
  const syncMeta = getSyncMeta();

  els.dataStatusBadge.textContent = syncMeta
    ? `${count} Fighters · Synced ${new Date(syncMeta.syncedAt).toLocaleDateString()}`
    : `${count} Fighters · Offline Ready`;

  if (els.syncDetailsText) {
    els.syncDetailsText.textContent = syncMeta
      ? `Synced from D4RKONION/FAT on ${new Date(syncMeta.syncedAt).toLocaleString()} (${count} fighters cached offline).`
      : `Loaded bundled FAT SF6 frame data (${count} fighters). Tap Sync to pull the latest patch updates directly from GitHub.`;
  }

  const color = stats.color || '#38bdf8';
  els.activeCharAvatar.className = 'char-avatar';
  els.activeCharAvatar.style.borderColor = color;
  els.activeCharAvatar.innerHTML = avatarInnerHtml(state.activeChar, color, getFighterCode(state.activeChar));
  els.activeCharName.textContent = state.activeChar;
  els.activeCharMeta.textContent = `${stats.health || '10000'} HP · ${stats.fastestNormal || '4f'} jab`;

  const isPinned = state.pinnedMains.includes(state.activeChar);
  els.pinMainBtn.textContent = isPinned ? '★' : '☆';
  els.pinMainBtn.classList.toggle('pinned', isPinned);
  els.pinMainBtn.title = isPinned ? 'Unpin Main' : 'Pin as My Main';

  // Quick switch pill if viewing a non-main character
  const primaryMain = state.pinnedMains[0];
  if (primaryMain && primaryMain !== state.activeChar && state.frameData[primaryMain]) {
    els.quickMainSwitchBtn.textContent = `★ ${primaryMain}`;
    els.quickMainSwitchBtn.classList.remove('hidden');
  } else {
    els.quickMainSwitchBtn.classList.add('hidden');
  }

  // Sidebar pinned mains
  els.sidebarMains.innerHTML = state.pinnedMains
    .filter((name) => state.frameData[name])
    .map(
      (name) => `
      <button class="sidebar-main-item ${name === state.activeChar ? 'active' : ''}" data-pick-char="${escapeHtml(name)}" type="button">
        <span style="display:flex;align-items:center;gap:8px;min-width:0;">
          ${renderAvatarHtml(name, 'sm')}
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(name)}</span>
        </span>
        <small>${escapeHtml(state.frameData[name].stats?.fastestNormal || '4f')}</small>
      </button>
    `
    )
    .join('');

  // Notation toggle UI
  document.querySelectorAll('.not-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.notation === state.notation);
  });

  // Fighter quick strip
  const reversal = stats.bestReversal && stats.bestReversal !== '?' ? stats.bestReversal : 'Drive Reversal';
  els.fighterQuickStats.innerHTML = `
    <span>HP <strong>${escapeHtml(stats.health || '10000')}</strong></span>
    <span>Fastest <strong>${escapeHtml(stats.fastestNormal || '4f')}</strong></span>
    <span>Reversal <strong>${escapeHtml(reversal)}</strong></span>
    <span>Dash <strong>${escapeHtml(stats.fDash || '—')}f / ${escapeHtml(stats.bDash || '—')}f</strong></span>
  `;

  const links = getCharacterPublicLinks(state.activeChar);
  const scOverview = links[0].links[0].url;
  const scCombos = links[0].links[2].url;
  const capPage = links[1].links[0].url;
  const fatUrl = links[2].links[0].url;
  els.fighterQuickLinks.innerHTML = `
    <a class="ext-pill" href="${safeHref(scOverview)}" target="_blank" rel="noopener">SuperCombo ↗</a>
    <a class="ext-pill" href="${safeHref(scCombos)}" target="_blank" rel="noopener">Wiki Combos ↗</a>
    <a class="ext-pill" href="${safeHref(fatUrl)}" target="_blank" rel="noopener">FAT ↗</a>
    <a class="ext-pill" href="${safeHref(capPage)}" target="_blank" rel="noopener">Capcom ↗</a>
  `;
}

function renderCategories(moves) {
  const extraStances = [...new Set(moves.map((m) => m._stance).filter((s) => s && s !== 'normal'))];
  const cats = [
    { id: 'all', label: 'All Moves' },
    { id: 'normal', label: 'Normals' },
    { id: 'unique', label: 'Command Normals' },
    { id: 'special', label: 'Specials' },
    { id: 'super', label: 'Supers' },
    { id: 'throw_drive', label: 'Throws & Drive' },
    ...extraStances.map((s) => ({ id: s, label: s }))
  ];

  if (!cats.some((c) => c.id === state.activeCategory)) {
    state.activeCategory = 'all';
  }

  const counts = {};
  for (const m of moves) {
    const bucket = getMoveBucket(m);
    counts[bucket] = (counts[bucket] || 0) + 1;
  }
  counts.all = moves.length;

  els.moveCategoryBar.innerHTML = cats
    .filter((c) => c.id === 'all' || counts[c.id])
    .map(
      (c) => `
      <button class="cat-btn ${state.activeCategory === c.id ? 'active' : ''}" data-cat="${escapeHtml(c.id)}" type="button">
        <span class="cat-label">${escapeHtml(c.label)}</span>
        <span class="cat-count">${counts[c.id] || 0}</span>
      </button>
    `
    )
    .join('');
}

function renderMoves() {
  const charObj = state.frameData[state.activeChar];
  const allMoves = getCharacterMoves(charObj);
  renderCategories(allMoves);

  const q = state.searchQuery.trim();
  const filtered = allMoves.filter((m) => {
    const bucket = getMoveBucket(m);
    if (state.activeCategory !== 'all' && bucket !== state.activeCategory) return false;
    if (!matchesFilterChips(m)) return false;
    if (!matchesSearch(m, q)) return false;
    return true;
  });

  els.movesCountMeta.textContent = `Showing ${filtered.length} of ${allMoves.length} moves for ${state.activeChar} (${state.notation} notation)`;

  if (!filtered.length) {
    els.movesList.innerHTML = `
      <div class="card">
        <strong>No matching moves</strong>
        <p class="muted">Try clearing your search or toggling off a filter chip.</p>
      </div>
    `;
    return;
  }

  els.movesList.innerHTML = filtered
    .map((m) => {
      const cmdHtml = renderColoredInputHtml(formatMoveInput(m, state.notation));
      const tags = getMoveTags(m);
      const obTone = getFrameTone(m.onBlock);
      const ohTone = getFrameTone(m.onHit);
      const stanceBadge =
        m._stance && m._stance !== 'normal'
          ? `<span class="tag">${escapeHtml(m._stance)}</span>`
          : '';
      return `
        <button class="move-card" data-move-key="${escapeHtml(m._stance)}::${escapeHtml(m._key)}" type="button">
          <div class="move-main">
            <div class="move-title-row">
              <span class="input-pill">${cmdHtml}</span>
              <span class="move-name">${escapeHtml(m.moveName)}</span>
            </div>
            <div class="move-tags">
              ${stanceBadge}
              ${tags.map((t) => `<span class="tag ${t.cls}">${escapeHtml(t.label)}</span>`).join('')}
              ${m.dmg ? `<span class="tag">${escapeHtml(m.dmg)} dmg</span>` : ''}
            </div>
          </div>
          <div class="move-frames">
            <div class="frame-box">
              <small>Start</small>
              <strong>${escapeHtml(formatStartupVal(m.startup))}</strong>
            </div>
            <div class="frame-box ${obTone}">
              <small>Block</small>
              <strong>${escapeHtml(formatFrameVal(m.onBlock))}</strong>
            </div>
            <div class="frame-box ${ohTone}">
              <small>Hit</small>
              <strong>${escapeHtml(formatFrameVal(m.onHit))}</strong>
            </div>
          </div>
        </button>
      `;
    })
    .join('');
}

// Checks every likely SuperCombo file name at once and shows the first one, in
// priority order, that exists. The picture stays hidden if none do.
let moveShotRequest = 0;
async function loadMoveShot(urls) {
  const figure = document.getElementById('moveShot');
  const img = document.getElementById('moveShotImg');
  if (!figure || !img || !urls.length) return;
  const request = ++moveShotRequest;
  const probes = urls.map(
    (url) =>
      new Promise((resolve) => {
        const probe = new Image();
        probe.referrerPolicy = 'no-referrer';
        probe.onload = () => resolve(url);
        probe.onerror = () => resolve(null);
        probe.src = url;
      })
  );
  for (const probe of probes) {
    const url = await probe;
    if (request !== moveShotRequest) return; // a different move was opened meanwhile
    if (url) {
      img.src = url;
      figure.classList.remove('hidden');
      return;
    }
  }
}

function openMoveDetail(stance, key) {
  const move = state.frameData[state.activeChar]?.moves?.[stance]?.[key];
  if (!move) return;

  els.moveModalInput.innerHTML = renderColoredInputHtml(formatMoveInput(move, state.notation));
  els.moveModalTitle.textContent = move.moveName;

  const onBlockNum = parseLeadingFrame(move.onBlock);
  const canTestPunish = onBlockNum !== null && onBlockNum <= -4;
  const xxText = Array.isArray(move.xx) && move.xx.length ? move.xx.join(', ').toUpperCase() : 'None';
  const notes = cleanNotes(move.extraInfo);

  els.moveModalBody.innerHTML = `
    <figure class="move-shot hidden" id="moveShot">
      <img id="moveShotImg" alt="${escapeHtml(move.moveName)}" referrerpolicy="no-referrer" decoding="async" />
      <figcaption>Image: <a href="${safeHref(getWikiFrameDataUrl(state.activeChar))}" target="_blank" rel="noopener">SuperCombo Wiki ↗</a></figcaption>
    </figure>

    <div class="stat-grid">
      <div class="stat-cell"><small>Startup</small><strong>${escapeHtml(formatStartupVal(move.startup))}</strong></div>
      <div class="stat-cell"><small>Active</small><strong>${escapeHtml(move.active ?? '—')}</strong></div>
      <div class="stat-cell"><small>Recovery</small><strong>${escapeHtml(move.recovery ?? '—')}</strong></div>
      <div class="stat-cell ${getFrameTone(move.onBlock)}"><small>On Block</small><strong>${escapeHtml(formatFrameVal(move.onBlock))}</strong></div>
      <div class="stat-cell ${getFrameTone(move.onHit)}"><small>On Hit</small><strong>${escapeHtml(formatFrameVal(move.onHit))}</strong></div>
      <div class="stat-cell ${getFrameTone(move.onPC)}"><small>Punish Counter</small><strong>${escapeHtml(formatFrameVal(move.onPC))}</strong></div>
      <div class="stat-cell ${getFrameTone(move.DRoH)}"><small>DR On Hit</small><strong>${escapeHtml(formatFrameVal(move.DRoH))}</strong></div>
      <div class="stat-cell ${getFrameTone(move.DRoB)}"><small>DR On Block</small><strong>${escapeHtml(formatFrameVal(move.DRoB))}</strong></div>
      <div class="stat-cell"><small>Damage</small><strong>${escapeHtml(move.dmg ?? '—')}</strong></div>
      <div class="stat-cell"><small>Cancel Into</small><strong>${escapeHtml(xxText)}</strong></div>
      <div class="stat-cell"><small>Total / Range</small><strong>${escapeHtml(move.total ?? '—')} / ${escapeHtml(move.range ?? '—')}</strong></div>
      <div class="stat-cell ${getFrameTone(move.onPP)}"><small>On Perf. Parry</small><strong>${escapeHtml(move.onPP ?? '—')}</strong></div>
    </div>

    <div class="card">
      <small class="muted">All Input Notations</small>
      <div class="combo-note" style="margin-top:6px;">
        <strong>Classic:</strong> ${renderColoredInputHtml(formatMoveInput(move, 'classic'))} &nbsp;·&nbsp;
        <strong>Numpad:</strong> ${renderColoredInputHtml(formatMoveInput(move, 'numpad'))} &nbsp;·&nbsp;
        <strong>Modern:</strong> ${renderColoredInputHtml(formatMoveInput(move, 'modern'))}
      </div>
    </div>

    ${
      notes.length
        ? `<div class="card"><small class="muted">Tactical Notes</small><ul class="notes-list" style="margin-top:6px;">${notes
            .map((n) => `<li>${escapeHtml(n)}</li>`)
            .join('')}</ul></div>`
        : ''
    }

    ${
      canTestPunish
        ? `<button class="btn-primary full-width" id="jumpPunishFromMove" data-minus="${Math.abs(onBlockNum)}" type="button">
            🎯 Find Punishes vs ${escapeHtml(move.moveName)} (${formatFrameVal(onBlockNum)} on block)
          </button>`
        : ''
    }
  `;

  loadMoveShot(getMoveImageCandidates(state.activeChar, move));

  const jumpBtn = document.getElementById('jumpPunishFromMove');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', () => {
      state.punishDefender = state.activeChar;
      state.punishAttacker = state.pinnedMains[0] || state.activeChar;
      state.punishMinus = Number(jumpBtn.dataset.minus);
      closeAllModals();
      switchTab('punish');
    });
  }

  els.moveModal.classList.remove('hidden');
}

function renderComboRouteHtml(route) {
  return renderColoredInputHtml(formatComboRoute(route, state.notation));
}

function renderCustomComboCard(c) {
  return `
    <article class="combo-card">
      <div class="combo-card-top">
        <div>
          <span class="tag">${escapeHtml(c.category)}</span>
          <div class="combo-title">${escapeHtml(c.title)}</div>
        </div>
        <div class="combo-badges">
          ${c.dmg ? `<span class="combo-stat"><small>Damage</small><strong>${escapeHtml(c.dmg)}</strong></span>` : ''}
          ${c.cost ? `<span class="combo-stat"><small>Cost</small><strong>${escapeHtml(c.cost)}</strong></span>` : ''}
          ${
            c._custom
              ? `<button class="icon-btn" style="width:28px;height:28px;font-size:0.8rem;" data-del-combo="${escapeHtml(c.id)}" title="Delete custom combo" type="button">✕</button>`
              : ''
          }
        </div>
      </div>
      <div class="combo-route">${renderComboRouteHtml(c.route)}</div>
      ${c.notes ? `<div class="combo-note">${escapeHtml(c.notes)}</div>` : ''}
      ${
        c._unverified
          ? `<div class="combo-note unverified">⚠ Unverified, test in Training Mode. <a href="${safeHref(c._wikiUrl)}" target="_blank" rel="noopener">Check on SuperCombo ↗</a></div>`
          : ''
      }
    </article>
  `;
}

function renderDriveBars(drive) {
  if (!/^\d+(\.\d+)?$/.test(String(drive ?? '').trim())) return escapeHtml(drive || '—');
  const n = Number(drive);
  if (n === 0) return '0';
  const full = Math.floor(n);
  const half = n - full >= 0.5;
  return `<span class="drive-bars" aria-label="${n} drive bars">${'<i></i>'.repeat(Math.min(full, 6))}${half ? '<i class="half"></i>' : ''}</span>`;
}

function renderSuperComboCard(c, sourceUrl) {
  const meta = [c.position, c.difficulty].filter(Boolean).map(escapeHtml).join(' · ');
  return `
    <article class="combo-card sc-combo">
      <div class="combo-card-top">
        <span class="tag">${escapeHtml(c.section)}</span>
        ${meta ? `<span class="combo-meta">${meta}</span>` : ''}
      </div>
      <div class="combo-route">${renderComboRouteHtml(c.route)}</div>
      <div class="combo-stats">
        <span class="combo-stat"><small>Damage</small><strong>${escapeHtml(c.damage || '—')}</strong></span>
        <span class="combo-stat"><small>Drive</small><strong>${renderDriveBars(c.drive)}</strong></span>
        <span class="combo-stat"><small>Super</small><strong>${escapeHtml(c.super || '0')}</strong></span>
      </div>
      ${c.notes ? `<div class="combo-note">${escapeHtml(c.notes)}</div>` : ''}
      <div class="combo-source"><a href="${safeHref(sourceUrl)}" target="_blank" rel="noopener">From SuperCombo Wiki ↗</a></div>
    </article>
  `;
}

async function renderCombos() {
  const charName = state.activeChar;
  const wikiCombosUrl = getCharacterPublicLinks(charName)[0].links[2].url;
  const sc = state.superCombo[charName];
  const q = state.searchQuery.trim().toLowerCase();
  const matches = (text) => !q || text.toLowerCase().includes(q);

  const custom = (state.customCombos[charName] || [])
    .map((c) => ({ ...c, _custom: true }))
    .filter((c) => matches(`${c.category} ${c.title} ${c.route} ${c.notes}`));

  let html = custom.map(renderCustomComboCard).join('');

  if (sc && sc.combos.length) {
    // Modern players see the Modern routes when SuperCombo has them
    const wantModern = state.notation === 'modern' && sc.combos.some((c) => c.modern);
    const list = sc.combos
      .filter((c) => c.modern === wantModern)
      .filter((c) => matches(`${c.section} ${c.route} ${c.notes}`));
    els.combosSubtitle.textContent = `${charName} · ${list.length} combos from SuperCombo Wiki`;
    html += list.map((c) => renderSuperComboCard(c, sc.source)).join('');
  } else {
    // No SuperCombo snapshot for this fighter yet: fall back to the bundled (unverified) list
    const curated = (state.curatedCombos[charName] || [])
      .map((c) => ({ ...c, _unverified: true, _wikiUrl: wikiCombosUrl }))
      .filter((c) => matches(`${c.category} ${c.title} ${c.route} ${c.notes}`));
    els.combosSubtitle.textContent = `${charName} · Auto-formatted in ${state.notation} notation`;
    if (!curated.length && !q) {
      html += `
        <div class="card">
          <strong>No combos for ${escapeHtml(charName)} yet</strong>
          <p class="muted">Check the <a href="${safeHref(wikiCombosUrl)}" target="_blank" rel="noopener">SuperCombo combo page ↗</a> and save the ones you use with + Add Combo.</p>
        </div>
      `;
    }
    html += curated.map(renderCustomComboCard).join('');
  }

  els.combosContainer.innerHTML =
    html ||
    `
      <div class="card">
        <strong>No matching combos</strong>
        <p class="muted">Clear search or add your own combo with + Add Combo.</p>
      </div>
    `;
}

function renderPunishFinder() {
  const optionsHtml = state.characters
    .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join('');

  if (els.punishAttackerSelect.options.length !== state.characters.length) {
    els.punishAttackerSelect.innerHTML = optionsHtml;
    els.punishDefenderSelect.innerHTML = optionsHtml;
  }

  if (!state.frameData[state.punishAttacker]) state.punishAttacker = state.activeChar;
  if (!state.frameData[state.punishDefender]) state.punishDefender = state.activeChar;

  els.punishAttackerSelect.value = state.punishAttacker;
  els.punishDefenderSelect.value = state.punishDefender;

  document.querySelectorAll('#minusPresetPills .chip').forEach((btn) => {
    const val = Number(btn.dataset.minus);
    const matchesPreset =
      val === state.punishMinus || (val === 15 && state.punishMinus >= 15);
    btn.classList.toggle('active', matchesPreset);
  });

  const minus = state.punishMinus;
  els.punishResultsTitle.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px;">${renderAvatarHtml(state.punishAttacker, 'sm')}<span>${escapeHtml(state.punishAttacker)} Punishes (≤ ${minus}f startup)</span></span>`;
  els.oppPunishableTitle.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px;">${renderAvatarHtml(state.punishDefender, 'sm')}<span>${escapeHtml(state.punishDefender)} Punishable Moves (≤ -4f)</span></span>`;

  const attackerMoves = getCharacterMoves(state.frameData[state.punishAttacker])
    .filter((m) => {
      if (m._stance !== 'normal') return false;
      const su = parseLeadingFrame(m.startup);
      if (su === null || su > minus) return false;
      return ['normal', 'special', 'super', 'command-grab'].includes(m.moveType);
    })
    .sort((a, b) => {
      const da = parseLeadingFrame(a.dmg) || 0;
      const db = parseLeadingFrame(b.dmg) || 0;
      if (db !== da) return db - da;
      return (parseLeadingFrame(a.startup) || 99) - (parseLeadingFrame(b.startup) || 99);
    })
    .slice(0, 16);

  els.punishMovesList.innerHTML = attackerMoves.length
    ? attackerMoves
        .map(
          (m) => `
          <div class="compact-row">
            <div>
              <span class="input-pill">${renderColoredInputHtml(formatMoveInput(m, state.notation))}</span>
              <strong style="margin-left:6px;font-size:0.86rem;">${escapeHtml(m.moveName)}</strong>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="tag cancel">${escapeHtml(formatStartupVal(m.startup))}</span>
              ${m.dmg ? `<span class="tag">${escapeHtml(m.dmg)}</span>` : ''}
            </div>
          </div>
        `
        )
        .join('')
    : '<p class="muted small">No moves found at this speed.</p>';

  const oppPunishable = getCharacterMoves(state.frameData[state.punishDefender])
    .filter((m) => {
      const ob = parseLeadingFrame(m.onBlock);
      return ob !== null && ob <= -4;
    })
    .sort((a, b) => (parseLeadingFrame(a.onBlock) || 0) - (parseLeadingFrame(b.onBlock) || 0))
    .slice(0, 18);

  els.oppPunishableList.innerHTML = oppPunishable
    .map((m) => {
      const ob = parseLeadingFrame(m.onBlock);
      return `
        <button class="compact-row" data-test-minus="${Math.abs(ob)}" type="button">
          <div>
            <span class="input-pill">${renderColoredInputHtml(formatMoveInput(m, state.notation))}</span>
            <span style="margin-left:6px;font-size:0.85rem;font-weight:600;">${escapeHtml(m.moveName)}</span>
          </div>
          <span class="frame-box ${getFrameTone(m.onBlock)}" style="min-width:44px;">
            <strong>${escapeHtml(formatFrameVal(m.onBlock))}</strong>
          </span>
        </button>
      `;
    })
    .join('');
}

function renderSources() {
  els.sourcesCharLabel.textContent = state.activeChar;
  const groups = getCharacterPublicLinks(state.activeChar);
  els.sourcesGrid.innerHTML = groups
    .map(
      (g) => `
      <div class="source-card">
        <h3>${escapeHtml(g.site)}</h3>
        <p class="muted small">${escapeHtml(g.desc)}</p>
        <div class="source-links-row">
          ${g.links
            .map(
              (l) =>
                `<a class="source-btn" href="${safeHref(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.label)} ↗</a>`
            )
            .join('')}
        </div>
      </div>
    `
    )
    .join('');
}

function renderCharGrid(filter = '') {
  const q = filter.trim().toLowerCase();
  const pinnedSet = new Set(state.pinnedMains);
  const sorted = [...state.characters].sort((a, b) => {
    const ap = pinnedSet.has(a) ? 0 : 1;
    const bp = pinnedSet.has(b) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    return a.localeCompare(b);
  });

  const list = sorted.filter((name) => name.toLowerCase().includes(q));
  els.charGrid.innerHTML = list
    .map((name) => {
      const isPin = pinnedSet.has(name);
      return `
        <button class="char-tile ${name === state.activeChar ? 'active' : ''}" data-pick-char="${escapeHtml(name)}" type="button">
          <span class="char-tile-left">
            ${renderAvatarHtml(name, 'lg')}
            <span>${escapeHtml(name)}</span>
          </span>
          <span>${isPin ? '★' : ''}</span>
        </button>
      `;
    })
    .join('');
}

function renderAll() {
  renderStatusAndHeader();
  if (state.activeTab === 'moves') renderMoves();
  if (state.activeTab === 'combos') renderCombos();
  if (state.activeTab === 'punish') renderPunishFinder();
  if (state.activeTab === 'sources') renderSources();
}

function selectCharacter(name) {
  if (!state.frameData[name]) return;
  state.activeChar = name;
  state.punishDefender = name;
  saveActiveChar(name);
  renderAll();
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabId}`);
  });
  document.querySelectorAll('.nav-btn, .mnav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  renderAll();
}

function closeAllModals() {
  els.charModal.classList.add('hidden');
  els.moveModal.classList.add('hidden');
  els.comboModal.classList.add('hidden');
}

async function handleLiveSync() {
  showToast('Syncing latest SF6 data from FAT GitHub...');
  try {
    const { data } = await syncLiveFatData();
    state.frameData = data;
    state.characters = Object.keys(data).sort();
    renderAll();
    showToast(`Synced ${state.characters.length} fighters!`);
  } catch (err) {
    showToast(`Sync failed (${err.message}). Using offline data.`);
  }
}

function attachEvents() {
  // Tab navigation
  document.querySelectorAll('.nav-btn, .mnav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Notation toggle
  document.querySelectorAll('.not-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.notation = btn.dataset.notation;
      saveNotation(state.notation);
      renderAll();
    });
  });

  // Search
  els.globalSearch.addEventListener('input', () => {
    state.searchQuery = els.globalSearch.value;
    els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    if (state.activeTab === 'moves') renderMoves();
    if (state.activeTab === 'combos') renderCombos();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    els.globalSearch.value = '';
    state.searchQuery = '';
    els.clearSearchBtn.classList.add('hidden');
    renderAll();
  });

  // Pin Main toggle
  els.pinMainBtn.addEventListener('click', () => {
    const idx = state.pinnedMains.indexOf(state.activeChar);
    if (idx >= 0) {
      if (state.pinnedMains.length === 1) {
        showToast('Keep at least 1 pinned main');
        return;
      }
      state.pinnedMains.splice(idx, 1);
      showToast(`Unpinned ${state.activeChar}`);
    } else {
      state.pinnedMains.unshift(state.activeChar);
      showToast(`Pinned ${state.activeChar} as Main ★`);
    }
    savePinnedMains(state.pinnedMains);
    state.punishAttacker = state.pinnedMains[0];
    renderAll();
  });

  els.quickMainSwitchBtn.addEventListener('click', () => {
    if (state.pinnedMains[0]) selectCharacter(state.pinnedMains[0]);
  });

  els.sidebarMains.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-char]');
    if (btn) selectCharacter(btn.dataset.pickChar);
  });

  // Character Picker Modal
  els.charPickerBtn.addEventListener('click', () => {
    els.charFilterInput.value = '';
    renderCharGrid();
    els.charModal.classList.remove('hidden');
    setTimeout(() => els.charFilterInput.focus(), 40);
  });

  els.charFilterInput.addEventListener('input', () => {
    renderCharGrid(els.charFilterInput.value);
  });

  els.charGrid.addEventListener('click', (e) => {
    const tile = e.target.closest('[data-pick-char]');
    if (!tile) return;
    selectCharacter(tile.dataset.pickChar);
    els.charModal.classList.add('hidden');
  });

  document.getElementById('closeCharModal').addEventListener('click', closeAllModals);
  document.getElementById('closeMoveModal').addEventListener('click', closeAllModals);
  document.getElementById('closeComboModal').addEventListener('click', closeAllModals);
  document.getElementById('cancelComboBtn').addEventListener('click', closeAllModals);

  [els.charModal, els.moveModal, els.comboModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  // Categories & Filter Chips
  els.moveCategoryBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.activeCategory = btn.dataset.cat;
    renderMoves();
  });

  els.moveFilterChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    const f = chip.dataset.filter;
    if (state.activeFilters.has(f)) {
      state.activeFilters.delete(f);
      chip.classList.remove('active');
    } else {
      state.activeFilters.add(f);
      chip.classList.add('active');
    }
    renderMoves();
  });

  // Move card click -> Detail Modal
  els.movesList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-move-key]');
    if (!card) return;
    const [stance, ...rest] = card.dataset.moveKey.split('::');
    openMoveDetail(stance, rest.join('::'));
  });

  // Combos: Add, Delete, Pull SuperCombo
  els.addComboBtn.addEventListener('click', () => {
    els.comboForm.reset();
    els.comboModal.classList.remove('hidden');
  });

  els.comboForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const charName = state.activeChar;
    const entry = {
      id: `custom-${Date.now()}`,
      category: document.getElementById('comboCategoryInput').value,
      title: document.getElementById('comboTitleInput').value.trim(),
      route: document.getElementById('comboRouteInput').value.trim(),
      dmg: document.getElementById('comboDmgInput').value.trim(),
      cost: document.getElementById('comboCostInput').value.trim(),
      notes: document.getElementById('comboNotesInput').value.trim()
    };
    if (!state.customCombos[charName]) state.customCombos[charName] = [];
    state.customCombos[charName].unshift(entry);
    saveAllCustomCombos(state.customCombos);
    closeAllModals();
    renderCombos();
    showToast(`Saved combo for ${charName}`);
  });

  els.combosContainer.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-combo]');
    if (!delBtn) return;
    const id = delBtn.dataset.delCombo;
    const list = state.customCombos[state.activeChar] || [];
    state.customCombos[state.activeChar] = list.filter((c) => c.id !== id);
    saveAllCustomCombos(state.customCombos);
    renderCombos();
    showToast('Deleted custom combo');
  });

  // Punish Finder controls
  els.punishAttackerSelect.addEventListener('change', () => {
    state.punishAttacker = els.punishAttackerSelect.value;
    renderPunishFinder();
  });

  els.punishDefenderSelect.addEventListener('change', () => {
    state.punishDefender = els.punishDefenderSelect.value;
    renderPunishFinder();
  });

  els.minusPresetPills.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-minus]');
    if (!btn) return;
    state.punishMinus = Number(btn.dataset.minus);
    renderPunishFinder();
  });

  els.oppPunishableList.addEventListener('click', (e) => {
    const row = e.target.closest('[data-test-minus]');
    if (!row) return;
    state.punishMinus = Number(row.dataset.testMinus);
    renderPunishFinder();
  });

  // Sync & Backup
  document.getElementById('syncBtnDesktop').addEventListener('click', handleLiveSync);
  document.getElementById('syncBtnMobile').addEventListener('click', handleLiveSync);
  document.getElementById('syncBtnSources').addEventListener('click', handleLiveSync);

  document.getElementById('exportNotesBtn').addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      pinnedMains: state.pinnedMains,
      customCombos: state.customCombos
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sf6-pocket-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup exported');
  });

  document.getElementById('importNotesInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed.pinnedMains) && parsed.pinnedMains.length) {
        state.pinnedMains = parsed.pinnedMains;
        savePinnedMains(state.pinnedMains);
      }
      if (parsed.customCombos && typeof parsed.customCombos === 'object') {
        state.customCombos = { ...state.customCombos, ...parsed.customCombos };
        saveAllCustomCombos(state.customCombos);
      }
      renderAll();
      showToast('Imported combos & pinned mains!');
    } catch {
      showToast('Invalid backup JSON file');
    }
    e.target.value = '';
  });

  // Desktop keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeAllModals();
      if (typing) document.activeElement.blur();
      return;
    }
    if (typing) return;

    if (e.key === '/') {
      e.preventDefault();
      els.globalSearch.focus();
    } else if (e.key.toLowerCase() === 'm') {
      const order = ['classic', 'numpad', 'modern'];
      state.notation = order[(order.indexOf(state.notation) + 1) % order.length];
      saveNotation(state.notation);
      renderAll();
      showToast(`Notation: ${state.notation.toUpperCase()}`);
    } else if (e.key.toLowerCase() === 'c') {
      els.charPickerBtn.click();
    } else if (e.key === '1') {
      switchTab('moves');
    } else if (e.key === '2') {
      switchTab('combos');
    } else if (e.key === '3') {
      switchTab('punish');
    } else if (e.key === '4') {
      switchTab('sources');
    }
  });
}

async function init() {
  if ('serviceWorker' in navigator) {
    // When a new version of the app installs, reload once so it shows right away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch(() => {});
  }

  try {
    const [{ data }, curated, superCombo] = await Promise.all([loadFrameData(), loadCuratedCombos(), loadSuperComboCombos()]);
    state.frameData = data;
    state.curatedCombos = curated;
    state.superCombo = superCombo;
    state.characters = Object.keys(data).sort();

    if (!state.frameData[state.activeChar]) {
      state.activeChar = state.characters[0] || 'Ryu';
    }
    state.punishDefender = state.activeChar;
    attachEvents();
    renderAll();
  } catch (err) {
    els.movesList.innerHTML = `<div class="card"><strong>Error loading data</strong><p class="muted">${escapeHtml(err.message)}</p></div>`;
  }
}

init();
