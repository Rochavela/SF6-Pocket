/**
 * Move screenshots from the SuperCombo Wiki's public image folder.
 *
 * SuperCombo names SF6 move images like "SF6_Ryu_5lp.png" or
 * "SF6_Ryu_236lp_hitbox.png". MediaWiki stores each file at
 * /images/<a>/<ab>/<name>, where "ab" is the start of the MD5 hash of the
 * file name, so the URL can be worked out without calling the wiki itself.
 * Not every move has an image, and names aren't fully consistent, so we try a
 * few likely names in order and show nothing if none load.
 */

const IMAGE_ROOT = 'https://wiki.supercombo.gg/images';

// SuperCombo's file-name spelling where it differs from the frame data name.
const FILE_PREFIX_OVERRIDES = {
  'C.Viper': 'Cviper',
  'E.Honda': 'Ehonda',
  'M.Bison': 'Mbison'
};

function filePrefix(charName) {
  return FILE_PREFIX_OVERRIDES[charName] || charName.replace(/\s+/g, '_');
}

// "8LP" -> "jlp", "5MP > HP" -> "5mp_hp", "214K (air)" -> "214k"
export function moveFileSlug(numCmd) {
  if (!numCmd) return '';
  let s = String(numCmd)
    .replace(/\(.*?\)/g, '')
    .split('/')[0]
    .trim();
  s = s.replace(/^[789](?=[LMH][PK])/, 'j');
  return s
    .toLowerCase()
    .replace(/\s*>\s*/g, '_')
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_.]/g, '');
}

// Specials are often uploaded once without the strength, e.g. "623lp" is
// filed as "SF6_Ryu_623p.png". OD versions ("pp"/"kk") keep their own name.
function strengthlessSlug(slug) {
  const generic = slug.replace(/^(\d{2,})[lmh]([pk])$/, '$1$2');
  return generic !== slug ? generic : '';
}

export function getMoveImageCandidates(charName, move) {
  const slug = moveFileSlug(move?.numCmd);
  if (!charName || !slug) return [];
  const prefix = `SF6_${filePrefix(charName)}_`;
  const exact = prefix + slug;
  const generic = strengthlessSlug(slug) ? prefix + strengthlessSlug(slug) : '';
  const names = [
    `${exact}.png`,
    `${exact}_hitbox.png`,
    generic && `${generic}.png`,
    generic && `${generic}_hitbox.png`,
    `${exact}_hitbox_1.png`,
    generic && `${generic}_hitbox_1.png`,
    `${exact}_1.png`,
    `${exact}_hitbox_preview.png`,
    generic && `${generic}_hitbox_preview.png`
  ].filter(Boolean);
  return names.map(fileUrl);
}

function fileUrl(fileName) {
  const hash = md5(fileName);
  return `${IMAGE_ROOT}/${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(fileName)}`;
}

export function getWikiFrameDataUrl(charName) {
  return `https://wiki.supercombo.gg/w/Street_Fighter_6/${charName.replace(/\s+/g, '_')}/Frame_data`;
}

/* ---- MD5 (RFC 1321), small self-contained version for ASCII/UTF-8 strings ---- */

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

export function md5(str) {
  const bytes = new TextEncoder().encode(str);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array((((bytes.length + 8) >> 6) + 1) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bitLen >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLen / 2 ** 32), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < padded.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(off + i * 4, true));
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const shift = S[(i >> 4) * 4 + (i % 4)];
      const sum = (A + F + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + ((sum << shift) | (sum >>> (32 - shift)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  return [a0, b0, c0, d0]
    .map((w) => Array.from({ length: 4 }, (_, i) => ((w >>> (i * 8)) & 0xff).toString(16).padStart(2, '0')).join(''))
    .join('');
}
