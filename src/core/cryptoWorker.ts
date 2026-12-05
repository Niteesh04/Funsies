// Background Web Worker for offloading brute-force solvers, hashing, and TTF parsing
import {
  crackCaesar,
  crackSingleByteXor,
  crackVigenere,
  parseHexBytes,
} from './classicalCrypto';
import { blake3Hex, crc32Hex, md5Hex } from './hashAndPipeline';
import { parseFontBinary } from './ttfParser';

export type WorkerTask =
  | { id: number; type: 'crack_xor'; hex: string }
  | { id: number; type: 'crack_vigenere'; ciphertext: string }
  | { id: number; type: 'crack_caesar'; ciphertext: string }
  | { id: number; type: 'fast_hashes'; text: string }
  | { id: number; type: 'parse_ttf'; buffer: ArrayBuffer };

self.onmessage = (ev: MessageEvent<WorkerTask>) => {
  const msg = ev.data;
  const t0 = performance.now();
  try {
    switch (msg.type) {
      case 'crack_xor': {
        const parsed = parseHexBytes(msg.hex);
        if (!parsed.ok) {
          self.postMessage({ id: msg.id, ok: false, error: parsed.error, elapsedUs: Math.round((performance.now() - t0) * 1000) });
          return;
        }
        const candidates = crackSingleByteXor(parsed.bytes, 12);
        self.postMessage({ id: msg.id, ok: true, result: candidates, elapsedUs: Math.round((performance.now() - t0) * 1000) });
        break;
      }
      case 'crack_vigenere': {
        const result = crackVigenere(msg.ciphertext);
        self.postMessage({ id: msg.id, ok: true, result, elapsedUs: Math.round((performance.now() - t0) * 1000) });
        break;
      }
      case 'crack_caesar': {
        const result = crackCaesar(msg.ciphertext);
        self.postMessage({ id: msg.id, ok: true, result, elapsedUs: Math.round((performance.now() - t0) * 1000) });
        break;
      }
      case 'fast_hashes': {
        const bytes = new TextEncoder().encode(msg.text);
        const result = {
          crc32: crc32Hex(bytes),
          md5: md5Hex(bytes),
          blake3: blake3Hex(bytes),
        };
        self.postMessage({ id: msg.id, ok: true, result, elapsedUs: Math.round((performance.now() - t0) * 1000) });
        break;
      }
      case 'parse_ttf': {
        const parsed = parseFontBinary(msg.buffer);
        if (!parsed.ok) {
          self.postMessage({ id: msg.id, ok: false, error: parsed.error, elapsedUs: Math.round((performance.now() - t0) * 1000) });
          return;
        }
        // Convert Map to entries array for structured clone safety
        const fontData = {
          ...parsed.font,
          glyphEntries: Array.from(parsed.font.glyphs.entries()),
        };
        self.postMessage({ id: msg.id, ok: true, result: fontData, elapsedUs: Math.round((performance.now() - t0) * 1000) });
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      elapsedUs: Math.round((performance.now() - t0) * 1000),
    });
  }
};
