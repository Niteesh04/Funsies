// Promise wrapper for cryptoWorker.ts with synchronous fallback
import {
  type CaesarCandidate,
  crackCaesar,
  crackSingleByteXor,
  crackVigenere,
  parseHexBytes,
  type VigenereCrackResult,
  type XorCandidate,
} from './classicalCrypto';
import { blake3Hex, crc32Hex, md5Hex } from './hashAndPipeline';
import { type ParsedFont, type ParsedGlyph, parseFontBinary } from './ttfParser';

let workerInstance: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./cryptoWorker.ts', import.meta.url), { type: 'module' });
      workerInstance.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string; elapsedUs: number }>) => {
        const entry = pending.get(ev.data.id);
        if (!entry) return;
        pending.delete(ev.data.id);
        if (ev.data.ok) {
          entry.resolve({ result: ev.data.result, elapsedUs: ev.data.elapsedUs });
        } else {
          entry.reject(new Error(ev.data.error || 'Worker task failed'));
        }
      };
      workerInstance.onerror = () => {
        workerInstance = null;
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

function runInWorker<T>(payload: Record<string, unknown>, transfer?: Transferable[]): Promise<{ result: T; elapsedUs: number }> {
  const w = getWorker();
  if (!w) return Promise.reject(new Error('NO_WORKER'));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
    });
    w.postMessage({ id, ...payload }, transfer || []);
  });
}

export async function workerCrackXor(hex: string): Promise<{ result: XorCandidate[]; elapsedUs: number }> {
  try {
    return await runInWorker<XorCandidate[]>({ type: 'crack_xor', hex });
  } catch (err) {
    if (err instanceof Error && err.message !== 'NO_WORKER') throw err;
    const t0 = performance.now();
    const parsed = parseHexBytes(hex);
    if (!parsed.ok) throw new Error(parsed.error);
    return { result: crackSingleByteXor(parsed.bytes, 12), elapsedUs: Math.round((performance.now() - t0) * 1000) };
  }
}

export async function workerCrackVigenere(ciphertext: string): Promise<{ result: VigenereCrackResult; elapsedUs: number }> {
  try {
    return await runInWorker<VigenereCrackResult>({ type: 'crack_vigenere', ciphertext });
  } catch (err) {
    if (err instanceof Error && err.message !== 'NO_WORKER') throw err;
    const t0 = performance.now();
    return { result: crackVigenere(ciphertext), elapsedUs: Math.round((performance.now() - t0) * 1000) };
  }
}

export async function workerCrackCaesar(ciphertext: string): Promise<{ result: CaesarCandidate[]; elapsedUs: number }> {
  try {
    return await runInWorker<CaesarCandidate[]>({ type: 'crack_caesar', ciphertext });
  } catch (err) {
    if (err instanceof Error && err.message !== 'NO_WORKER') throw err;
    const t0 = performance.now();
    return { result: crackCaesar(ciphertext), elapsedUs: Math.round((performance.now() - t0) * 1000) };
  }
}

export async function workerFastHashes(text: string): Promise<{ result: { crc32: string; md5: string; blake3: string }; elapsedUs: number }> {
  try {
    return await runInWorker<{ crc32: string; md5: string; blake3: string }>({ type: 'fast_hashes', text });
  } catch (err) {
    if (err instanceof Error && err.message !== 'NO_WORKER') throw err;
    const t0 = performance.now();
    const bytes = new TextEncoder().encode(text);
    return {
      result: { crc32: crc32Hex(bytes), md5: md5Hex(bytes), blake3: blake3Hex(bytes) },
      elapsedUs: Math.round((performance.now() - t0) * 1000),
    };
  }
}

export async function workerParseTtf(buffer: ArrayBuffer): Promise<{ result: ParsedFont; elapsedUs: number }> {
  const copy = buffer.slice(0);
  try {
    const res = await runInWorker<Omit<ParsedFont, 'glyphs'> & { glyphEntries: Array<[number, ParsedGlyph]> }>(
      { type: 'parse_ttf', buffer: copy },
      [copy]
    );
    const { glyphEntries, ...rest } = res.result;
    return {
      result: { ...rest, glyphs: new Map(glyphEntries) },
      elapsedUs: res.elapsedUs,
    };
  } catch (err) {
    if (err instanceof Error && err.message !== 'NO_WORKER') throw err;
    const t0 = performance.now();
    const parsed = parseFontBinary(buffer);
    if (!parsed.ok) throw new Error(parsed.error);
    return { result: parsed.font, elapsedUs: Math.round((performance.now() - t0) * 1000) };
  }
}
