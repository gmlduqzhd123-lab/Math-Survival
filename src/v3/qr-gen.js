// Offline ISO/IEC 18004 Byte-mode EC-Level-L QR Code generator (Versions 1-16, up to ~586 UTF-8 bytes).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  GF_EXP[i] = x;
  GF_EXP[i + 255] = x;
  GF_LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
function gfMul(a, b) {
  return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
}
function rsGenPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}
function rsRemainder(data, ecCount) {
  const gen = rsGenPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor) {
      for (let j = 0; j < ecCount; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

// [version, dataCodewords, ecPerBlock, [[count, dataPerBlock], ...], alignmentCenters]
const VERSIONS_L = [
  null,
  [1, 19, 7, [[1, 19]], []],
  [2, 34, 10, [[1, 34]], [6, 18]],
  [3, 55, 15, [[1, 55]], [6, 22]],
  [4, 80, 20, [[1, 80]], [6, 26]],
  [5, 108, 26, [[1, 108]], [6, 30]],
  [6, 136, 18, [[2, 68]], [6, 34]],
  [7, 156, 20, [[2, 78]], [6, 22, 38]],
  [8, 194, 24, [[2, 97]], [6, 24, 42]],
  [9, 232, 30, [[2, 116]], [6, 26, 46]],
  [10, 274, 18, [[2, 68], [2, 69]], [6, 28, 50]],
  [11, 324, 20, [[4, 81]], [6, 30, 54]],
  [12, 370, 24, [[2, 92], [2, 93]], [6, 32, 58]],
  [13, 428, 26, [[4, 107]], [6, 34, 62]],
  [14, 461, 30, [[3, 115], [1, 116]], [6, 26, 46, 66]],
  [15, 523, 22, [[5, 87], [1, 88]], [6, 26, 48, 70]],
  [16, 589, 24, [[5, 98], [1, 99]], [6, 26, 50, 74]]
];

function bchFormat(mask) {
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  for (let shift = 4; shift >= 0; shift--) {
    if (rem & (1 << (shift + 10))) rem ^= 0x537 << shift;
  }
  return ((data << 10) | rem) ^ 0x5412;
}
function bchVersion(ver) {
  let rem = ver << 12;
  for (let shift = 5; shift >= 0; shift--) {
    if (rem & (1 << (shift + 12))) rem ^= 0x1f25 << shift;
  }
  return (ver << 12) | rem;
}

function encodeData(bytes, ver, totalData) {
  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4); // Byte mode
  push(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) push(b, 8);
  const maxBits = totalData * 8;
  push(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  for (let i = 0; codewords.length < totalData; i++) codewords.push(pads[i % 2]);
  return codewords;
}

function buildCodewords(bytes, spec) {
  const [ver, totalData, ecPerBlock, groups] = spec;
  const raw = encodeData(bytes, ver, totalData);
  const dataBlocks = [], ecBlocks = [];
  let offset = 0;
  for (const [count, len] of groups) {
    for (let i = 0; i < count; i++) {
      const slice = raw.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }
  }
  const out = [];
  const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) out.push(ec[i]);
  }
  return out;
}

function createTemplate(ver, align) {
  const size = 17 + 4 * ver;
  const mod = Array.from({ length: size }, () => new Uint8Array(size));
  const fn = Array.from({ length: size }, () => new Uint8Array(size));
  const set = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mod[r][c] = dark ? 1 : 0;
    fn[r][c] = 1;
  };
  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(r0 + dr, c0 + dc, dark);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const r of align) {
    for (const c of align) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          set(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
        }
      }
    }
  }
  // Reserve format info + dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { fn[8][i] = 1; fn[i][8] = 1; }
  }
  for (let i = 0; i < 8; i++) {
    fn[8][size - 1 - i] = 1;
    if (i < 7) fn[size - 1 - i][8] = 1;
  }
  set(size - 8, 8, true);
  // Version info for V7+
  if (ver >= 7) {
    const vBits = bchVersion(ver);
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >> i) & 1) === 1;
      const r = Math.floor(i / 3), c = size - 11 + (i % 3);
      set(r, c, dark);
      set(c, r, dark);
    }
  }
  return { size, mod, fn };
}

function applyMaskAndFormat(tpl, mask) {
  const { size, mod, fn } = tpl;
  const grid = mod.map(row => new Uint8Array(row));
  const maskFn = [
    (r, c) => (r + c) % 2 === 0,
    r => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ][mask];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!fn[r][c] && maskFn(r, c)) grid[r][c] ^= 1;
    }
  }
  const fBits = bchFormat(mask);
  const topLeftCoords = [[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[7,8],[8,8],[8,7],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0]];
  for (let i = 0; i < 15; i++) {
    const dark = ((fBits >> i) & 1) === 1 ? 1 : 0;
    const [r1, c1] = topLeftCoords[i];
    grid[r1][c1] = dark;
    if (i < 8) grid[8][size - 1 - i] = dark;
    else grid[size - 15 + i][8] = dark;
  }
  return grid;
}

function penalty(grid) {
  const n = grid.length;
  let score = 0, darkCount = 0;
  for (let r = 0; r < n; r++) {
    let runR = 1, runC = 1;
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) darkCount++;
      if (c > 0) {
        if (grid[r][c] === grid[r][c - 1]) runR++;
        else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
        if (grid[c][r] === grid[c - 1][r]) runC++;
        else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
      }
      if (r < n - 1 && c < n - 1) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    if (runR >= 5) score += 3 + (runR - 5);
    if (runC >= 5) score += 3 + (runC - 5);
  }
  const pct = (darkCount * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const spec = VERSIONS_L.find(v => v && bytes.length <= v[1] - (v[0] >= 10 ? 3 : 2));
  if (!spec) throw new Error('QR 코드로 만들기에 텍스트가 너무 깁니다.');
  const [ver, , , , align] = spec;
  const codewords = buildCodewords(bytes, spec);
  const tpl = createTemplate(ver, align);
  const { size, mod, fn } = tpl;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    const up = Math.floor((size - 1 - (col < 6 ? col + 1 : col)) / 2) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (fn[r][c]) continue;
        if (bitIdx < totalBits) {
          mod[r][c] = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
      }
    }
  }
  let best = null, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMaskAndFormat(tpl, mask);
    const s = penalty(candidate);
    if (s < bestScore) { bestScore = s; best = candidate; }
  }
  return best;
}

export function qrSVG(text, label = 'QR 코드') {
  const matrix = qrMatrix(text), n = matrix.length, pad = 4, full = n + pad * 2;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) d += `M${c + pad},${r + pad}h1v1h-1z`;
    }
  }
  const safeLabel = String(label).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<svg viewBox="0 0 ${full} ${full}" role="img" aria-label="${safeLabel}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><path d="${d}" fill="#1b2d1b"/></svg>`;
}
