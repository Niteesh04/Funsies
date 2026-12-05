// Modern Cryptography Sandbox: RFC 8439 ChaCha20-Poly1305 (pure TS) + WebCrypto AES-256-GCM, RSA-OAEP, Ed25519/ECDSA

import { bytesToHex, parseHexBytes } from './classicalCrypto';

export interface ChaChaStateSnapshot {
  initialMatrix: number[];
  after20Rounds: number[];
  keystreamFirst64Hex: string;
}

function rotl32(v: number, n: number): number {
  return ((v << n) | (v >>> (32 - n))) >>> 0;
}

function quarterRound(state: Uint32Array, a: number, b: number, c: number, d: number): void {
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl32(state[d] ^ state[a], 16);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl32(state[b] ^ state[c], 12);
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl32(state[d] ^ state[a], 8);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl32(state[b] ^ state[c], 7);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function chacha20Block(key: Uint8Array, counter: number, nonce: Uint8Array): { block: Uint8Array; initial: number[]; final: number[] } {
  const state = new Uint32Array(16);
  // "expand 32-byte k"
  state[0] = 0x61707865;
  state[1] = 0x3320646e;
  state[2] = 0x79622d32;
  state[3] = 0x6b206574;
  for (let i = 0; i < 8; i++) state[4 + i] = readU32LE(key, i * 4);
  state[12] = counter >>> 0;
  state[13] = readU32LE(nonce, 0);
  state[14] = readU32LE(nonce, 4);
  state[15] = readU32LE(nonce, 8);

  const initial = Array.from(state);
  const working = new Uint32Array(state);
  for (let r = 0; r < 10; r++) {
    // Column rounds
    quarterRound(working, 0, 4, 8, 12);
    quarterRound(working, 1, 5, 9, 13);
    quarterRound(working, 2, 6, 10, 14);
    quarterRound(working, 3, 7, 11, 15);
    // Diagonal rounds
    quarterRound(working, 0, 5, 10, 15);
    quarterRound(working, 1, 6, 11, 12);
    quarterRound(working, 2, 7, 8, 13);
    quarterRound(working, 3, 4, 9, 14);
  }
  const final = new Array<number>(16);
  const out = new Uint8Array(64);
  for (let i = 0; i < 16; i++) {
    const word = (working[i] + state[i]) >>> 0;
    final[i] = word;
    out[i * 4] = word & 0xff;
    out[i * 4 + 1] = (word >>> 8) & 0xff;
    out[i * 4 + 2] = (word >>> 16) & 0xff;
    out[i * 4 + 3] = (word >>> 24) & 0xff;
  }
  return { block: out, initial, final };
}

export function chacha20Xor(key: Uint8Array, counter: number, nonce: Uint8Array, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  let blkIdx = 0;
  for (let offset = 0; offset < data.length; offset += 64) {
    const { block } = chacha20Block(key, (counter + blkIdx) >>> 0, nonce);
    const take = Math.min(64, data.length - offset);
    for (let j = 0; j < take; j++) {
      out[offset + j] = data[offset + j] ^ block[j];
    }
    blkIdx++;
  }
  return out;
}

// Pure BigInt RFC 8439 Poly1305 authenticator
const POLY_P = (1n << 130n) - 5n;

function bytesToBigIntLE(bytes: Uint8Array): bigint {
  let res = 0n;
  for (let i = bytes.length - 1; i >= 0; i--) {
    res = (res << 8n) | BigInt(bytes[i]);
  }
  return res;
}

function bigIntToBytes16LE(val: bigint): Uint8Array {
  const out = new Uint8Array(16);
  let v = val;
  for (let i = 0; i < 16; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export function poly1305Mac(oneTimeKey32: Uint8Array, msg: Uint8Array): Uint8Array {
  const rBytes = new Uint8Array(oneTimeKey32.slice(0, 16));
  // Clamp r per RFC 8439
  rBytes[3] &= 15;
  rBytes[7] &= 15;
  rBytes[11] &= 15;
  rBytes[15] &= 15;
  rBytes[4] &= 252;
  rBytes[8] &= 252;
  rBytes[12] &= 252;

  const r = bytesToBigIntLE(rBytes);
  const s = bytesToBigIntLE(oneTimeKey32.slice(16, 32));
  let acc = 0n;

  for (let i = 0; i < msg.length; i += 16) {
    const chunk = msg.slice(i, Math.min(i + 16, msg.length));
    const n = bytesToBigIntLE(chunk) | (1n << BigInt(chunk.length * 8));
    acc = ((acc + n) * r) % POLY_P;
  }
  acc = (acc + s) & ((1n << 128n) - 1n);
  return bigIntToBytes16LE(acc);
}

function buildPoly1305AeadInput(aad: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  const pad16 = (len: number) => (len % 16 === 0 ? 0 : 16 - (len % 16));
  const aadPad = pad16(aad.length);
  const ctPad = pad16(ciphertext.length);
  const total = aad.length + aadPad + ciphertext.length + ctPad + 16;
  const buf = new Uint8Array(total);
  let pos = 0;
  buf.set(aad, pos);
  pos += aad.length + aadPad;
  buf.set(ciphertext, pos);
  pos += ciphertext.length + ctPad;

  const writeU64LE = (val: number, offset: number) => {
    let v = BigInt(val);
    for (let i = 0; i < 8; i++) {
      buf[offset + i] = Number(v & 0xffn);
      v >>= 8n;
    }
  };
  writeU64LE(aad.length, pos);
  writeU64LE(ciphertext.length, pos + 8);
  return buf;
}

export function chacha20Poly1305Encrypt(
  keyHex: string,
  nonceHex: string,
  plaintext: string,
  aadText = ''
): { ok: true; ciphertextHex: string; tagHex: string; state: ChaChaStateSnapshot } | { ok: false; error: string } {
  const keyParsed = parseHexBytes(keyHex);
  if (!keyParsed.ok) return { ok: false, error: `Invalid ChaCha20 Key: ${keyParsed.error}` };
  if (keyParsed.bytes.length !== 32) {
    return { ok: false, error: `ChaCha20-Poly1305 requires a 32-byte (64 hex char) key. Got ${keyParsed.bytes.length} bytes.` };
  }
  const nonceParsed = parseHexBytes(nonceHex);
  if (!nonceParsed.ok) return { ok: false, error: `Invalid Nonce: ${nonceParsed.error}` };
  if (nonceParsed.bytes.length !== 12) {
    return { ok: false, error: `ChaCha20-Poly1305 requires a 12-byte (24 hex char) nonce. Got ${nonceParsed.bytes.length} bytes.` };
  }

  const encoder = new TextEncoder();
  const ptBytes = encoder.encode(plaintext);
  const aadBytes = encoder.encode(aadText);

  const otkBlock = chacha20Block(keyParsed.bytes, 0, nonceParsed.bytes);
  const otk = otkBlock.block.slice(0, 32);
  const ct = chacha20Xor(keyParsed.bytes, 1, nonceParsed.bytes, ptBytes);
  const macInput = buildPoly1305AeadInput(aadBytes, ct);
  const tag = poly1305Mac(otk, macInput);
  const block1 = chacha20Block(keyParsed.bytes, 1, nonceParsed.bytes);

  return {
    ok: true,
    ciphertextHex: bytesToHex(ct),
    tagHex: bytesToHex(tag),
    state: {
      initialMatrix: block1.initial,
      after20Rounds: block1.final,
      keystreamFirst64Hex: bytesToHex(block1.block),
    },
  };
}

export function chacha20Poly1305Decrypt(
  keyHex: string,
  nonceHex: string,
  ciphertextHex: string,
  tagHex: string,
  aadText = ''
): { ok: true; plaintext: string } | { ok: false; error: string } {
  const keyParsed = parseHexBytes(keyHex);
  if (!keyParsed.ok) return { ok: false, error: `Invalid Key: ${keyParsed.error}` };
  if (keyParsed.bytes.length !== 32) return { ok: false, error: 'Key must be 32 bytes (64 hex chars).' };

  const nonceParsed = parseHexBytes(nonceHex);
  if (!nonceParsed.ok) return { ok: false, error: `Invalid Nonce: ${nonceParsed.error}` };
  if (nonceParsed.bytes.length !== 12) return { ok: false, error: 'Nonce must be 12 bytes (24 hex chars).' };

  const ctParsed = parseHexBytes(ciphertextHex);
  if (!ctParsed.ok) return { ok: false, error: `Invalid Ciphertext Hex: ${ctParsed.error}` };

  const tagParsed = parseHexBytes(tagHex);
  if (!tagParsed.ok) return { ok: false, error: `Invalid Tag Hex: ${tagParsed.error}` };
  if (tagParsed.bytes.length !== 16) return { ok: false, error: 'Poly1305 tag must be 16 bytes (32 hex chars).' };

  const aadBytes = new TextEncoder().encode(aadText);
  const otk = chacha20Block(keyParsed.bytes, 0, nonceParsed.bytes).block.slice(0, 32);
  const expectedTag = poly1305Mac(otk, buildPoly1305AeadInput(aadBytes, ctParsed.bytes));

  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= expectedTag[i] ^ tagParsed.bytes[i];
  if (diff !== 0) {
    return {
      ok: false,
      error: `Poly1305 Authentication Tag Mismatch! Expected ${bytesToHex(expectedTag)} — ciphertext, nonce, key, or AAD was tampered.`,
    };
  }

  const pt = chacha20Xor(keyParsed.bytes, 1, nonceParsed.bytes, ctParsed.bytes);
  return { ok: true, plaintext: new TextDecoder().decode(pt) };
}

export function generateRandomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

// WebCrypto AES-256-GCM
export async function aes256GcmEncrypt(
  keyHex: string,
  ivHex: string,
  plaintext: string,
  aadText = ''
): Promise<{ ok: true; ciphertextHex: string; tagHex: string; combinedHex: string } | { ok: false; error: string }> {
  const keyParsed = parseHexBytes(keyHex);
  if (!keyParsed.ok) return { ok: false, error: `Invalid AES Key: ${keyParsed.error}` };
  if (keyParsed.bytes.length !== 32) {
    return { ok: false, error: `AES-256-GCM requires a 32-byte (64 hex char) key. Got ${keyParsed.bytes.length} bytes.` };
  }
  const ivParsed = parseHexBytes(ivHex);
  if (!ivParsed.ok) return { ok: false, error: `Invalid IV: ${ivParsed.error}` };
  if (ivParsed.bytes.length !== 12) {
    return { ok: false, error: `AES-GCM standard IV/Nonce is 12 bytes (24 hex chars). Got ${ivParsed.bytes.length} bytes.` };
  }

  try {
    const keyBuf = new Uint8Array(keyParsed.bytes);
    const ivBuf = new Uint8Array(ivParsed.bytes);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBuf, { name: 'AES-GCM' }, false, ['encrypt']);
    const ptBytes = new TextEncoder().encode(plaintext);
    const aadBytes = new TextEncoder().encode(aadText);
    const encrypted = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: ivBuf,
        additionalData: aadBytes.length > 0 ? aadBytes : undefined,
        tagLength: 128,
      },
      cryptoKey,
      ptBytes
    );
    const allBytes = new Uint8Array(encrypted);
    const ct = allBytes.slice(0, allBytes.length - 16);
    const tag = allBytes.slice(allBytes.length - 16);
    return {
      ok: true,
      ciphertextHex: bytesToHex(ct),
      tagHex: bytesToHex(tag),
      combinedHex: bytesToHex(allBytes),
    };
  } catch (err) {
    return { ok: false, error: `AES-256-GCM Encryption Failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export async function aes256GcmDecrypt(
  keyHex: string,
  ivHex: string,
  ciphertextHex: string,
  tagHex: string,
  aadText = ''
): Promise<{ ok: true; plaintext: string } | { ok: false; error: string }> {
  const keyParsed = parseHexBytes(keyHex);
  if (!keyParsed.ok) return { ok: false, error: `Invalid AES Key: ${keyParsed.error}` };
  if (keyParsed.bytes.length !== 32) return { ok: false, error: 'AES-256-GCM requires a 32-byte key.' };

  const ivParsed = parseHexBytes(ivHex);
  if (!ivParsed.ok) return { ok: false, error: `Invalid IV: ${ivParsed.error}` };
  if (ivParsed.bytes.length !== 12) return { ok: false, error: 'IV must be 12 bytes.' };

  const ctParsed = parseHexBytes(ciphertextHex);
  if (!ctParsed.ok) return { ok: false, error: `Invalid Ciphertext Hex: ${ctParsed.error}` };

  const tagParsed = parseHexBytes(tagHex);
  if (!tagParsed.ok) return { ok: false, error: `Invalid Tag Hex: ${tagParsed.error}` };
  if (tagParsed.bytes.length !== 16) return { ok: false, error: 'GCM tag must be 16 bytes (32 hex chars).' };

  try {
    const keyBuf = new Uint8Array(keyParsed.bytes);
    const ivBuf = new Uint8Array(ivParsed.bytes);
    const combined = new Uint8Array(ctParsed.bytes.length + tagParsed.bytes.length);
    combined.set(ctParsed.bytes, 0);
    combined.set(tagParsed.bytes, ctParsed.bytes.length);

    const cryptoKey = await crypto.subtle.importKey('raw', keyBuf, { name: 'AES-GCM' }, false, ['decrypt']);
    const aadBytes = new TextEncoder().encode(aadText);
    const decrypted = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBuf,
        additionalData: aadBytes.length > 0 ? aadBytes : undefined,
        tagLength: 128,
      },
      cryptoKey,
      combined
    );
    return { ok: true, plaintext: new TextDecoder().decode(decrypted) };
  } catch {
    return {
      ok: false,
      error: 'AES-256-GCM Decryption Failed: Authentication tag check failed (wrong key, IV, AAD, or tampered ciphertext).',
    };
  }
}

// RSA-OAEP 2048-bit & Ed25519 / ECDSA Signing helpers
export interface RsaKeyBundle {
  publicKeyPem: string;
  privateKeyPem: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}

function arrayBufferToPem(buf: ArrayBuffer, label: string): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  const lines = b64.match(/.{1,64}/g)?.join('\n') || b64;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
}

export async function generateRsaOaepKeys(): Promise<RsaKeyBundle> {
  const kp = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );
  const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
  return {
    publicKeyPem: arrayBufferToPem(spki, 'PUBLIC KEY'),
    privateKeyPem: arrayBufferToPem(pkcs8, 'PRIVATE KEY'),
    publicKey: kp.publicKey,
    privateKey: kp.privateKey,
  };
}

export async function rsaEncrypt(publicKey: CryptoKey, plaintext: string): Promise<{ ok: true; ciphertextHex: string } | { ok: false; error: string }> {
  try {
    const encoded = new TextEncoder().encode(plaintext);
    if (encoded.length > 190) {
      return { ok: false, error: `RSA-2048 OAEP-SHA256 max payload is 190 bytes (got ${encoded.length} bytes). Use hybrid encryption (AES+RSA) for larger payloads.` };
    }
    const ct = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, encoded);
    return { ok: true, ciphertextHex: bytesToHex(new Uint8Array(ct)) };
  } catch (err) {
    return { ok: false, error: `RSA Encryption Failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export async function rsaDecrypt(privateKey: CryptoKey, ciphertextHex: string): Promise<{ ok: true; plaintext: string } | { ok: false; error: string }> {
  const ctParsed = parseHexBytes(ciphertextHex);
  if (!ctParsed.ok) return { ok: false, error: `Invalid Ciphertext Hex: ${ctParsed.error}` };
  try {
    const pt = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, new Uint8Array(ctParsed.bytes));
    return { ok: true, plaintext: new TextDecoder().decode(pt) };
  } catch {
    return { ok: false, error: 'RSA Decryption Failed: Ciphertext does not match this RSA private key or OAEP padding is invalid.' };
  }
}

export interface SigningKeyBundle {
  algorithm: 'Ed25519' | 'ECDSA-P256';
  publicKeyHex: string;
  privateKeyPem: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}

export async function generateSigningKeys(): Promise<SigningKeyBundle> {
  try {
    const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const rawPub = await crypto.subtle.exportKey('raw', kp.publicKey);
    const pkcs8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
    return {
      algorithm: 'Ed25519',
      publicKeyHex: bytesToHex(new Uint8Array(rawPub)),
      privateKeyPem: arrayBufferToPem(pkcs8, 'PRIVATE KEY'),
      publicKey: kp.publicKey,
      privateKey: kp.privateKey,
    };
  } catch {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const rawPub = await crypto.subtle.exportKey('raw', kp.publicKey);
    const pkcs8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
    return {
      algorithm: 'ECDSA-P256',
      publicKeyHex: bytesToHex(new Uint8Array(rawPub)),
      privateKeyPem: arrayBufferToPem(pkcs8, 'PRIVATE KEY'),
      publicKey: kp.publicKey,
      privateKey: kp.privateKey,
    };
  }
}

export async function signMessage(bundle: SigningKeyBundle, message: string): Promise<string> {
  const bytes = new TextEncoder().encode(message);
  const algo = bundle.algorithm === 'Ed25519' ? { name: 'Ed25519' } : { name: 'ECDSA', hash: 'SHA-256' };
  const sig = await crypto.subtle.sign(algo, bundle.privateKey, bytes);
  return bytesToHex(new Uint8Array(sig));
}

export async function verifySignature(bundle: SigningKeyBundle, message: string, sigHex: string): Promise<{ ok: true; valid: boolean } | { ok: false; error: string }> {
  const sigParsed = parseHexBytes(sigHex);
  if (!sigParsed.ok) return { ok: false, error: `Invalid Signature Hex: ${sigParsed.error}` };
  try {
    const bytes = new TextEncoder().encode(message);
    const algo = bundle.algorithm === 'Ed25519' ? { name: 'Ed25519' } : { name: 'ECDSA', hash: 'SHA-256' };
    const valid = await crypto.subtle.verify(algo, bundle.publicKey, new Uint8Array(sigParsed.bytes), bytes);
    return { ok: true, valid };
  } catch (err) {
    return { ok: false, error: `Verification error: ${err instanceof Error ? err.message : String(err)}` };
  }
}
