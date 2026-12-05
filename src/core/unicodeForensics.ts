// Typography & Text Forensics Suite: Unicode Byte Inspector, BiDi Detector, Homoglyph Scanner, Zero-Width & Whitespace Steganography

export interface UnicodeCharReport {
  index: number;
  char: string;
  codePoint: number;
  codePointHex: string;
  utf8Hex: string;
  utf16BeHex: string;
  utf16LeHex: string;
  script: string;
  block: string;
  isControlOrFormat: boolean;
  isBidiControl: boolean;
  bidiName?: string;
  isZeroWidth: boolean;
  zeroWidthName?: string;
}

const BIDI_CONTROLS: Record<number, string> = {
  0x200e: 'LRM (Left-to-Right Mark)',
  0x200f: 'RLM (Right-to-Left Mark)',
  0x202a: 'LRE (Left-to-Right Embedding)',
  0x202b: 'RLE (Right-to-Left Embedding)',
  0x202c: 'PDF (Pop Directional Formatting)',
  0x202d: 'LRO (Left-to-Right Override)',
  0x202e: 'RLO (Right-to-Left Override - Trojan Source!)',
  0x2066: 'LRI (Left-to-Right Isolate)',
  0x2067: 'RLI (Right-to-Left Isolate)',
  0x2068: 'FSI (First Strong Isolate)',
  0x2069: 'PDI (Pop Directional Isolate)',
  0x061c: 'ALM (Arabic Letter Mark)',
};

const ZERO_WIDTH_CHARS: Record<number, string> = {
  0x200b: 'ZWSP (Zero-Width Space)',
  0x200c: 'ZWNJ (Zero-Width Non-Joiner)',
  0x200d: 'ZWJ (Zero-Width Joiner)',
  0xfeff: 'BOM / ZWNBSP',
  0x2060: 'WJ (Word Joiner)',
  0x180e: 'MVS (Mongolian Vowel Separator)',
};

export function classifyScriptAndBlock(cp: number): { script: string; block: string } {
  if (cp <= 0x007f) return { script: 'Latin / Common', block: 'Basic Latin' };
  if (cp <= 0x00ff) return { script: 'Latin', block: 'Latin-1 Supplement' };
  if (cp <= 0x024f) return { script: 'Latin', block: 'Latin Extended' };
  if (cp >= 0x0370 && cp <= 0x03ff) return { script: 'Greek', block: 'Greek and Coptic' };
  if (cp >= 0x0400 && cp <= 0x052f) return { script: 'Cyrillic', block: 'Cyrillic' };
  if (cp >= 0x0590 && cp <= 0x05ff) return { script: 'Hebrew', block: 'Hebrew' };
  if (cp >= 0x0600 && cp <= 0x06ff) return { script: 'Arabic', block: 'Arabic' };
  if (cp >= 0x2000 && cp <= 0x206f) return { script: 'Common (Format)', block: 'General Punctuation' };
  if (cp >= 0x2100 && cp <= 0x214f) return { script: 'Common', block: 'Letterlike Symbols' };
  if (cp >= 0x4e00 && cp <= 0x9fff) return { script: 'Han', block: 'CJK Unified Ideographs' };
  if (cp >= 0xfe00 && cp <= 0xfeff) return { script: 'Common (Format)', block: 'Variation / Specials' };
  if (cp >= 0xff00 && cp <= 0xffef) return { script: 'Common / Fullwidth', block: 'Halfwidth and Fullwidth Forms' };
  if (cp >= 0x1d400 && cp <= 0x1d7ff) return { script: 'Mathematical', block: 'Mathematical Alphanumeric Symbols' };
  if (cp >= 0x1f300 && cp <= 0x1faff) return { script: 'Common', block: 'Emoji / Pictographs' };
  return { script: 'Other', block: `U+${Math.floor(cp / 256).toString(16).toUpperCase()}xx` };
}

export function inspectUnicodeString(input: string): {
  chars: UnicodeCharReport[];
  utf8TotalBytes: number;
  utf16TotalBytes: number;
  bidiCount: number;
  zeroWidthCount: number;
} {
  const encoder = new TextEncoder();
  const chars: UnicodeCharReport[] = [];
  let utf8TotalBytes = 0;
  let utf16TotalBytes = 0;
  let bidiCount = 0;
  let zeroWidthCount = 0;

  let index = 0;
  for (const ch of input) {
    const cp = ch.codePointAt(0)!;
    const utf8 = encoder.encode(ch);
    utf8TotalBytes += utf8.length;
    const utf8Hex = Array.from(utf8)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');

    const units: number[] = [];
    for (let i = 0; i < ch.length; i++) units.push(ch.charCodeAt(i));
    utf16TotalBytes += units.length * 2;
    const utf16BeHex = units
      .map((u) => `${((u >> 8) & 0xff).toString(16).padStart(2, '0').toUpperCase()} ${(u & 0xff).toString(16).padStart(2, '0').toUpperCase()}`)
      .join(' ');
    const utf16LeHex = units
      .map((u) => `${(u & 0xff).toString(16).padStart(2, '0').toUpperCase()} ${((u >> 8) & 0xff).toString(16).padStart(2, '0').toUpperCase()}`)
      .join(' ');

    const { script, block } = classifyScriptAndBlock(cp);
    const bidiName = BIDI_CONTROLS[cp];
    const zeroWidthName = ZERO_WIDTH_CHARS[cp];
    const isBidiControl = Boolean(bidiName);
    const isZeroWidth = Boolean(zeroWidthName);
    const isControlOrFormat = cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || isBidiControl || isZeroWidth;

    if (isBidiControl) bidiCount++;
    if (isZeroWidth) zeroWidthCount++;

    chars.push({
      index,
      char: isControlOrFormat ? '·' : ch,
      codePoint: cp,
      codePointHex: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'),
      utf8Hex,
      utf16BeHex,
      utf16LeHex,
      script,
      block,
      isControlOrFormat,
      isBidiControl,
      bidiName,
      isZeroWidth,
      zeroWidthName,
    });
    index++;
  }

  return { chars, utf8TotalBytes, utf16TotalBytes, bidiCount, zeroWidthCount };
}

// --- Homoglyph & Mixed-Script Spoofing Detector ---
export interface ConfusableEntry {
  skeleton: string;
  script: string;
  name: string;
}

export const CONFUSABLE_MAP: Record<number, ConfusableEntry> = {
  // Cyrillic lower
  0x0430: { skeleton: 'a', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER A' },
  0x0435: { skeleton: 'e', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER IE' },
  0x043e: { skeleton: 'o', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER O' },
  0x0440: { skeleton: 'p', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER ER' },
  0x0441: { skeleton: 'c', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER ES' },
  0x0443: { skeleton: 'y', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER U' },
  0x0445: { skeleton: 'x', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER HA' },
  0x0456: { skeleton: 'i', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER BYELORUSSIAN-UKRAINIAN I' },
  0x0455: { skeleton: 's', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER DZE' },
  0x0458: { skeleton: 'j', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER JE' },
  0x04cf: { skeleton: 'l', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER PALOCHKA' },
  0x04bb: { skeleton: 'h', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER SHHA' },
  0x0501: { skeleton: 'd', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER KOMI DE' },
  0x043a: { skeleton: 'k', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER KA' },
  0x043c: { skeleton: 'm', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER EM' },
  0x0442: { skeleton: 't', script: 'Cyrillic', name: 'CYRILLIC SMALL LETTER TE' },
  // Cyrillic upper
  0x0410: { skeleton: 'A', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER A' },
  0x0412: { skeleton: 'B', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER VE' },
  0x0415: { skeleton: 'E', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER IE' },
  0x041a: { skeleton: 'K', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER KA' },
  0x041c: { skeleton: 'M', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER EM' },
  0x041d: { skeleton: 'H', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER EN' },
  0x041e: { skeleton: 'O', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER O' },
  0x0420: { skeleton: 'P', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER ER' },
  0x0421: { skeleton: 'C', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER ES' },
  0x0422: { skeleton: 'T', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER TE' },
  0x0425: { skeleton: 'X', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER HA' },
  0x0406: { skeleton: 'I', script: 'Cyrillic', name: 'CYRILLIC CAPITAL LETTER BYELORUSSIAN-UKRAINIAN I' },
  // Greek
  0x0391: { skeleton: 'A', script: 'Greek', name: 'GREEK CAPITAL LETTER ALPHA' },
  0x0392: { skeleton: 'B', script: 'Greek', name: 'GREEK CAPITAL LETTER BETA' },
  0x0395: { skeleton: 'E', script: 'Greek', name: 'GREEK CAPITAL LETTER EPSILON' },
  0x0396: { skeleton: 'Z', script: 'Greek', name: 'GREEK CAPITAL LETTER ZETA' },
  0x0397: { skeleton: 'H', script: 'Greek', name: 'GREEK CAPITAL LETTER ETA' },
  0x0399: { skeleton: 'I', script: 'Greek', name: 'GREEK CAPITAL LETTER IOTA' },
  0x039a: { skeleton: 'K', script: 'Greek', name: 'GREEK CAPITAL LETTER KAPPA' },
  0x039c: { skeleton: 'M', script: 'Greek', name: 'GREEK CAPITAL LETTER MU' },
  0x039d: { skeleton: 'N', script: 'Greek', name: 'GREEK CAPITAL LETTER NU' },
  0x039f: { skeleton: 'O', script: 'Greek', name: 'GREEK CAPITAL LETTER OMICRON' },
  0x03a1: { skeleton: 'P', script: 'Greek', name: 'GREEK CAPITAL LETTER RHO' },
  0x03a4: { skeleton: 'T', script: 'Greek', name: 'GREEK CAPITAL LETTER TAU' },
  0x03a7: { skeleton: 'X', script: 'Greek', name: 'GREEK CAPITAL LETTER CHI' },
  0x03bf: { skeleton: 'o', script: 'Greek', name: 'GREEK SMALL LETTER OMICRON' },
  0x03b1: { skeleton: 'a', script: 'Greek', name: 'GREEK SMALL LETTER ALPHA' },
  0x03bd: { skeleton: 'v', script: 'Greek', name: 'GREEK SMALL LETTER NU' },
  0x03b9: { skeleton: 'i', script: 'Greek', name: 'GREEK SMALL LETTER IOTA' },
  // Latin / Typographic Lookalikes
  0x0131: { skeleton: 'i', script: 'Latin Extended', name: 'LATIN SMALL LETTER DOTLESS I' },
  0x0261: { skeleton: 'g', script: 'IPA/Latin', name: 'LATIN SMALL LETTER SCRIPT G' },
  0x2010: { skeleton: '-', script: 'Punctuation', name: 'HYPHEN' },
  0x2212: { skeleton: '-', script: 'Math', name: 'MINUS SIGN' },
  0xff0e: { skeleton: '.', script: 'Fullwidth', name: 'FULLWIDTH FULL STOP' },
};

export interface HomoglyphFinding {
  index: number;
  char: string;
  codePointHex: string;
  script: string;
  name: string;
  expectedLatin: string;
}

export interface HomoglyphReport {
  hasSpoofing: boolean;
  mixedScripts: string[];
  skeletonText: string;
  punycodePreview: string;
  findings: HomoglyphFinding[];
  tokens: Array<{ text: string; isSuspicious: boolean; finding?: HomoglyphFinding }>;
}

// RFC 3492 Punycode basic label encoder for domain preview
function encodePunycodeLabel(label: string): string {
  const cps = Array.from(label).map((c) => c.codePointAt(0)!);
  if (cps.every((cp) => cp < 128)) return label;

  const basic = cps.filter((cp) => cp < 128);
  let output = basic.map((cp) => String.fromCharCode(cp)).join('');
  if (basic.length > 0) output += '-';

  let n = 128;
  let delta = 0;
  let bias = 72;
  let h = basic.length;
  const b = basic.length;

  const digitToBasic = (d: number) => String.fromCharCode(d < 26 ? d + 97 : d - 26 + 48);
  const adapt = (d: number, numPoints: number, firstTime: boolean) => {
    d = firstTime ? Math.floor(d / 700) : d >> 1;
    d += Math.floor(d / numPoints);
    let k = 0;
    while (d > 455) {
      d = Math.floor(d / 35);
      k += 36;
    }
    return k + Math.floor((36 * d) / (d + 38));
  };

  while (h < cps.length) {
    const m = Math.min(...cps.filter((cp) => cp >= n));
    delta += (m - n) * (h + 1);
    n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = 36; ; k += 36) {
          const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
          if (q < t) break;
          output += digitToBasic(t + ((q - t) % (36 - t)));
          q = Math.floor((q - t) / (36 - t));
        }
        output += digitToBasic(q);
        bias = adapt(delta, h + 1, h === b);
        delta = 0;
        h++;
      }
    }
    delta++;
    n++;
  }
  return 'xn--' + output;
}

export function detectHomoglyphs(input: string): HomoglyphReport {
  const findings: HomoglyphFinding[] = [];
  const scriptsSet = new Set<string>();
  const tokens: Array<{ text: string; isSuspicious: boolean; finding?: HomoglyphFinding }> = [];
  let skeletonText = '';

  let idx = 0;
  for (const ch of input) {
    const cp = ch.codePointAt(0)!;
    const conf = CONFUSABLE_MAP[cp];
    if (conf) {
      scriptsSet.add(conf.script);
      const finding: HomoglyphFinding = {
        index: idx,
        char: ch,
        codePointHex: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'),
        script: conf.script,
        name: conf.name,
        expectedLatin: conf.skeleton,
      };
      findings.push(finding);
      tokens.push({ text: ch, isSuspicious: true, finding });
      skeletonText += conf.skeleton;
    } else {
      if ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122)) {
        scriptsSet.add('Latin');
      } else if (cp > 127) {
        const cls = classifyScriptAndBlock(cp);
        scriptsSet.add(cls.script);
        if (cls.script === 'Cyrillic' || cls.script === 'Greek') {
          const finding: HomoglyphFinding = {
            index: idx,
            char: ch,
            codePointHex: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'),
            script: cls.script,
            name: `${cls.block} Non-ASCII Character`,
            expectedLatin: '?',
          };
          findings.push(finding);
          tokens.push({ text: ch, isSuspicious: true, finding });
          skeletonText += ch;
          idx++;
          continue;
        }
      }
      tokens.push({ text: ch, isSuspicious: false });
      skeletonText += ch;
    }
    idx++;
  }

  const punycodePreview = input
    .split(/(\s+|\/|:|\?|&|=|\.)/)
    .map((segment) => {
      if (!segment || /^[\s/:?&=.]*$/.test(segment)) return segment;
      return encodePunycodeLabel(segment);
    })
    .join('');

  return {
    hasSpoofing: findings.length > 0,
    mixedScripts: Array.from(scriptsSet),
    skeletonText,
    punycodePreview,
    findings,
    tokens,
  };
}

// --- Zero-Width & Whitespace Steganography ---
export interface StegoAnalysis {
  zeroWidthCount: number;
  trailingWhitespaceLines: number;
  visualizedText: string;
  decodedZeroWidth: string;
  decodedZeroWidthBits: string;
  decodedWhitespace: string;
  decodedWhitespaceBits: string;
}

export function encodeZeroWidthStego(carrier: string, secret: string): string {
  const bytes = new TextEncoder().encode(secret);
  let bits = '';
  for (let i = 0; i < bytes.length; i++) {
    bits += bytes[i].toString(2).padStart(8, '0');
  }
  const hidden = Array.from(bits)
    .map((b) => (b === '0' ? '\u200B' : '\u200C'))
    .join('');

  const insertAt = carrier.indexOf(' ');
  if (insertAt === -1) return carrier + hidden;
  return carrier.slice(0, insertAt) + hidden + carrier.slice(insertAt);
}

export function decodeSteganography(input: string): StegoAnalysis {
  let zwCount = 0;
  let zwBits = '';
  let visualizedText = '';

  for (const ch of input) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x200b) {
      zwCount++;
      zwBits += '0';
      visualizedText += '[ZWSP:0]';
    } else if (cp === 0x200c) {
      zwCount++;
      zwBits += '1';
      visualizedText += '[ZWNJ:1]';
    } else if (cp === 0x200d) {
      zwCount++;
      visualizedText += '[ZWJ]';
    } else if (cp === 0xfeff) {
      zwCount++;
      visualizedText += '[BOM]';
    } else if (cp === 0x2060) {
      zwCount++;
      visualizedText += '[WJ]';
    } else if (cp === 0x202e) {
      visualizedText += '[RLO!]';
    } else {
      visualizedText += ch;
    }
  }

  const bitsToText = (bits: string): string => {
    const byteCount = Math.floor(bits.length / 8);
    if (byteCount === 0) return '';
    const out = new Uint8Array(byteCount);
    for (let i = 0; i < byteCount; i++) {
      out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(out);
  };

  // Trailing whitespace (SNOW-style: space = 0, tab = 1 at end of lines)
  const lines = input.split(/\r?\n/);
  let trailingWhitespaceLines = 0;
  let wsBits = '';
  for (const line of lines) {
    const match = line.match(/[ \t]+$/);
    if (match) {
      trailingWhitespaceLines++;
      for (const ws of match[0]) {
        wsBits += ws === '\t' ? '1' : '0';
      }
    }
  }

  return {
    zeroWidthCount: zwCount,
    trailingWhitespaceLines,
    visualizedText,
    decodedZeroWidth: bitsToText(zwBits),
    decodedZeroWidthBits: zwBits,
    decodedWhitespace: bitsToText(wsBits),
    decodedWhitespaceBits: wsBits,
  };
}
