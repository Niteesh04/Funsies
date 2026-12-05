// Classical Cryptanalysis & Cipher Lab pure algorithms

export const ENGLISH_FREQ: Record<string, number> = {
  A: 0.08167, B: 0.01492, C: 0.02782, D: 0.04253, E: 0.12702,
  F: 0.02228, G: 0.02015, H: 0.06094, I: 0.06966, J: 0.00153,
  K: 0.00772, L: 0.04025, M: 0.02406, N: 0.06749, O: 0.07507,
  P: 0.01929, Q: 0.00095, R: 0.05987, S: 0.06327, T: 0.09056,
  U: 0.02758, V: 0.00978, W: 0.02360, X: 0.00150, Y: 0.01974,
  Z: 0.00074,
};

export interface LetterFreqRow {
  letter: string;
  count: number;
  observedPct: number;
  expectedPct: number;
}

export interface NGramItem {
  gram: string;
  count: number;
}

export interface FrequencyAnalysis {
  totalChars: number;
  totalLetters: number;
  byteLength: number;
  shannonEntropy: number; // bits per byte (UTF-8)
  ioc: number;            // Index of Coincidence on A-Z
  chiSquared: number;     // Chi-squared against English
  letters: LetterFreqRow[];
  bigrams: NGramItem[];
  trigrams: NGramItem[];
}

export function computeShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) {
    counts[bytes[i]]++;
  }
  let entropy = 0;
  const n = bytes.length;
  for (let i = 0; i < 256; i++) {
    if (counts[i] > 0) {
      const p = counts[i] / n;
      entropy -= p * Math.log2(p);
    }
  }
  return entropy;
}

export function computeIoC(text: string): number {
  const letters = text.toUpperCase().replace(/[^A-Z]/g, '');
  const n = letters.length;
  if (n < 2) return 0;
  const counts = new Uint32Array(26);
  for (let i = 0; i < n; i++) {
    counts[letters.charCodeAt(i) - 65]++;
  }
  let numerator = 0;
  for (let i = 0; i < 26; i++) {
    numerator += counts[i] * (counts[i] - 1);
  }
  return numerator / (n * (n - 1));
}

export function computeChiSquaredEnglish(text: string): number {
  const letters = text.toUpperCase().replace(/[^A-Z]/g, '');
  const n = letters.length;
  if (n === 0) return 0;
  const counts = new Uint32Array(26);
  for (let i = 0; i < n; i++) {
    counts[letters.charCodeAt(i) - 65]++;
  }
  let chi2 = 0;
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    const expected = ENGLISH_FREQ[ch] * n;
    if (expected > 0) {
      const diff = counts[i] - expected;
      chi2 += (diff * diff) / expected;
    }
  }
  return chi2;
}

export function analyzeFrequencies(input: string): FrequencyAnalysis {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(input);
  const shannonEntropy = computeShannonEntropy(bytes);
  const cleanLetters = input.toUpperCase().replace(/[^A-Z]/g, '');
  const totalLetters = cleanLetters.length;
  const counts = new Uint32Array(26);
  for (let i = 0; i < totalLetters; i++) {
    counts[cleanLetters.charCodeAt(i) - 65]++;
  }

  const letters: LetterFreqRow[] = [];
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(65 + i);
    letters.push({
      letter,
      count: counts[i],
      observedPct: totalLetters > 0 ? (counts[i] / totalLetters) * 100 : 0,
      expectedPct: ENGLISH_FREQ[letter] * 100,
    });
  }

  const bigramMap = new Map<string, number>();
  const trigramMap = new Map<string, number>();
  for (let i = 0; i < cleanLetters.length - 1; i++) {
    const bg = cleanLetters.slice(i, i + 2);
    bigramMap.set(bg, (bigramMap.get(bg) || 0) + 1);
    if (i < cleanLetters.length - 2) {
      const tg = cleanLetters.slice(i, i + 3);
      trigramMap.set(tg, (trigramMap.get(tg) || 0) + 1);
    }
  }

  const bigrams = Array.from(bigramMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([gram, count]) => ({ gram, count }));

  const trigrams = Array.from(trigramMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([gram, count]) => ({ gram, count }));

  return {
    totalChars: Array.from(input).length,
    totalLetters,
    byteLength: bytes.length,
    shannonEntropy,
    ioc: computeIoC(input),
    chiSquared: computeChiSquaredEnglish(input),
    letters,
    bigrams,
    trigrams,
  };
}

export function caesarTransform(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      out += String.fromCharCode(((code - 65 + s) % 26) + 65);
    } else if (code >= 97 && code <= 122) {
      out += String.fromCharCode(((code - 97 + s) % 26) + 97);
    } else {
      out += text[i];
    }
  }
  return out;
}

export interface CaesarCandidate {
  shift: number;
  chiSquared: number;
  plaintext: string;
}

export function crackCaesar(ciphertext: string): CaesarCandidate[] {
  const candidates: CaesarCandidate[] = [];
  for (let shift = 0; shift < 26; shift++) {
    const plaintext = caesarTransform(ciphertext, -shift);
    candidates.push({
      shift,
      chiSquared: computeChiSquaredEnglish(plaintext),
      plaintext,
    });
  }
  return candidates.sort((a, b) => a.chiSquared - b.chiSquared);
}

export function vigenereTransform(text: string, key: string, decrypt = false): string {
  const cleanKey = key.toUpperCase().replace(/[^A-Z]/g, '');
  if (!cleanKey) return text;
  let out = '';
  let ki = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const k = cleanKey.charCodeAt(ki % cleanKey.length) - 65;
    if (code >= 65 && code <= 90) {
      const shifted = decrypt ? (code - 65 - k + 26) % 26 : (code - 65 + k) % 26;
      out += String.fromCharCode(shifted + 65);
      ki++;
    } else if (code >= 97 && code <= 122) {
      const shifted = decrypt ? (code - 97 - k + 26) % 26 : (code - 97 + k) % 26;
      out += String.fromCharCode(shifted + 97);
      ki++;
    } else {
      out += text[i];
    }
  }
  return out;
}

export interface VigenereCrackResult {
  estimatedKeyLength: number;
  recoveredKey: string;
  chiSquared: number;
  plaintext: string;
  keyLengthScores: Array<{ length: number; avgIoC: number }>;
}

export function crackVigenere(ciphertext: string, maxKeyLen = 16): VigenereCrackResult {
  const letters = ciphertext.toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length < 4) {
    return {
      estimatedKeyLength: 1,
      recoveredKey: 'A',
      chiSquared: computeChiSquaredEnglish(ciphertext),
      plaintext: ciphertext,
      keyLengthScores: [],
    };
  }

  const limit = Math.min(maxKeyLen, Math.max(2, Math.floor(letters.length / 2)));
  const keyLengthScores: Array<{ length: number; avgIoC: number }> = [];

  for (let len = 1; len <= limit; len++) {
    let iocSum = 0;
    for (let col = 0; col < len; col++) {
      let slice = '';
      for (let idx = col; idx < letters.length; idx += len) {
        slice += letters[idx];
      }
      iocSum += computeIoC(slice);
    }
    keyLengthScores.push({ length: len, avgIoC: iocSum / len });
  }

  // Pick shortest key length whose IoC is closest to English (~0.0667) or highest peak
  // Prefer smallest length within 0.008 of the maximum IoC to avoid harmonics (e.g. 2x keyLen)
  const maxIoC = Math.max(...keyLengthScores.map((s) => s.avgIoC));
  const bestCandidate =
    keyLengthScores.find((s) => s.avgIoC >= maxIoC - 0.008 && s.avgIoC > 0.05) ||
    keyLengthScores.reduce((best, cur) => (cur.avgIoC > best.avgIoC ? cur : best), keyLengthScores[0]);

  const keyLen = bestCandidate ? bestCandidate.length : 1;
  let recoveredKey = '';
  for (let col = 0; col < keyLen; col++) {
    let slice = '';
    for (let idx = col; idx < letters.length; idx += keyLen) {
      slice += letters[idx];
    }
    const bestShift = crackCaesar(slice)[0]?.shift ?? 0;
    recoveredKey += String.fromCharCode(65 + bestShift);
  }

  const plaintext = vigenereTransform(ciphertext, recoveredKey, true);
  return {
    estimatedKeyLength: keyLen,
    recoveredKey,
    chiSquared: computeChiSquaredEnglish(plaintext),
    plaintext,
    keyLengthScores,
  };
}

export function scoreEnglishPrintable(bytes: Uint8Array): number {
  let score = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 65 && b <= 90) {
      score += ENGLISH_FREQ[String.fromCharCode(b)] * 100;
    } else if (b >= 97 && b <= 122) {
      score += ENGLISH_FREQ[String.fromCharCode(b - 32)] * 105;
    } else if (b === 32) {
      score += 12;
    } else if (b === 10 || b === 13 || b === 9) {
      score += 2;
    } else if (b >= 48 && b <= 57) {
      score += 3;
    } else if (b >= 33 && b <= 126) {
      score += 2;
    } else {
      score -= 100;
    }
  }
  return score;
}

export function parseHexBytes(hexStr: string): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  const cleaned = hexStr.replace(/\s+/g, '').replace(/^0x/i, '');
  if (cleaned.length === 0) {
    return { ok: true, bytes: new Uint8Array(0) };
  }
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) {
    return { ok: false, error: 'Input contains non-hexadecimal characters (expected 0-9, A-F).' };
  }
  if (cleaned.length % 2 !== 0) {
    return { ok: false, error: `Odd hex nibble count (${cleaned.length} chars). Hex bytes must have even length.` };
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return { ok: true, bytes };
}

export function bytesToHex(bytes: Uint8Array, spaced = false): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    parts.push(bytes[i].toString(16).padStart(2, '0'));
  }
  return spaced ? parts.join(' ') : parts.join('');
}

export function xorBytes(data: Uint8Array, key: Uint8Array): Uint8Array {
  if (key.length === 0) return new Uint8Array(data);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    out[i] = data[i] ^ key[i % key.length];
  }
  return out;
}

export interface XorCandidate {
  keyByte: number;
  keyHex: string;
  keyChar: string;
  score: number;
  plaintext: string;
}

export function crackSingleByteXor(cipherBytes: Uint8Array, topN = 12): XorCandidate[] {
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const results: XorCandidate[] = [];
  for (let k = 0; k < 256; k++) {
    const plain = new Uint8Array(cipherBytes.length);
    for (let i = 0; i < cipherBytes.length; i++) {
      plain[i] = cipherBytes[i] ^ k;
    }
    const score = scoreEnglishPrintable(plain);
    const printableChar = k >= 32 && k <= 126 ? String.fromCharCode(k) : '.';
    results.push({
      keyByte: k,
      keyHex: '0x' + k.toString(16).padStart(2, '0').toUpperCase(),
      keyChar: printableChar,
      score,
      plaintext: decoder.decode(plain),
    });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, topN);
}

export function substitutionTransform(text: string, keyAlphabet26: string, decrypt = false): { ok: true; output: string } | { ok: false; error: string } {
  const clean = keyAlphabet26.toUpperCase().replace(/[^A-Z]/g, '');
  if (clean.length !== 26 || new Set(clean).size !== 26) {
    return {
      ok: false,
      error: `Substitution key must contain all 26 unique letters A-Z (got ${clean.length} letters, ${new Set(clean).size} unique).`,
    };
  }
  const map = new Map<string, string>();
  for (let i = 0; i < 26; i++) {
    const plain = String.fromCharCode(65 + i);
    const cipher = clean[i];
    if (decrypt) {
      map.set(cipher, plain);
    } else {
      map.set(plain, cipher);
    }
  }
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const upper = ch.toUpperCase();
    const mapped = map.get(upper);
    if (mapped) {
      out += ch === upper ? mapped : mapped.toLowerCase();
    } else {
      out += ch;
    }
  }
  return { ok: true, output: out };
}
