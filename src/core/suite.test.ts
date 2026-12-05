import test from 'node:test';
import assert from 'node:assert/strict';

import {
  analyzeFrequencies,
  caesarTransform,
  crackCaesar,
  crackSingleByteXor,
  crackVigenere,
  parseHexBytes,
  vigenereTransform,
  xorBytes,
} from './classicalCrypto';
import {
  chacha20Poly1305Decrypt,
  chacha20Poly1305Encrypt,
} from './modernCrypto';
import {
  blake3Hex,
  crc32Hex,
  identifyHash,
  md5Hex,
  runPipeline,
} from './hashAndPipeline';
import {
  decodeSteganography,
  detectHomoglyphs,
  encodeZeroWidthStego,
  inspectUnicodeString,
} from './unicodeForensics';
import { buildDemoRetroTtf, parseFontBinary, rasterizeGlyphToGrid } from './ttfParser';
import { DEMO_VECTORS } from './demoVectors';

test('Classical: Caesar encrypt and Chi-squared auto-crack', () => {
  const plain = 'Cryptography is the practice and study of techniques for secure communication.';
  const cipher = caesarTransform(plain, 7);
  const candidates = crackCaesar(cipher);
  assert.equal(candidates[0].shift, 7);
  assert.equal(candidates[0].plaintext, plain);
});

test('Classical: Vigenere encrypt and IoC auto-crack', () => {
  const plain =
    'In cryptography, a classical cipher is a type of cipher that was used historically but now has fallen, for the most part, into disuse. Most classical ciphers can be solved effortlessly with statistical frequency analysis and index of coincidence.';
  const cipher = vigenereTransform(plain, 'CYBER', false);
  const cracked = crackVigenere(cipher);
  assert.equal(cracked.estimatedKeyLength, 5);
  assert.equal(cracked.recoveredKey, 'CYBER');
  assert.equal(cracked.plaintext, plain);
});

test('Classical: Single-byte XOR demo vector cracks to FLAG', () => {
  const demo = DEMO_VECTORS.find((d) => d.id === 'demo-xor-flag')!;
  const parsed = parseHexBytes(demo.payload);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const top = crackSingleByteXor(parsed.bytes, 3);
  assert.equal(top[0].keyHex, '0x5A');
  assert.ok(top[0].plaintext.includes('FLAG{EGA_1988_CRYPTO_MASTER}'));
});

test('Classical: Shannon entropy and frequency metrics are accurate', () => {
  const stats = analyzeFrequencies('AAAA');
  assert.equal(stats.shannonEntropy, 0);
  assert.equal(stats.ioc, 1);
  assert.equal(stats.byteLength, 4);

  const xorRes = xorBytes(new Uint8Array([0x41, 0x42]), new Uint8Array([0x01]));
  assert.deepEqual(Array.from(xorRes), [0x40, 0x43]);
});

test('Modern: RFC 8439 ChaCha20-Poly1305 roundtrip & tamper detection', () => {
  const key = '808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f';
  const nonce = '070000004041424344454647';
  const msg = 'Ladies and Gentlemen of the class of 99';
  const aad = '50515253';

  const enc = chacha20Poly1305Encrypt(key, nonce, msg, aad);
  assert.equal(enc.ok, true);
  if (!enc.ok) return;

  const dec = chacha20Poly1305Decrypt(key, nonce, enc.ciphertextHex, enc.tagHex, aad);
  assert.equal(dec.ok, true);
  if (dec.ok) assert.equal(dec.plaintext, msg);

  // Tamper tag
  const badTag = 'ff' + enc.tagHex.slice(2);
  const tampered = chacha20Poly1305Decrypt(key, nonce, enc.ciphertextHex, badTag, aad);
  assert.equal(tampered.ok, false);
});

test('Hash: RFC 1321 MD5, BLAKE3 empty test vector, CRC32, and Hash Identifier', () => {
  assert.equal(md5Hex(new Uint8Array(0)), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5Hex(new TextEncoder().encode('abc')), '900150983cd24fb0d6963f7d28e17f72');
  // Official BLAKE3 empty string vector
  assert.equal(
    blake3Hex(new Uint8Array(0)),
    'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262'
  );
  assert.equal(crc32Hex(new TextEncoder().encode('123456789')), 'cbf43926');

  const idMd5 = identifyHash('900150983cd24fb0d6963f7d28e17f72');
  assert.ok(idMd5.some((r) => r.algorithm === 'MD5'));
  const idArgon = identifyHash('$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$hash');
  assert.ok(idArgon.some((r) => r.algorithm.includes('Argon2')));
});

test('Pipeline: Multi-step encode and decode roundtrip', () => {
  const input = 'WinCrypt/88 Local Forensic Lab';
  const enc = runPipeline(input, [
    { id: '1', op: 'base64_encode' },
    { id: '2', op: 'hex_encode' },
  ]);
  assert.equal(enc.error, undefined);

  const dec = runPipeline(enc.finalOutput, [
    { id: '3', op: 'hex_decode' },
    { id: '4', op: 'base64_decode' },
  ]);
  assert.equal(dec.error, undefined);
  assert.equal(dec.finalOutput, input);
});

test('Typography: Unicode BiDi, Homoglyph detection, and Zero-Width Steganography', () => {
  const bidi = inspectUnicodeString('admin\u202Euser');
  assert.equal(bidi.bidiCount, 1);
  assert.ok(bidi.chars.some((c) => c.codePointHex === 'U+202E'));

  const homo = detectHomoglyphs('https://\u0440\u0430\u0443\u0440\u0430\u04cf.com');
  assert.equal(homo.hasSpoofing, true);
  assert.equal(homo.skeletonText, 'https://paypal.com');
  assert.ok(homo.punycodePreview.startsWith('https://xn--'));
  assert.ok(homo.punycodePreview.endsWith('.com'));

  const carrier = encodeZeroWidthStego('Hello world', 'SECRET');
  const stego = decodeSteganography(carrier);
  assert.equal(stego.decodedZeroWidth, 'SECRET');
  assert.ok(stego.zeroWidthCount > 0);
});

test('Typography: Synthetic Retro TTF builds, parses tables, and rasterizes glyph A', () => {
  const buf = buildDemoRetroTtf();
  const parsed = parseFontBinary(buf);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.font.flavor, 'TrueType (TTF)');
  assert.ok(parsed.font.tables.some((t) => t.tag === 'head'));
  assert.ok(parsed.font.tables.some((t) => t.tag === 'cmap'));
  assert.ok(parsed.font.tables.some((t) => t.tag === 'glyf'));
  assert.ok(parsed.font.tables.some((t) => t.tag === 'kern'));
  assert.equal(parsed.font.head?.magicNumberHex, '0x5F0F3CF5');

  const entryA = parsed.font.cmapEntries.find((e) => e.char === 'A');
  assert.ok(entryA);
  const glyphA = parsed.font.glyphs.get(entryA!.glyphId);
  assert.ok(glyphA);
  const grid = rasterizeGlyphToGrid(glyphA!, parsed.font.head!.unitsPerEm, 20);
  const filledPixels = grid.flat().reduce((a, b) => a + b, 0);
  assert.ok(filledPixels > 20, 'Rasterized glyph A should contain filled pixels');
});
