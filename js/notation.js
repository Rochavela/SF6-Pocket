/**
 * Converts FAT move commands and combo strings across Classic (visual arrows),
 * Numpad (236LP), and Modern (SP / Auto) notations, and color-codes buttons
 * and frame numbers.
 */

const DIRECTION_LETTERS = {
  u: '↑',
  d: '↓',
  b: '←',
  f: '→',
  ub: '↖',
  uf: '↗',
  db: '↙',
  df: '↘',
  n: '•'
};

const CLASSIC_MOTION_MAP = [
  [/qcf,qcf/gi, '↓↘→↓↘→'],
  [/qcb,qcb/gi, '↓↙←↓↙←'],
  [/qcb,qcf/gi, '↓↙←↓↘→'],
  [/qcf,qcb/gi, '↓↘→↓↙←'],
  [/f,d,df/gi, '→↓↘'],
  [/b,d,db/gi, '←↓↙'],
  [/qcf/gi, '↓↘→'],
  [/qcb/gi, '↓↙←'],
  [/hcf/gi, '←↙↓↘→'],
  [/hcb/gi, '→↘↓↙←'],
  [/360/g, '↻'],
  [/720/g, '↻↻'],
  // Charge moves: the first direction is held, written as [←] and drawn as a
  // yellow "hold" arrow. FAT writes them as "b,f", "d,u", "[b],f" or "b,f,b,f".
  [/\[b\],\s*f/gi, '[←]→'],
  [/\[d\],\s*u/gi, '[↓]↑'],
  [/(^|[\s>/(+])b,f,b,f(?=[\s+])/g, '$1[←]→←→'],
  [/(^|[\s>/(+])b,f,b(?=[\s+])/g, '$1[←]→←'],
  [/(^|[\s>/(+])b,f(?=[\s+(]|$)/g, '$1[←]→'],
  [/(^|[\s>/(+])d,u(?=[\s+(]|$)/g, '$1[↓]↑'],
  [/f,f/gi, '→→'],
  [/b,b/gi, '←←'],
  [/d,d/gi, '↓↓'],
  [/\bcr\./gi, '↓ '],
  [/\bj\./gi, 'j.'],
  [/\bdf\+/gi, '↘+'],
  [/\bdb\+/gi, '↙+'],
  [/\buf\+/gi, '↗+'],
  [/\bub\+/gi, '↖+'],
  [/\bf\+/gi, '→+'],
  [/\bb\+/gi, '←+'],
  [/\bd\+/gi, '↓+'],
  [/\bu\+/gi, '↑+'],
  // "dp" shorthand and any direction letters left on their own, e.g. "> b",
  // "ub/u/uf", "d,u+LK", "db/d/df+SP". Lowercase only, so buttons aren't touched.
  [/\bdp(?=\+)/g, '→↓↘'],
  [/(^|[\s,/>(+])(ub|uf|db|df|u|d|b|f|n)(?=$|[\s,/+>)])/g, (m, pre, dir) => pre + DIRECTION_LETTERS[dir]]
];

export function toClassicVisual(plnCmd) {
  if (!plnCmd) return '—';
  let out = String(plnCmd);
  for (const [pattern, replacement] of CLASSIC_MOTION_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function formatMoveInput(move, mode = 'classic') {
  if (!move) return '—';
  if (mode === 'numpad') {
    return move.numCmd || move.plnCmd || '—';
  }
  if (mode === 'modern') {
    if (move.ezCmd) return toClassicVisual(move.ezCmd);
    const fallback = toClassicVisual(move.plnCmd || move.numCmd || '—');
    return `${fallback} (Classic)`;
  }
  return toClassicVisual(move.plnCmd || move.numCmd || '—');
}

/**
 * Formats a combo route string stored in neutral token form according to the active notation mode.
 */
const NUMPAD_TO_CLASSIC = [
  // Longest motions first, so 41236 / 63214 aren't eaten by the 236 / 214 rules
  [/236236/g, '↓↘→↓↘→'],
  [/214214/g, '↓↙←↓↙←'],
  [/41236/g, '←↙↓↘→'],
  [/63214/g, '→↘↓↙←'],
  [/236/g, '↓↘→'],
  [/214/g, '↓↙←'],
  [/623/g, '→↓↘'],
  [/421/g, '←↓↙'],
  [/\[4\]6/g, '[←]→'],
  [/\[2\]8/g, '[↓]↑'],
  [/22(?=[LPKMA])/g, '↓↓'],
  [/\b5(LP|MP|HP|LK|MK|HK|P|K)\b/g, '$1'],
  [/\b2(LP|MP|HP|LK|MK|HK|P|K)\b/g, 'cr.$1'],
  [/\b6(LP|MP|HP|LK|MK|HK)\b/g, '→+$1'],
  [/\b4(LP|MP|HP|LK|MK|HK)\b/g, '←+$1'],
  [/\b3(LP|MP|HP|LK|MK|HK)\b/g, '↘+$1'],
  [/\b1(LP|MP|HP|LK|MK|HK)\b/g, '↙+$1'],
  [/\b8(LP|MP|HP|LK|MK|HK)\b/g, 'j.$1'],
  [/\b9(LP|MP|HP|LK|MK|HK)\b/g, 'j.$1'],
  [/\b7(LP|MP|HP|LK|MK|HK)\b/g, 'j.$1'],
  [/\b66\b/g, '→→']
];

const NUMPAD_TO_MODERN = [
  [/\b(5|2)?(LP|LK)\b/g, (m, dir) => (dir === '2' ? '↓+L' : 'L')],
  [/\b(5|2)?(MP|MK)\b/g, (m, dir) => (dir === '2' ? '↓+M' : 'M')],
  [/\b(5|2)?(HP|HK)\b/g, (m, dir) => (dir === '2' ? '↓+H' : 'H')],
  [/236236([PK]+)/g, 'SP+H (SA)'],
  [/214214([PK]+)/g, '←+SP+H (SA)'],
  [/236([LMH]?[PK]+)/g, 'SP ($1)'],
  [/214([LMH]?[PK]+)/g, '←+SP ($1)'],
  [/623([LMH]?[PK]+)/g, '→+SP ($1)']
];

export function formatComboRoute(route, mode = 'classic') {
  if (!route) return '';
  if (mode === 'numpad') return route;
  let out = route;
  if (mode === 'modern') {
    for (const [pattern, rep] of NUMPAD_TO_MODERN) {
      out = out.replace(pattern, rep);
    }
    return out;
  }
  for (const [pattern, rep] of NUMPAD_TO_CLASSIC) {
    out = out.replace(pattern, rep);
  }
  return out;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Direction arrows are drawn as icons (one arrow shape, rotated) so they're
// big and consistent instead of tiny font glyphs that vary per device.
const ARROW_ANGLES = {
  '→': [0, 'forward'],
  '↘': [45, 'down-forward'],
  '↓': [90, 'down'],
  '↙': [135, 'down-back'],
  '←': [180, 'back'],
  '↖': [225, 'up-back'],
  '↑': [270, 'up'],
  '↗': [315, 'up-forward']
};

const ARROW_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12h13M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderPlainSegment(text) {
  let out = '';
  const chars = [...String(text)];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    // "[←]" = hold this direction to charge
    if (ch === '[' && ARROW_ANGLES[chars[i + 1]] && chars[i + 2] === ']') {
      const [angle, label] = ARROW_ANGLES[chars[i + 1]];
      out += `<span class="dir-key dir-charge" style="--dir-angle:${angle}deg" role="img" aria-label="hold ${label} to charge">${ARROW_SVG}</span>`;
      i += 2;
      continue;
    }
    const arrow = ARROW_ANGLES[ch];
    if (arrow) {
      out += `<span class="dir-key" style="--dir-angle:${arrow[0]}deg" role="img" aria-label="${arrow[1]}">${ARROW_SVG}</span>`;
    } else if (ch === '•') {
      out += '<span class="dir-key dir-neutral" role="img" aria-label="neutral">N</span>';
    } else if (ch === '↻') {
      out += '<span class="dir-key dir-spin" role="img" aria-label="full circle">↻</span>';
    } else if (ch === '+') {
      out += '<span class="input-plus">+</span>';
    } else {
      out += escapeHtml(ch);
    }
  }
  return out;
}

function getButtonTokenClass(token) {
  if (token === 'LP' || token === 'LK' || token === 'L') return 'btn-light';
  if (token === 'MP' || token === 'MK' || token === 'M') return 'btn-medium';
  if (token === 'HP' || token === 'HK' || token === 'H') return 'btn-heavy';
  if (token === 'PP' || token === 'KK' || token === 'PPP' || token === 'KKK' || token === 'OD') return 'btn-od';
  if (token === 'SA1' || token === 'SA2' || token === 'SA3' || token === 'SA' || token === 'CA') return 'btn-super';
  if (token === 'DI') return 'btn-heavy';
  if (token === 'DP' || token === 'DRC' || token === 'DR') return 'btn-drive';
  if (token === 'SP') return 'btn-od';
  if (token === 'P' || token === 'K' || token === 'A') return 'btn-any';
  if (token === 'Auto') return 'btn-auto';
  return '';
}

/**
 * Escapes input/combo notation and highlights LP/LK (Blue), MP/MK (Yellow),
 * HP/HK (Red), OD/PP/KK (Orange), SA (Purple), and Drive (Green/Red) matching SF6 colors.
 */
export function renderColoredInputHtml(text) {
  const raw = String(text ?? '');
  if (!raw) return '';

  // Match SF6 button tokens preceded by start, whitespace, direction arrows/digits, punctuation, or cr./j.
  // and followed by end, whitespace, punctuation, or another button delimiter.
  const tokenRegex = /(^|[^A-Za-z])(PPP|KKK|LP|LK|MP|MK|HP|HK|PP|KK|OD|DRC|DR|DP|DI|SA[123]?|CA|SP|Auto|A{1,3}|[LMH]{2,3}|[LMHPK])(?=$|[^A-Za-z])/g;

  let result = '';
  let lastIdx = 0;
  let match;

  while ((match = tokenRegex.exec(raw)) !== null) {
    const prefix = match[1];
    const token = match[2];
    const tokenStart = match.index + prefix.length;

    // Avoid coloring single L/M/H when followed by lowercase letters (e.g. "Low", "Medium", "Heavy")
    const afterAll = raw.slice(tokenStart + token.length);
    if (token.length === 1 && /^[a-z]/.test(afterAll)) {
      continue;
    }

    // "AA", "AAA", "LMH", "MH": one key per button, the way the game shows them
    const keys = /^(A{2,3}|[LMH]{2,3})$/.test(token) ? token.split('') : [token];
    if (keys.some((k) => !getButtonTokenClass(k))) continue;

    result += renderPlainSegment(raw.slice(lastIdx, tokenStart));
    result += keys.map((k) => `<span class="btn-tok ${getButtonTokenClass(k)}">${escapeHtml(k)}</span>`).join('');
    lastIdx = tokenStart + token.length;
  }

  result += renderPlainSegment(raw.slice(lastIdx));
  return result;
}

/**
 * Extracts the leading integer frame value for sorting/comparisons.
 */
export function parseLeadingFrame(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const s = String(val).trim();
  if (!s || /^KD/i.test(s) || /^D/i.test(s)) return null;
  const match = s.match(/^-?\d+/);
  return match ? parseInt(match[0], 10) : null;
}

export function formatFrameVal(val) {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'number') {
    return val > 0 ? `+${val}` : String(val);
  }
  return String(val);
}

export function formatStartupVal(val) {
  if (val === null || val === undefined || val === '') return '—';
  return `${val}f`;
}

/**
 * Plus (> 0) = green ('is-plus'), Negative (< 0) = red ('is-neg'), 0 / KD / null = neutral ('')
 */
export function getFrameTone(val) {
  const n = parseLeadingFrame(val);
  if (n === null || n === 0) return '';
  return n > 0 ? 'is-plus' : 'is-neg';
}

export function getOnBlockTone(onBlock) {
  return getFrameTone(onBlock);
}
