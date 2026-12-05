// Hash Identifier, Pure-TS MD5 / BLAKE3 / CRC32 + WebCrypto SHA-1/256/512, and CyberChef-style Encoding Pipeline

import { bytesToHex, caesarTransform, parseHexBytes, xorBytes } from './classicalCrypto';

// --- Pure TypeScript MD5 (RFC 1321) ---
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);

export function md5Hex(input: Uint8Array): string {
  const origBitLen = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const padded = new Uint8Array(input.length + 1 + padLen + 8);
  padded.set(input, 0);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, origBitLen >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(origBitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < padded.length; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(offset + j * 4, true);

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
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
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const rot = ((F << MD5_S[i]) | (F >>> (32 - MD5_S[i]))) >>> 0;
      B = (B + rot) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return bytesToHex(out);
}

// --- Pure TypeScript BLAKE3 (standard spec up to multi-chunk tree) ---
const B3_IV = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);
const B3_MSG_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const CHUNK_START = 1 << 0;
const CHUNK_END = 1 << 1;
const PARENT = 1 << 2;
const ROOT = 1 << 3;

function rotr32(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

function b3G(state: Uint32Array, a: number, b: number, c: number, d: number, mx: number, my: number): void {
  state[a] = (state[a] + state[b] + mx) >>> 0;
  state[d] = rotr32(state[d] ^ state[a], 16);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotr32(state[b] ^ state[c], 12);
  state[a] = (state[a] + state[b] + my) >>> 0;
  state[d] = rotr32(state[d] ^ state[a], 8);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotr32(state[b] ^ state[c], 7);
}

function b3Round(state: Uint32Array, m: Uint32Array): void {
  b3G(state, 0, 4, 8, 12, m[0], m[1]);
  b3G(state, 1, 5, 9, 13, m[2], m[3]);
  b3G(state, 2, 6, 10, 14, m[4], m[5]);
  b3G(state, 3, 7, 11, 15, m[6], m[7]);
  b3G(state, 0, 5, 10, 15, m[8], m[9]);
  b3G(state, 1, 6, 11, 12, m[10], m[11]);
  b3G(state, 2, 7, 8, 13, m[12], m[13]);
  b3G(state, 3, 4, 9, 14, m[14], m[15]);
}

function b3Compress(cv: Uint32Array, blockBytes: Uint8Array, counter: bigint, blockLen: number, flags: number): Uint32Array {
  const m = new Uint32Array(16);
  const padded = new Uint8Array(64);
  padded.set(blockBytes.slice(0, 64));
  const view = new DataView(padded.buffer);
  for (let i = 0; i < 16; i++) m[i] = view.getUint32(i * 4, true);

  const state = new Uint32Array([
    cv[0], cv[1], cv[2], cv[3],
    cv[4], cv[5], cv[6], cv[7],
    B3_IV[0], B3_IV[1], B3_IV[2], B3_IV[3],
    Number(counter & 0xffffffffn), Number((counter >> 32n) & 0xffffffffn), blockLen >>> 0, flags >>> 0,
  ]);

  let msg = m;
  for (let r = 0; r < 7; r++) {
    b3Round(state, msg);
    if (r < 6) {
      const permuted = new Uint32Array(16);
      for (let i = 0; i < 16; i++) permuted[i] = msg[B3_MSG_PERM[i]];
      msg = permuted;
    }
  }
  for (let i = 0; i < 8; i++) {
    state[i] = (state[i] ^ state[i + 8]) >>> 0;
    state[i + 8] = (state[i + 8] ^ cv[i]) >>> 0;
  }
  return state;
}

export function blake3Hex(input: Uint8Array): string {
  const cvStack: Uint32Array[] = [];

  const wordsToBytes = (words: Uint32Array, countWords = 8): Uint8Array => {
    const out = new Uint8Array(countWords * 4);
    const view = new DataView(out.buffer);
    for (let i = 0; i < countWords; i++) view.setUint32(i * 4, words[i], true);
    return out;
  };

  const parentCv = (left: Uint32Array, right: Uint32Array): Uint32Array => {
    const block = new Uint8Array(64);
    block.set(wordsToBytes(left, 8), 0);
    block.set(wordsToBytes(right, 8), 32);
    return b3Compress(B3_IV, block, 0n, 64, PARENT).slice(0, 8);
  };

  const totalChunks = Math.max(1, Math.ceil(input.length / 1024));
  let finalState: { cv: Uint32Array; block: Uint8Array; counter: bigint; blockLen: number; flags: number } | null = null;

  for (let c = 0; c < totalChunks; c++) {
    const chunkSlice = input.slice(c * 1024, Math.min((c + 1) * 1024, input.length));
    let cv = new Uint32Array(B3_IV);
    const numBlocks = Math.max(1, Math.ceil(chunkSlice.length / 64));

    for (let b = 0; b < numBlocks; b++) {
      const blk = chunkSlice.slice(b * 64, Math.min((b + 1) * 64, chunkSlice.length));
      let flags = 0;
      if (b === 0) flags |= CHUNK_START;
      if (b === numBlocks - 1) flags |= CHUNK_END;

      if (c === totalChunks - 1 && b === numBlocks - 1 && totalChunks === 1) {
        finalState = { cv, block: blk, counter: BigInt(c), blockLen: blk.length, flags: flags | ROOT };
      } else {
        const out = b3Compress(cv, blk, BigInt(c), blk.length, flags);
        cv = out.slice(0, 8);
      }
    }

    if (totalChunks > 1) {
      cvStack.push(cv);
      let total = c + 1;
      if (c < totalChunks - 1) {
        while ((total & 1) === 0 && cvStack.length >= 2) {
          const r = cvStack.pop()!;
          const l = cvStack.pop()!;
          cvStack.push(parentCv(l, r));
          total >>= 1;
        }
      }
    }
  }

  if (totalChunks > 1) {
    while (cvStack.length > 2) {
      const r = cvStack.pop()!;
      const l = cvStack.pop()!;
      cvStack.push(parentCv(l, r));
    }
    const r = cvStack.pop()!;
    const l = cvStack.pop()!;
    const block = new Uint8Array(64);
    block.set(wordsToBytes(l, 8), 0);
    block.set(wordsToBytes(r, 8), 32);
    const out = b3Compress(B3_IV, block, 0n, 64, PARENT | ROOT);
    return bytesToHex(wordsToBytes(out, 8));
  }

  const out = b3Compress(finalState!.cv, finalState!.block, finalState!.counter, finalState!.blockLen, finalState!.flags);
  return bytesToHex(wordsToBytes(out, 8));
}

// --- Pure CRC32 ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32Hex(input: Uint8Array): string {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i++) {
    crc = CRC_TABLE[(crc ^ input[i]) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export interface HashIdentification {
  algorithm: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  bits: number;
  notes: string;
}

export function identifyHash(rawHash: string): HashIdentification[] {
  const h = rawHash.trim();
  if (!h) return [];

  const results: HashIdentification[] = [];

  if (/^\$argon2(id|i|d)\$/i.test(h)) {
    results.push({ algorithm: 'Argon2 (MCF)', confidence: 'HIGH', bits: 256, notes: 'Modern memory-hard KDF (PHC winner)' });
  }
  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) {
    results.push({ algorithm: 'bcrypt', confidence: 'HIGH', bits: 184, notes: 'Blowfish-based adaptive password hash' });
  }
  if (/^\$scrypt\$/.test(h) || /^\$7\$/.test(h)) {
    results.push({ algorithm: 'scrypt', confidence: 'HIGH', bits: 256, notes: 'Memory-hard KDF' });
  }
  if (/^\$6\$/.test(h)) {
    results.push({ algorithm: 'SHA-512 Crypt ($6$)', confidence: 'HIGH', bits: 512, notes: 'Unix shadow password hash' });
  }

  const cleanHex = h.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]+$/.test(cleanHex)) {
    const len = cleanHex.length;
    if (len === 8) {
      results.push({ algorithm: 'CRC32 / Adler-32', confidence: 'MEDIUM', bits: 32, notes: 'Non-cryptographic 32-bit checksum' });
    } else if (len === 32) {
      results.push({ algorithm: 'MD5', confidence: 'HIGH', bits: 128, notes: 'Legacy 128-bit digest (collision broken)' });
      results.push({ algorithm: 'NTLM / MD4', confidence: 'MEDIUM', bits: 128, notes: 'Windows NT hash (MD4 of UTF-16LE password)' });
    } else if (len === 40) {
      results.push({ algorithm: 'SHA-1', confidence: 'HIGH', bits: 160, notes: '160-bit digest (deprecated for collision resistance)' });
      results.push({ algorithm: 'RIPEMD-160', confidence: 'LOW', bits: 160, notes: '160-bit Bitcoin/PGP legacy digest' });
    } else if (len === 56) {
      results.push({ algorithm: 'SHA-224 / SHA3-224', confidence: 'HIGH', bits: 224, notes: 'Truncated 224-bit digest' });
    } else if (len === 64) {
      results.push({ algorithm: 'SHA-256', confidence: 'HIGH', bits: 256, notes: 'Standard 256-bit NIST SHA-2 digest' });
      results.push({ algorithm: 'BLAKE3 / BLAKE2s-256', confidence: 'MEDIUM', bits: 256, notes: 'High-speed 256-bit modern cryptographic hash' });
      results.push({ algorithm: 'SHA3-256 (Keccak)', confidence: 'MEDIUM', bits: 256, notes: '256-bit sponge construction digest' });
    } else if (len === 96) {
      results.push({ algorithm: 'SHA-384 / SHA3-384', confidence: 'HIGH', bits: 384, notes: '384-bit SHA-2 / SHA-3 digest' });
    } else if (len === 128) {
      results.push({ algorithm: 'SHA-512', confidence: 'HIGH', bits: 512, notes: '512-bit NIST SHA-2 digest' });
      results.push({ algorithm: 'BLAKE2b-512 / Whirlpool', confidence: 'MEDIUM', bits: 512, notes: '512-bit digest' });
    }
  }

  // Base64-encoded hash formats (e.g. SRI sha256-...)
  if (/^sha256-[A-Za-z0-9+/=]{43,44}$/.test(h)) {
    results.push({ algorithm: 'SHA-256 (Base64 SRI)', confidence: 'HIGH', bits: 256, notes: 'Subresource Integrity base64 digest' });
  }

  if (results.length === 0) {
    results.push({ algorithm: 'Unknown / Custom Format', confidence: 'LOW', bits: h.length * 4, notes: 'Did not match standard hex or MCF signatures' });
  }
  return results;
}

export async function computeAllHashes(text: string): Promise<{
  crc32: string;
  md5: string;
  sha1: string;
  sha256: string;
  sha384: string;
  sha512: string;
  blake3: string;
}> {
  const bytes = new TextEncoder().encode(text);
  const [s1, s256, s384, s512] = await Promise.all([
    crypto.subtle.digest('SHA-1', bytes),
    crypto.subtle.digest('SHA-256', bytes),
    crypto.subtle.digest('SHA-384', bytes),
    crypto.subtle.digest('SHA-512', bytes),
  ]);
  return {
    crc32: crc32Hex(bytes),
    md5: md5Hex(bytes),
    sha1: bytesToHex(new Uint8Array(s1)),
    sha256: bytesToHex(new Uint8Array(s256)),
    sha384: bytesToHex(new Uint8Array(s384)),
    sha512: bytesToHex(new Uint8Array(s512)),
    blake3: blake3Hex(bytes),
  };
}

// --- Retro CyberChef Encoding Pipeline ---
export type PipelineOpType =
  | 'base64_encode'
  | 'base64_decode'
  | 'base32_encode'
  | 'base32_decode'
  | 'hex_encode'
  | 'hex_decode'
  | 'binary_encode'
  | 'binary_decode'
  | 'url_encode'
  | 'url_decode'
  | 'rot13'
  | 'xor_hex'
  | 'reverse';

export interface PipelineStep {
  id: string;
  op: PipelineOpType;
  param?: string;
}

export interface PipelineStepResult {
  stepId: string;
  op: PipelineOpType;
  output: string;
  error?: string;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  while (output.length % 8 !== 0) output += '=';
  return output;
}

export function base32Decode(str: string): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  const cleaned = str.toUpperCase().replace(/\s+/g, '').replace(/=+$/, '');
  if (!/^[A-Z2-7]*$/.test(cleaned)) {
    return { ok: false, error: 'Invalid Base32 character (expected A-Z and 2-7).' };
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(cleaned[i]);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return { ok: true, bytes: new Uint8Array(out) };
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64: string): { ok: true; text: string } | { ok: false; error: string } {
  try {
    const cleaned = b64.trim();
    const bin = atob(cleaned);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ok: true, text: new TextDecoder('utf-8', { fatal: false }).decode(bytes) };
  } catch {
    return { ok: false, error: 'Malformed Base64 string (invalid padding or character).' };
  }
}

export function runPipeline(input: string, steps: PipelineStep[]): { finalOutput: string; trace: PipelineStepResult[]; error?: string } {
  let current = input;
  const trace: PipelineStepResult[] = [];
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: false });

  for (const step of steps) {
    try {
      switch (step.op) {
        case 'base64_encode':
          current = utf8ToBase64(current);
          break;
        case 'base64_decode': {
          const r = base64ToUtf8(current);
          if (!r.ok) {
            trace.push({ stepId: step.id, op: step.op, output: current, error: r.error });
            return { finalOutput: current, trace, error: r.error };
          }
          current = r.text;
          break;
        }
        case 'base32_encode':
          current = base32Encode(encoder.encode(current));
          break;
        case 'base32_decode': {
          const r = base32Decode(current);
          if (!r.ok) {
            trace.push({ stepId: step.id, op: step.op, output: current, error: r.error });
            return { finalOutput: current, trace, error: r.error };
          }
          current = decoder.decode(r.bytes);
          break;
        }
        case 'hex_encode':
          current = bytesToHex(encoder.encode(current), false);
          break;
        case 'hex_decode': {
          const r = parseHexBytes(current);
          if (!r.ok) {
            trace.push({ stepId: step.id, op: step.op, output: current, error: r.error });
            return { finalOutput: current, trace, error: r.error };
          }
          current = decoder.decode(r.bytes);
          break;
        }
        case 'binary_encode': {
          const b = encoder.encode(current);
          current = Array.from(b)
            .map((byte) => byte.toString(2).padStart(8, '0'))
            .join(' ');
          break;
        }
        case 'binary_decode': {
          const tokens = current.trim().split(/\s+/).filter(Boolean);
          const bytes = new Uint8Array(tokens.length);
          for (let i = 0; i < tokens.length; i++) {
            if (!/^[01]{1,8}$/.test(tokens[i])) {
              const err = `Invalid binary byte "${tokens[i]}" (expected 8-bit 0/1 groups).`;
              trace.push({ stepId: step.id, op: step.op, output: current, error: err });
              return { finalOutput: current, trace, error: err };
            }
            bytes[i] = parseInt(tokens[i], 2);
          }
          current = decoder.decode(bytes);
          break;
        }
        case 'url_encode':
          current = encodeURIComponent(current);
          break;
        case 'url_decode':
          current = decodeURIComponent(current);
          break;
        case 'rot13':
          current = caesarTransform(current, 13);
          break;
        case 'xor_hex': {
          const keyRes = parseHexBytes(step.param || '00');
          if (!keyRes.ok || keyRes.bytes.length === 0) {
            const err = keyRes.ok ? 'XOR step requires a non-empty hex key.' : keyRes.error;
            trace.push({ stepId: step.id, op: step.op, output: current, error: err });
            return { finalOutput: current, trace, error: err };
          }
          current = decoder.decode(xorBytes(encoder.encode(current), keyRes.bytes));
          break;
        }
        case 'reverse':
          current = Array.from(current).reverse().join('');
          break;
      }
      trace.push({ stepId: step.id, op: step.op, output: current });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      trace.push({ stepId: step.id, op: step.op, output: current, error: msg });
      return { finalOutput: current, trace, error: msg };
    }
  }

  return { finalOutput: current, trace };
}
