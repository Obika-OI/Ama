/**
 * Zero-dependency ISO/IEC 18004 QR Code Generator (Error Correction Level M, Versions 1-20, Byte mode).
 * Used by OfflineQrCode so Care Village invite links and `#k=` encryption keys
 * render completely offline without external npm packages or third-party HTTP APIs.
 */

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecTotal: number;
  blocks: number;
  align: readonly number[];
}

// ISO/IEC 18004 Level M specifications for Versions 1 through 20
const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecTotal: 10, blocks: 1, align: [] },
  { version: 2, totalCodewords: 44, ecTotal: 16, blocks: 1, align: [6, 18] },
  { version: 3, totalCodewords: 70, ecTotal: 26, blocks: 1, align: [6, 22] },
  { version: 4, totalCodewords: 100, ecTotal: 36, blocks: 2, align: [6, 26] },
  { version: 5, totalCodewords: 134, ecTotal: 48, blocks: 2, align: [6, 30] },
  { version: 6, totalCodewords: 172, ecTotal: 64, blocks: 4, align: [6, 34] },
  { version: 7, totalCodewords: 196, ecTotal: 72, blocks: 4, align: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecTotal: 88, blocks: 4, align: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecTotal: 110, blocks: 5, align: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecTotal: 130, blocks: 5, align: [6, 28, 50] },
  { version: 11, totalCodewords: 404, ecTotal: 150, blocks: 5, align: [6, 30, 54] },
  { version: 12, totalCodewords: 466, ecTotal: 176, blocks: 8, align: [6, 32, 58] },
  { version: 13, totalCodewords: 532, ecTotal: 198, blocks: 9, align: [6, 34, 62] },
  { version: 14, totalCodewords: 581, ecTotal: 216, blocks: 9, align: [6, 26, 46, 66] },
  { version: 15, totalCodewords: 655, ecTotal: 240, blocks: 10, align: [6, 26, 48, 70] },
  { version: 16, totalCodewords: 733, ecTotal: 280, blocks: 10, align: [6, 26, 50, 74] },
  { version: 17, totalCodewords: 815, ecTotal: 308, blocks: 11, align: [6, 30, 54, 78] },
  { version: 18, totalCodewords: 901, ecTotal: 338, blocks: 13, align: [6, 30, 56, 82] },
  { version: 19, totalCodewords: 991, ecTotal: 364, blocks: 14, align: [6, 30, 58, 86] },
  { version: 20, totalCodewords: 1085, ecTotal: 416, blocks: 16, align: [6, 34, 62, 90] },
];

// GF(256) lookup tables modulo 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomon(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGenerator(ecCount);
  const work = new Uint8Array(data.length + ecCount);
  work.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = work[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        work[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return work.slice(data.length);
}

function getVersionSpec(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const dataBytes = spec.totalCodewords - spec.ecTotal;
    const countBits = spec.version <= 9 ? 8 : 16;
    const maxDataBytes = Math.floor((dataBytes * 8 - 4 - countBits) / 8);
    if (byteLength <= maxDataBytes) {
      return spec;
    }
  }
  throw new Error(`QR payload (${byteLength} bytes) exceeds Version 20 Level M capacity`);
}

function pushBits(bits: number[], value: number, bitLength: number): void {
  for (let i = bitLength - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1);
  }
}

function buildEncodedCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataTotal = spec.totalCodewords - spec.ecTotal;
  const countBits = spec.version <= 9 ? 8 : 16;

  const bits: number[] = [];
  // Byte mode indicator: 0100
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, countBits);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bits, bytes[i], 8);
  }

  const totalDataBits = dataTotal * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataBytes = new Uint8Array(dataTotal);
  const encodedByteLen = bits.length / 8;
  for (let i = 0; i < encodedByteLen; i++) {
    let b = 0;
    for (let bit = 0; bit < 8; bit++) {
      b = (b << 1) | bits[i * 8 + bit];
    }
    dataBytes[i] = b;
  }

  let padToggle = 0;
  for (let i = encodedByteLen; i < dataTotal; i++) {
    dataBytes[i] = padToggle === 0 ? 0xec : 0x11;
    padToggle ^= 1;
  }

  // Split into ISO Group 1 (short) and Group 2 (long) blocks
  const blocksCount = spec.blocks;
  const ecPerBlock = spec.ecTotal / blocksCount;
  const shortLen = Math.floor(dataTotal / blocksCount);
  const longBlocksCount = dataTotal % blocksCount;
  const shortBlocksCount = blocksCount - longBlocksCount;

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  let offset = 0;
  for (let b = 0; b < blocksCount; b++) {
    const len = b < shortBlocksCount ? shortLen : shortLen + 1;
    const slice = dataBytes.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(slice);
    ecBlocks.push(computeReedSolomon(slice, ecPerBlock));
  }

  // Interleave data codewords, then error-correction codewords
  const out = new Uint8Array(spec.totalCodewords);
  let idx = 0;
  const maxDataLen = longBlocksCount > 0 ? shortLen + 1 : shortLen;
  for (let col = 0; col < maxDataLen; col++) {
    for (let b = 0; b < blocksCount; b++) {
      if (col < dataBlocks[b].length) {
        out[idx++] = dataBlocks[b][col];
      }
    }
  }
  for (let col = 0; col < ecPerBlock; col++) {
    for (let b = 0; b < blocksCount; b++) {
      out[idx++] = ecBlocks[b][col];
    }
  }

  return out;
}

function getBchFormatBits(maskPattern: number): number {
  // Error correction Level M format indicator bits = 00
  const data = (0b00 << 3) | (maskPattern & 0b111);
  let d = data << 10;
  while (getMsbIndex(d) >= 10) {
    d ^= 0x537 << (getMsbIndex(d) - 10);
  }
  return ((data << 10) | d) ^ 0x5412;
}

function getBchVersionBits(version: number): number {
  let d = version << 12;
  while (getMsbIndex(d) >= 12) {
    d ^= 0x1f25 << (getMsbIndex(d) - 12);
  }
  return (version << 12) | d;
}

function getMsbIndex(value: number): number {
  let idx = -1;
  let v = value;
  while (v > 0) {
    idx++;
    v >>>= 1;
  }
  return idx;
}

function isMaskApplied(maskId: number, row: number, col: number): boolean {
  switch (maskId) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function evaluatePenalty(modules: Uint8Array, size: number): number {
  let penalty = 0;

  // N1: adjacent modules in row/column with same color (>= 5 in a row -> 3 + (run - 5))
  for (let r = 0; r < size; r++) {
    let runColor = modules[r * size];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const val = modules[r * size + c];
      if (val === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = val;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const val = modules[r * size + c];
      if (val === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = val;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r * size + c];
      if (
        v === modules[r * size + c + 1] &&
        v === modules[(r + 1) * size + c] &&
        v === modules[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // N3: 1:1:3:1:1 pattern (1011101) with 4 light modules on either side
  const matchesFinderLike = (line: Uint8Array, start: number): boolean => {
    const core =
      line[start] === 1 &&
      line[start + 1] === 0 &&
      line[start + 2] === 1 &&
      line[start + 3] === 1 &&
      line[start + 4] === 1 &&
      line[start + 5] === 0 &&
      line[start + 6] === 1;
    if (!core) return false;
    const beforeClear =
      start >= 4 &&
      line[start - 1] === 0 &&
      line[start - 2] === 0 &&
      line[start - 3] === 0 &&
      line[start - 4] === 0;
    const afterClear =
      start + 10 < line.length &&
      line[start + 7] === 0 &&
      line[start + 8] === 0 &&
      line[start + 9] === 0 &&
      line[start + 10] === 0;
    return beforeClear || afterClear;
  };

  const lineBuf = new Uint8Array(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) lineBuf[c] = modules[r * size + c];
    for (let c = 0; c <= size - 7; c++) {
      if (matchesFinderLike(lineBuf, c)) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) lineBuf[r] = modules[r * size + c];
    for (let r = 0; r <= size - 7; r++) {
      if (matchesFinderLike(lineBuf, r)) penalty += 40;
    }
  }

  // N4: dark module balance around 50%
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] === 1) darkCount++;
  }
  const percent = (darkCount * 100) / (size * size);
  const prev5 = Math.abs(Math.floor(percent / 5) * 5 - 50) / 5;
  const next5 = Math.abs(Math.ceil(percent / 5) * 5 - 50) / 5;
  penalty += Math.min(prev5, next5) * 10;

  return penalty;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: Uint8Array;
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = getVersionSpec(bytes.length);
  const codewords = buildEncodedCodewords(bytes, spec);
  const size = spec.version * 4 + 17;

  const base = new Uint8Array(size * size);
  const isReserved = new Uint8Array(size * size);

  const setReserved = (r: number, c: number, val: number): void => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    base[r * size + c] = val;
    isReserved[r * size + c] = 1;
  };

  // Finder patterns + 1-module white separator
  const drawFinder = (top: number, left: number): void => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
          setReserved(r, c, 0);
        } else {
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setReserved(r, c, dist === 3 || dist <= 1 ? 1 : 0);
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    setReserved(6, i, bit);
    setReserved(i, 6, bit);
  }

  // Dark module
  setReserved(size - 8, 8, 1);

  // Alignment patterns (skip only the 3 corner finder zones)
  const align = spec.align;
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const cy = align[i];
      const cx = align[j];
      const overlapsFinder =
        (cy <= 8 && cx <= 8) ||
        (cy <= 8 && cx >= size - 9) ||
        (cy >= size - 9 && cx <= 8);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setReserved(cy + dy, cx + dx, dist === 2 || dist === 0 ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info zones
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setReserved(8, i, 0);
      setReserved(i, 8, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    setReserved(8, size - 1 - i, 0);
    if (i < 7) {
      setReserved(size - 1 - i, 8, 0);
    }
  }

  // Populate version information (Versions 7+)
  if (spec.version >= 7) {
    const vBits = getBchVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const row = Math.floor(i / 3);
      const col = (i % 3) + size - 11;
      setReserved(row, col, bit);
      setReserved(col, row, bit);
    }
  }

  // Place data & EC bits in upward/downward 2-column zigzag
  const unmasked = new Uint8Array(base);
  let byteIdx = 0;
  let bitInByte = 7;
  let upward = true;

  const nextBit = (): number => {
    if (byteIdx >= codewords.length) return 0;
    const bit = (codewords[byteIdx] >>> bitInByte) & 1;
    bitInByte--;
    if (bitInByte < 0) {
      bitInByte = 7;
      byteIdx++;
    }
    return bit;
  };

  let rightCol = size - 1;
  while (rightCol >= 1) {
    if (rightCol === 6) {
      rightCol -= 1;
    }
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const col = rightCol - offset;
        if (isReserved[row * size + col] === 0) {
          unmasked[row * size + col] = nextBit();
        }
      }
    }
    upward = !upward;
    rightCol -= 2;
  }

  // Evaluate all 8 ISO masks and pick the lowest penalty
  let bestModules = new Uint8Array(size * size);
  let bestPenalty = Number.POSITIVE_INFINITY;

  for (let maskId = 0; maskId < 8; maskId++) {
    const candidate = new Uint8Array(unmasked);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isReserved[r * size + c] === 0 && isMaskApplied(maskId, r, c)) {
          candidate[r * size + c] ^= 1;
        }
      }
    }

    // Write 15-bit format information
    const fBits = getBchFormatBits(maskId);
    for (let i = 0; i < 15; i++) {
      const bit = (fBits >>> i) & 1;
      // Vertical strip: top-left (rows 0..8, col 8) and bottom-left (rows size-7..size-1, col 8)
      if (i < 6) {
        candidate[i * size + 8] = bit;
      } else if (i < 8) {
        candidate[(i + 1) * size + 8] = bit;
      } else {
        candidate[(size - 15 + i) * size + 8] = bit;
      }

      // Horizontal strip: top-right (row 8, cols size-8..size-1) and top-left (row 8, cols 0..7)
      if (i < 8) {
        candidate[8 * size + (size - i - 1)] = bit;
      } else if (i < 9) {
        candidate[8 * size + (15 - i)] = bit;
      } else {
        candidate[8 * size + (15 - i - 1)] = bit;
      }
    }

    // Ensure dark module stays set
    candidate[(size - 8) * size + 8] = 1;

    const penalty = evaluatePenalty(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size,
    modules: bestModules,
  };
}

export interface RenderQrOptions {
  size?: number;
  margin?: number;
  dark?: string;
  light?: string;
}

export function renderQrSvg(text: string, options: RenderQrOptions = {}): string {
  const {
    size = 192,
    margin = 1,
    dark = '#26231F',
    light = '#FFFFFF',
  } = options;

  const matrix = generateQrMatrix(text);
  const viewSize = matrix.size + margin * 2;
  const pathParts: string[] = [];

  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r * matrix.size + c] === 1) {
        pathParts.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges">`,
    `<rect width="${viewSize}" height="${viewSize}" fill="${light}"/>`,
    `<path fill="${dark}" d="${pathParts.join('')}"/>`,
    '</svg>',
  ].join('');
}

export function renderQrDataUrl(text: string, options: RenderQrOptions = {}): string {
  const svg = renderQrSvg(text, options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
