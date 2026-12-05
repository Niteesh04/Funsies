// Pure TypeScript SFNT (.ttf / .otf) Binary Font Table & Glyph Parser + Retro TTF Sample Generator

export interface SfntTableRecord {
  tag: string;
  checksum: number;
  offset: number;
  length: number;
}

export interface FontHeadTable {
  version: string;
  unitsPerEm: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  magicNumberHex: string;
  indexToLocFormat: number; // 0 = short (uint16/2), 1 = long (uint32)
}

export interface FontNameRecord {
  nameId: number;
  label: string;
  value: string;
}

export interface FontKernPair {
  leftGlyph: number;
  rightGlyph: number;
  leftChar: string;
  rightChar: string;
  value: number;
}

export interface GlyphPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

export interface ParsedGlyph {
  glyphId: number;
  unicodeChars: string[];
  numberOfContours: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  advanceWidth: number;
  lsb: number;
  contours: GlyphPoint[][];
  isComposite: boolean;
}

export interface ParsedFont {
  sfntVersionHex: string;
  flavor: 'TrueType (TTF)' | 'OpenType CFF (OTF)' | 'Unknown SFNT';
  numTables: number;
  tables: SfntTableRecord[];
  head: FontHeadTable | null;
  names: FontNameRecord[];
  numGlyphs: number;
  ascent: number;
  descent: number;
  lineGap: number;
  cmapEntries: Array<{ codePoint: number; char: string; glyphId: number }>;
  kernPairs: FontKernPair[];
  glyphs: Map<number, ParsedGlyph>;
}

const NAME_ID_LABELS: Record<number, string> = {
  0: 'Copyright',
  1: 'Font Family',
  2: 'Font Subfamily',
  3: 'Unique ID',
  4: 'Full Name',
  5: 'Version',
  6: 'PostScript Name',
};

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

export function parseFontBinary(buffer: ArrayBuffer): { ok: true; font: ParsedFont } | { ok: false; error: string } {
  if (buffer.byteLength < 12) {
    return { ok: false, error: 'File too small (< 12 bytes) to be a valid SFNT TrueType/OpenType font.' };
  }
  const view = new DataView(buffer);
  const sfntVersion = view.getUint32(0, false);
  const sfntVersionHex = '0x' + sfntVersion.toString(16).toUpperCase().padStart(8, '0');

  let flavor: ParsedFont['flavor'] = 'Unknown SFNT';
  if (sfntVersion === 0x00010000 || sfntVersion === 0x74727565) {
    flavor = 'TrueType (TTF)';
  } else if (sfntVersion === 0x4f54544f) {
    flavor = 'OpenType CFF (OTF)';
  } else {
    return { ok: false, error: `Invalid SFNT magic signature ${sfntVersionHex}. Expected 0x00010000 (TTF) or 'OTTO' (OTF).` };
  }

  const numTables = view.getUint16(4, false);
  if (12 + numTables * 16 > buffer.byteLength) {
    return { ok: false, error: `Corrupt table directory: declares ${numTables} tables exceeding file size.` };
  }

  const tables: SfntTableRecord[] = [];
  const tableMap = new Map<string, SfntTableRecord>();
  for (let i = 0; i < numTables; i++) {
    const base = 12 + i * 16;
    const tag = readTag(view, base);
    const checksum = view.getUint32(base + 4, false);
    const offset = view.getUint32(base + 8, false);
    const length = view.getUint32(base + 12, false);
    const rec = { tag, checksum, offset, length };
    tables.push(rec);
    tableMap.set(tag, rec);
  }

  // Parse head
  let head: FontHeadTable | null = null;
  const headRec = tableMap.get('head');
  if (headRec && headRec.offset + 54 <= buffer.byteLength) {
    const o = headRec.offset;
    const major = view.getUint16(o, false);
    const minor = view.getUint16(o + 2, false);
    const magic = view.getUint32(o + 12, false);
    head = {
      version: `${major}.${minor}`,
      magicNumberHex: '0x' + magic.toString(16).toUpperCase().padStart(8, '0'),
      unitsPerEm: view.getUint16(o + 18, false),
      xMin: view.getInt16(o + 36, false),
      yMin: view.getInt16(o + 38, false),
      xMax: view.getInt16(o + 40, false),
      yMax: view.getInt16(o + 42, false),
      indexToLocFormat: view.getInt16(o + 50, false),
    };
  }

  // Parse maxp
  let numGlyphs = 0;
  const maxpRec = tableMap.get('maxp');
  if (maxpRec && maxpRec.offset + 6 <= buffer.byteLength) {
    numGlyphs = view.getUint16(maxpRec.offset + 4, false);
  }

  // Parse hhea & hmtx
  let ascent = 800;
  let descent = -200;
  let lineGap = 0;
  let numHMetrics = 0;
  const hheaRec = tableMap.get('hhea');
  if (hheaRec && hheaRec.offset + 36 <= buffer.byteLength) {
    ascent = view.getInt16(hheaRec.offset + 4, false);
    descent = view.getInt16(hheaRec.offset + 6, false);
    lineGap = view.getInt16(hheaRec.offset + 8, false);
    numHMetrics = view.getUint16(hheaRec.offset + 34, false);
  }

  const hMetrics: Array<{ advanceWidth: number; lsb: number }> = [];
  const hmtxRec = tableMap.get('hmtx');
  if (hmtxRec && numHMetrics > 0) {
    let lastAdv = 500;
    for (let g = 0; g < Math.max(numGlyphs, numHMetrics); g++) {
      if (g < numHMetrics && hmtxRec.offset + g * 4 + 4 <= buffer.byteLength) {
        lastAdv = view.getUint16(hmtxRec.offset + g * 4, false);
        const lsb = view.getInt16(hmtxRec.offset + g * 4 + 2, false);
        hMetrics.push({ advanceWidth: lastAdv, lsb });
      } else {
        const lsbOffset = hmtxRec.offset + numHMetrics * 4 + (g - numHMetrics) * 2;
        const lsb = lsbOffset + 2 <= buffer.byteLength ? view.getInt16(lsbOffset, false) : 0;
        hMetrics.push({ advanceWidth: lastAdv, lsb });
      }
    }
  }

  // Parse name
  const names: FontNameRecord[] = [];
  const nameRec = tableMap.get('name');
  if (nameRec && nameRec.offset + 6 <= buffer.byteLength) {
    const count = view.getUint16(nameRec.offset + 2, false);
    const stringOffset = nameRec.offset + view.getUint16(nameRec.offset + 4, false);
    const seen = new Set<number>();
    for (let i = 0; i < count; i++) {
      const recOff = nameRec.offset + 6 + i * 12;
      if (recOff + 12 > buffer.byteLength) break;
      const platformId = view.getUint16(recOff, false);
      const nameId = view.getUint16(recOff + 6, false);
      const strLen = view.getUint16(recOff + 8, false);
      const strOff = stringOffset + view.getUint16(recOff + 10, false);
      if (strOff + strLen > buffer.byteLength || seen.has(nameId)) continue;
      if (!NAME_ID_LABELS[nameId]) continue;

      let value = '';
      if (platformId === 3 || platformId === 0) {
        // UTF-16BE
        for (let b = 0; b + 1 < strLen; b += 2) {
          value += String.fromCharCode(view.getUint16(strOff + b, false));
        }
      } else {
        for (let b = 0; b < strLen; b++) {
          value += String.fromCharCode(view.getUint8(strOff + b));
        }
      }
      if (value.trim()) {
        seen.add(nameId);
        names.push({ nameId, label: NAME_ID_LABELS[nameId], value: value.trim() });
      }
    }
  }

  // Parse cmap (Format 4 and Format 12)
  const cmapEntries: Array<{ codePoint: number; char: string; glyphId: number }> = [];
  const glyphToChars = new Map<number, string[]>();
  const cmapRec = tableMap.get('cmap');
  if (cmapRec && cmapRec.offset + 4 <= buffer.byteLength) {
    const numSubtables = view.getUint16(cmapRec.offset + 2, false);
    let chosenOffset = -1;
    let chosenFormat = -1;
    for (let i = 0; i < numSubtables; i++) {
      const subOff = cmapRec.offset + 4 + i * 8;
      if (subOff + 8 > buffer.byteLength) break;
      const platformId = view.getUint16(subOff, false);
      const encodingId = view.getUint16(subOff + 2, false);
      const offset = cmapRec.offset + view.getUint32(subOff + 4, false);
      if (offset + 2 > buffer.byteLength) continue;
      const format = view.getUint16(offset, false);
      if ((format === 4 || format === 12) && (platformId === 3 || platformId === 0 || chosenOffset === -1)) {
        chosenOffset = offset;
        chosenFormat = format;
        if (platformId === 3 && (encodingId === 1 || encodingId === 10)) break;
      }
    }

    if (chosenOffset !== -1 && chosenFormat === 4 && chosenOffset + 14 <= buffer.byteLength) {
      const segCount = view.getUint16(chosenOffset + 6, false) / 2;
      const endCodeBase = chosenOffset + 14;
      const startCodeBase = endCodeBase + segCount * 2 + 2;
      const idDeltaBase = startCodeBase + segCount * 2;
      const idRangeOffsetBase = idDeltaBase + segCount * 2;

      for (let s = 0; s < segCount; s++) {
        if (idRangeOffsetBase + s * 2 + 2 > buffer.byteLength) break;
        const endCode = view.getUint16(endCodeBase + s * 2, false);
        const startCode = view.getUint16(startCodeBase + s * 2, false);
        const idDelta = view.getInt16(idDeltaBase + s * 2, false);
        const idRangeOffset = view.getUint16(idRangeOffsetBase + s * 2, false);
        if (startCode === 0xffff) break;

        for (let cp = startCode; cp <= endCode && cmapEntries.length < 512; cp++) {
          let gid = 0;
          if (idRangeOffset === 0) {
            gid = (cp + idDelta) & 0xffff;
          } else {
            const addr = idRangeOffsetBase + s * 2 + idRangeOffset + (cp - startCode) * 2;
            if (addr + 2 <= buffer.byteLength) {
              const raw = view.getUint16(addr, false);
              if (raw !== 0) gid = (raw + idDelta) & 0xffff;
            }
          }
          if (gid > 0) {
            const ch = String.fromCodePoint(cp);
            cmapEntries.push({ codePoint: cp, char: ch, glyphId: gid });
            const arr = glyphToChars.get(gid) || [];
            arr.push(ch);
            glyphToChars.set(gid, arr);
          }
        }
      }
    } else if (chosenOffset !== -1 && chosenFormat === 12 && chosenOffset + 16 <= buffer.byteLength) {
      const numGroups = view.getUint32(chosenOffset + 12, false);
      for (let g = 0; g < numGroups && cmapEntries.length < 512; g++) {
        const gOff = chosenOffset + 16 + g * 12;
        if (gOff + 12 > buffer.byteLength) break;
        const startChar = view.getUint32(gOff, false);
        const endChar = view.getUint32(gOff + 4, false);
        const startGid = view.getUint32(gOff + 8, false);
        for (let cp = startChar; cp <= endChar && cmapEntries.length < 512; cp++) {
          const gid = startGid + (cp - startChar);
          const ch = String.fromCodePoint(cp);
          cmapEntries.push({ codePoint: cp, char: ch, glyphId: gid });
          const arr = glyphToChars.get(gid) || [];
          arr.push(ch);
          glyphToChars.set(gid, arr);
        }
      }
    }
  }

  // Parse kern (format 0)
  const kernPairs: FontKernPair[] = [];
  const kernRec = tableMap.get('kern');
  if (kernRec && kernRec.offset + 18 <= buffer.byteLength) {
    const nTables = view.getUint16(kernRec.offset + 2, false);
    let subOff = kernRec.offset + 4;
    for (let t = 0; t < nTables; t++) {
      if (subOff + 6 > buffer.byteLength) break;
      const subLen = view.getUint16(subOff + 2, false);
      const coverage = view.getUint16(subOff + 4, false);
      if ((coverage >> 8) === 0 && subOff + 14 <= buffer.byteLength) {
        const nPairs = view.getUint16(subOff + 6, false);
        for (let p = 0; p < Math.min(nPairs, 64); p++) {
          const pOff = subOff + 14 + p * 6;
          if (pOff + 6 > buffer.byteLength) break;
          const left = view.getUint16(pOff, false);
          const right = view.getUint16(pOff + 2, false);
          const val = view.getInt16(pOff + 4, false);
          kernPairs.push({
            leftGlyph: left,
            rightGlyph: right,
            leftChar: glyphToChars.get(left)?.[0] || `#${left}`,
            rightChar: glyphToChars.get(right)?.[0] || `#${right}`,
            value: val,
          });
        }
      }
      subOff += subLen;
    }
  }

  // Parse loca + glyf (TrueType glyph contours)
  const glyphs = new Map<number, ParsedGlyph>();
  const locaRec = tableMap.get('loca');
  const glyfRec = tableMap.get('glyf');
  if (head && locaRec && glyfRec && numGlyphs > 0) {
    const getLocaOffset = (gid: number): number => {
      if (head!.indexToLocFormat === 0) {
        const off = locaRec.offset + gid * 2;
        return off + 2 <= buffer.byteLength ? view.getUint16(off, false) * 2 : 0;
      }
      const off = locaRec.offset + gid * 4;
      return off + 4 <= buffer.byteLength ? view.getUint32(off, false) : 0;
    };

    const parseLimit = Math.min(numGlyphs, 256);
    for (let gid = 0; gid < parseLimit; gid++) {
      const startOff = getLocaOffset(gid);
      const endOff = getLocaOffset(gid + 1);
      const metric = hMetrics[gid] || { advanceWidth: 500, lsb: 0 };
      const unicodeChars = glyphToChars.get(gid) || [];

      if (endOff <= startOff || glyfRec.offset + startOff + 10 > buffer.byteLength) {
        glyphs.set(gid, {
          glyphId: gid,
          unicodeChars,
          numberOfContours: 0,
          xMin: 0,
          yMin: 0,
          xMax: 0,
          yMax: 0,
          advanceWidth: metric.advanceWidth,
          lsb: metric.lsb,
          contours: [],
          isComposite: false,
        });
        continue;
      }

      const gOff = glyfRec.offset + startOff;
      const numberOfContours = view.getInt16(gOff, false);
      const xMin = view.getInt16(gOff + 2, false);
      const yMin = view.getInt16(gOff + 4, false);
      const xMax = view.getInt16(gOff + 6, false);
      const yMax = view.getInt16(gOff + 8, false);

      if (numberOfContours < 0) {
        glyphs.set(gid, {
          glyphId: gid,
          unicodeChars,
          numberOfContours,
          xMin,
          yMin,
          xMax,
          yMax,
          advanceWidth: metric.advanceWidth,
          lsb: metric.lsb,
          contours: [],
          isComposite: true,
        });
        continue;
      }

      const endPtsOfContours: number[] = [];
      let ptr = gOff + 10;
      for (let c = 0; c < numberOfContours; c++) {
        if (ptr + 2 > buffer.byteLength) break;
        endPtsOfContours.push(view.getUint16(ptr, false));
        ptr += 2;
      }
      const totalPts = endPtsOfContours.length > 0 ? endPtsOfContours[endPtsOfContours.length - 1] + 1 : 0;
      if (ptr + 2 > buffer.byteLength) continue;
      const instructionLen = view.getUint16(ptr, false);
      ptr += 2 + instructionLen;

      const flags: number[] = [];
      while (flags.length < totalPts && ptr < buffer.byteLength) {
        const f = view.getUint8(ptr++);
        flags.push(f);
        if ((f & 0x08) !== 0 && ptr < buffer.byteLength) {
          const repeat = view.getUint8(ptr++);
          for (let r = 0; r < repeat && flags.length < totalPts; r++) flags.push(f);
        }
      }

      const xs: number[] = [];
      let curX = 0;
      for (let i = 0; i < totalPts; i++) {
        const f = flags[i] || 0;
        if (f & 0x02) {
          const dx = ptr < buffer.byteLength ? view.getUint8(ptr++) : 0;
          curX += (f & 0x10) ? dx : -dx;
        } else if (!(f & 0x10)) {
          const dx = ptr + 1 < buffer.byteLength ? view.getInt16(ptr, false) : 0;
          ptr += 2;
          curX += dx;
        }
        xs.push(curX);
      }

      const ys: number[] = [];
      let curY = 0;
      for (let i = 0; i < totalPts; i++) {
        const f = flags[i] || 0;
        if (f & 0x04) {
          const dy = ptr < buffer.byteLength ? view.getUint8(ptr++) : 0;
          curY += (f & 0x20) ? dy : -dy;
        } else if (!(f & 0x20)) {
          const dy = ptr + 1 < buffer.byteLength ? view.getInt16(ptr, false) : 0;
          ptr += 2;
          curY += dy;
        }
        ys.push(curY);
      }

      const contours: GlyphPoint[][] = [];
      let ptStart = 0;
      for (const endPt of endPtsOfContours) {
        const contour: GlyphPoint[] = [];
        for (let p = ptStart; p <= endPt && p < totalPts; p++) {
          contour.push({
            x: xs[p],
            y: ys[p],
            onCurve: (flags[p] & 0x01) !== 0,
          });
        }
        contours.push(contour);
        ptStart = endPt + 1;
      }

      glyphs.set(gid, {
        glyphId: gid,
        unicodeChars,
        numberOfContours,
        xMin,
        yMin,
        xMax,
        yMax,
        advanceWidth: metric.advanceWidth,
        lsb: metric.lsb,
        contours,
        isComposite: false,
      });
    }
  }

  return {
    ok: true,
    font: {
      sfntVersionHex,
      flavor,
      numTables,
      tables,
      head,
      names,
      numGlyphs,
      ascent,
      descent,
      lineGap,
      cmapEntries,
      kernPairs,
      glyphs,
    },
  };
}

// Point-in-polygon scanline rasterizer for TrueType contours on an N x N pixel grid
export function rasterizeGlyphToGrid(glyph: ParsedGlyph, unitsPerEm: number, gridSize = 20): number[][] {
  const grid = Array.from({ length: gridSize }, () => Array<number>(gridSize).fill(0));
  if (glyph.contours.length === 0) return grid;

  const scale = unitsPerEm > 0 ? (gridSize - 2) / unitsPerEm : 0.02;
  const xOffset = 1;
  const yBase = gridSize - 3;

  // Flatten contours into polygons
  const polys = glyph.contours.map((c) =>
    c.map((pt) => ({
      x: pt.x * scale + xOffset,
      y: yBase - pt.y * scale,
    }))
  );

  for (let row = 0; row < gridSize; row++) {
    const py = row + 0.5;
    for (let col = 0; col < gridSize; col++) {
      const px = col + 0.5;
      let inside = false;
      for (const poly of polys) {
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const xi = poly[i].x;
          const yi = poly[i].y;
          const xj = poly[j].x;
          const yj = poly[j].y;
          const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
          if (intersect) inside = !inside;
        }
      }
      if (inside) grid[row][col] = 1;
    }
  }
  return grid;
}

// --- Built-in Synthetic Spec-Compliant TrueType (.ttf) Binary Generator ---
// Generates a real SFNT TTF binary with head, hhea, maxp, hmtx, name, cmap, loca, glyf, kern tables
export function buildDemoRetroTtf(): ArrayBuffer {
  interface SimpleGlyphSpec {
    charCode: number;
    advance: number;
    contours: Array<Array<[number, number]>>;
  }

  const specs: SimpleGlyphSpec[] = [
    // GID 0: .notdef box
    {
      charCode: 0,
      advance: 600,
      contours: [
        [[50, 0], [50, 700], [550, 700], [550, 0]],
        [[130, 80], [470, 80], [470, 620], [130, 620]],
      ],
    },
    // GID 1: 'A'
    {
      charCode: 65,
      advance: 700,
      contours: [
        [[50, 0], [260, 720], [440, 720], [650, 0], [510, 0], [460, 180], [240, 180], [190, 0]],
        [[275, 290], [425, 290], [350, 560]],
      ],
    },
    // GID 2: 'B'
    {
      charCode: 66,
      advance: 700,
      contours: [
        [[80, 0], [80, 720], [480, 720], [580, 620], [580, 440], [500, 370], [600, 290], [600, 100], [490, 0]],
        [[200, 420], [200, 610], [430, 610], [460, 560], [460, 470], [420, 420]],
        [[200, 110], [200, 320], [440, 320], [480, 270], [480, 160], [430, 110]],
      ],
    },
    // GID 3: 'C'
    {
      charCode: 67,
      advance: 680,
      contours: [
        [[180, 0], [70, 110], [70, 610], [180, 720], [560, 720], [560, 590], [210, 590], [210, 130], [560, 130], [560, 0]],
      ],
    },
    // GID 4: 'E'
    {
      charCode: 69,
      advance: 640,
      contours: [
        [[80, 0], [80, 720], [560, 720], [560, 600], [210, 600], [210, 420], [490, 420], [490, 300], [210, 300], [210, 120], [560, 120], [560, 0]],
      ],
    },
    // GID 5: 'K'
    {
      charCode: 75,
      advance: 700,
      contours: [
        [[80, 0], [80, 720], [210, 720], [210, 410], [470, 720], [630, 720], [350, 370], [640, 0], [470, 0], [210, 330], [210, 0]],
      ],
    },
    // GID 6: 'V'
    {
      charCode: 86,
      advance: 700,
      contours: [
        [[60, 720], [200, 720], [350, 210], [500, 720], [640, 720], [420, 0], [280, 0]],
      ],
    },
    // GID 7: '8'
    {
      charCode: 56,
      advance: 660,
      contours: [
        [[150, 0], [70, 80], [70, 300], [150, 360], [80, 430], [80, 640], [160, 720], [500, 720], [580, 640], [580, 430], [510, 360], [590, 300], [590, 80], [510, 0]],
        [[200, 420], [200, 600], [460, 600], [460, 420]],
        [[190, 110], [190, 290], [470, 290], [470, 110]],
      ],
    },
  ];

  // Encode glyf + loca
  const glyfChunks: Uint8Array[] = [];
  const locaOffsets: number[] = [];
  let glyfPos = 0;

  for (const spec of specs) {
    locaOffsets.push(glyfPos);
    const pts = spec.contours.flat();
    let xMin = 9999;
    let yMin = 9999;
    let xMax = -9999;
    let yMax = -9999;
    for (const [x, y] of pts) {
      if (x < xMin) xMin = x;
      if (y < yMin) yMin = y;
      if (x > xMax) xMax = x;
      if (y > yMax) yMax = y;
    }

    const endPts: number[] = [];
    let acc = 0;
    for (const c of spec.contours) {
      acc += c.length;
      endPts.push(acc - 1);
    }

    const numBytes = 10 + endPts.length * 2 + 2 + pts.length + pts.length * 4;
    const paddedBytes = (numBytes + 3) & ~3;
    const gBuf = new Uint8Array(paddedBytes);
    const gv = new DataView(gBuf.buffer);
    gv.setInt16(0, spec.contours.length, false);
    gv.setInt16(2, xMin, false);
    gv.setInt16(4, yMin, false);
    gv.setInt16(6, xMax, false);
    gv.setInt16(8, yMax, false);
    let p = 10;
    for (const ep of endPts) {
      gv.setUint16(p, ep, false);
      p += 2;
    }
    gv.setUint16(p, 0, false); // instructionLength
    p += 2;
    for (let i = 0; i < pts.length; i++) gBuf[p++] = 0x01; // onCurve, 16-bit deltas
    let prevX = 0;
    for (const [x] of pts) {
      gv.setInt16(p, x - prevX, false);
      prevX = x;
      p += 2;
    }
    let prevY = 0;
    for (const [, y] of pts) {
      gv.setInt16(p, y - prevY, false);
      prevY = y;
      p += 2;
    }
    glyfChunks.push(gBuf);
    glyfPos += paddedBytes;
  }
  locaOffsets.push(glyfPos);

  const glyfTable = new Uint8Array(glyfPos);
  let gCursor = 0;
  for (const c of glyfChunks) {
    glyfTable.set(c, gCursor);
    gCursor += c.length;
  }

  const locaTable = new Uint8Array(locaOffsets.length * 4);
  const locaV = new DataView(locaTable.buffer);
  locaOffsets.forEach((off, i) => locaV.setUint32(i * 4, off, false));

  // head (54 bytes)
  const headTable = new Uint8Array(54);
  const hv = new DataView(headTable.buffer);
  hv.setUint32(0, 0x00010000, false);
  hv.setUint32(12, 0x5f0f3cf5, false); // magicNumber
  hv.setUint16(18, 1000, false); // unitsPerEm
  hv.setInt16(36, 50, false);
  hv.setInt16(38, 0, false);
  hv.setInt16(40, 650, false);
  hv.setInt16(42, 720, false);
  hv.setInt16(50, 1, false); // long loca format

  // maxp (6 bytes)
  const maxpTable = new Uint8Array(6);
  const mv = new DataView(maxpTable.buffer);
  mv.setUint32(0, 0x00005000, false);
  mv.setUint16(4, specs.length, false);

  // hhea (36 bytes)
  const hheaTable = new Uint8Array(36);
  const hhv = new DataView(hheaTable.buffer);
  hhv.setUint32(0, 0x00010000, false);
  hhv.setInt16(4, 800, false);
  hhv.setInt16(6, -200, false);
  hhv.setInt16(8, 100, false);
  hhv.setUint16(34, specs.length, false);

  // hmtx
  const hmtxTable = new Uint8Array(specs.length * 4);
  const hmv = new DataView(hmtxTable.buffer);
  specs.forEach((s, idx) => {
    hmv.setUint16(idx * 4, s.advance, false);
    hmv.setInt16(idx * 4 + 2, 50, false);
  });

  // cmap (Format 4 single-segment per glyph + sentinel)
  const mappedSpecs = specs
    .map((s, gid) => ({ cp: s.charCode, gid }))
    .filter((x) => x.cp > 0)
    .sort((a, b) => a.cp - b.cp);
  const segCount = mappedSpecs.length + 1;
  const cmapSubLen = 14 + segCount * 8 + 2;
  const cmapTable = new Uint8Array(4 + 8 + cmapSubLen);
  const cv = new DataView(cmapTable.buffer);
  cv.setUint16(0, 0, false);
  cv.setUint16(2, 1, false); // numTables
  cv.setUint16(4, 3, false); // Windows
  cv.setUint16(6, 1, false); // Unicode BMP
  cv.setUint32(8, 12, false); // subtable offset
  const sub = 12;
  cv.setUint16(sub, 4, false);
  cv.setUint16(sub + 2, cmapSubLen, false);
  cv.setUint16(sub + 6, segCount * 2, false);
  const endBase = sub + 14;
  const startBase = endBase + segCount * 2 + 2;
  const deltaBase = startBase + segCount * 2;
  const rangeBase = deltaBase + segCount * 2;
  mappedSpecs.forEach((m, i) => {
    cv.setUint16(endBase + i * 2, m.cp, false);
    cv.setUint16(startBase + i * 2, m.cp, false);
    cv.setInt16(deltaBase + i * 2, m.gid - m.cp, false);
    cv.setUint16(rangeBase + i * 2, 0, false);
  });
  cv.setUint16(endBase + (segCount - 1) * 2, 0xffff, false);
  cv.setUint16(startBase + (segCount - 1) * 2, 0xffff, false);
  cv.setInt16(deltaBase + (segCount - 1) * 2, 1, false);
  cv.setUint16(rangeBase + (segCount - 1) * 2, 0, false);

  // name table
  const nameEntries: Array<{ id: number; str: string }> = [
    { id: 1, str: 'WinCrypt88 RetroMono' },
    { id: 2, str: 'Regular' },
    { id: 4, str: 'WinCrypt88 RetroMono Regular' },
    { id: 5, str: 'Version 1.00 (1988 EGA Edition)' },
  ];
  const encodedStrs = nameEntries.map((e) => {
    const b = new Uint8Array(e.str.length);
    for (let i = 0; i < e.str.length; i++) b[i] = e.str.charCodeAt(i);
    return b;
  });
  const strStorageOff = 6 + nameEntries.length * 12;
  const totalStrBytes = encodedStrs.reduce((a, b) => a + b.length, 0);
  const nameTable = new Uint8Array(strStorageOff + totalStrBytes);
  const nv = new DataView(nameTable.buffer);
  nv.setUint16(2, nameEntries.length, false);
  nv.setUint16(4, strStorageOff, false);
  let strCursor = 0;
  nameEntries.forEach((e, i) => {
    const rec = 6 + i * 12;
    nv.setUint16(rec, 1, false); // Mac Roman 1-byte
    nv.setUint16(rec + 6, e.id, false);
    nv.setUint16(rec + 8, encodedStrs[i].length, false);
    nv.setUint16(rec + 10, strCursor, false);
    nameTable.set(encodedStrs[i], strStorageOff + strCursor);
    strCursor += encodedStrs[i].length;
  });

  // kern table (3 pairs: A+V, K+E, A+C)
  const kernPairs = [
    [1, 6, -75],
    [5, 4, -20],
    [1, 3, -35],
  ];
  const kernTable = new Uint8Array(4 + 14 + kernPairs.length * 6);
  const kv = new DataView(kernTable.buffer);
  kv.setUint16(2, 1, false); // nTables
  kv.setUint16(4, 0, false); // version
  kv.setUint16(6, 14 + kernPairs.length * 6, false);
  kv.setUint16(8, 1, false); // horizontal format 0
  kv.setUint16(10, kernPairs.length, false);
  kernPairs.forEach(([l, r, val], i) => {
    const off = 18 + i * 6;
    kv.setUint16(off, l, false);
    kv.setUint16(off + 2, r, false);
    kv.setInt16(off + 4, val, false);
  });

  const tableList: Array<{ tag: string; data: Uint8Array }> = [
    { tag: 'cmap', data: cmapTable },
    { tag: 'glyf', data: glyfTable },
    { tag: 'head', data: headTable },
    { tag: 'hhea', data: hheaTable },
    { tag: 'hmtx', data: hmtxTable },
    { tag: 'kern', data: kernTable },
    { tag: 'loca', data: locaTable },
    { tag: 'maxp', data: maxpTable },
    { tag: 'name', data: nameTable },
  ].sort((a, b) => a.tag.localeCompare(b.tag));

  const headerSize = 12 + tableList.length * 16;
  let totalSize = headerSize;
  const paddedTables = tableList.map((t) => {
    const padLen = (t.data.length + 3) & ~3;
    const buf = new Uint8Array(padLen);
    buf.set(t.data);
    const offset = totalSize;
    totalSize += padLen;
    return { tag: t.tag, rawLen: t.data.length, buf, offset };
  });

  const finalBuf = new ArrayBuffer(totalSize);
  const fv = new DataView(finalBuf);
  const outBytes = new Uint8Array(finalBuf);
  fv.setUint32(0, 0x00010000, false);
  fv.setUint16(4, paddedTables.length, false);

  const calcSfntChecksum = (buf: Uint8Array): number => {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let sum = 0;
    for (let i = 0; i + 3 < buf.length; i += 4) {
      sum = (sum + v.getUint32(i, false)) >>> 0;
    }
    return sum;
  };

  paddedTables.forEach((t, i) => {
    const rec = 12 + i * 16;
    for (let k = 0; k < 4; k++) outBytes[rec + k] = t.tag.charCodeAt(k);
    fv.setUint32(rec + 4, calcSfntChecksum(t.buf), false);
    fv.setUint32(rec + 8, t.offset, false);
    fv.setUint32(rec + 12, t.rawLen, false);
    outBytes.set(t.buf, t.offset);
  });

  return finalBuf;
}
