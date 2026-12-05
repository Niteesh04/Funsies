import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeFrequencies,
  bytesToHex,
  type CaesarCandidate,
  caesarTransform,
  parseHexBytes,
  substitutionTransform,
  type VigenereCrackResult,
  vigenereTransform,
  type XorCandidate,
  xorBytes,
} from '../core/classicalCrypto';
import {
  workerCrackCaesar,
  workerCrackVigenere,
  workerCrackXor,
} from '../core/workerClient';

interface ClassicalLabProps {
  input: string;
  onChangeInput: (val: string) => void;
  onTelemetry: (opName: string, elapsedUs: number, encoding?: string) => void;
  onError: (title: string, msg: string) => void;
}

type CipherTab = 'caesar' | 'vigenere' | 'xor' | 'substitution';

export const ClassicalLab: React.FC<ClassicalLabProps> = ({
  input,
  onChangeInput,
  onTelemetry,
  onError,
}) => {
  const [cipherTab, setCipherTab] = useState<CipherTab>('caesar');
  const [caesarShift, setCaesarShift] = useState<number>(7);
  const [vigenereKey, setVigenereKey] = useState<string>('CYBER');
  const [xorKeyHex, setXorKeyHex] = useState<string>('5a');
  const [subKey, setSubKey] = useState<string>('QWERTYUIOPASDFGHJKLZXCVBNM');
  const [output, setOutput] = useState<string>('');
  const [caesarResults, setCaesarResults] = useState<CaesarCandidate[] | null>(null);
  const [vigResult, setVigResult] = useState<VigenereCrackResult | null>(null);
  const [xorResults, setXorResults] = useState<XorCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const analysis = useMemo(() => {
    const t0 = performance.now();
    const res = analyzeFrequencies(input);
    const elapsed = Math.round((performance.now() - t0) * 1000);
    return { res, elapsed };
  }, [input]);

  // Draw EGA letter frequency histogram on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Subtle EGA grid lines
    ctx.strokeStyle = '#AAAAAA';
    ctx.lineWidth = 1;
    for (let y = 20; y < h - 20; y += 24) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
    }

    const letters = analysis.res.letters;
    const maxPct = Math.max(15, ...letters.map((l) => Math.max(l.observedPct, l.expectedPct)));
    const chartW = w - 36;
    const chartH = h - 34;
    const slotW = chartW / 26;

    letters.forEach((row, i) => {
      const x = 30 + i * slotW;
      const obsH = (row.observedPct / maxPct) * chartH;
      const expH = (row.expectedPct / maxPct) * chartH;

      // Expected English (Navy #0000AA)
      ctx.fillStyle = '#0000AA';
      ctx.fillRect(Math.floor(x + 2), Math.floor(h - 20 - expH), Math.max(3, Math.floor(slotW * 0.36)), Math.ceil(expH));

      // Observed (Cyan #00AAAA with black border)
      ctx.fillStyle = '#00AAAA';
      const obsX = Math.floor(x + 2 + slotW * 0.38);
      const obsW = Math.max(4, Math.floor(slotW * 0.42));
      ctx.fillRect(obsX, Math.floor(h - 20 - obsH), obsW, Math.ceil(obsH));
      if (obsH > 1) {
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(obsX, Math.floor(h - 20 - obsH), obsW, Math.ceil(obsH));
      }

      // Letter label
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(row.letter, Math.floor(x + slotW * 0.25), h - 6);
    });

    // Y-axis baseline
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 8);
    ctx.lineTo(28, h - 20);
    ctx.lineTo(w - 8, h - 20);
    ctx.stroke();
  }, [analysis]);

  const handleCaesar = (decrypt: boolean) => {
    const t0 = performance.now();
    const res = caesarTransform(input, decrypt ? -caesarShift : caesarShift);
    const us = Math.round((performance.now() - t0) * 1000);
    setOutput(res);
    onTelemetry(decrypt ? 'CAESAR DECRYPT' : 'CAESAR ENCRYPT', us, 'ASCII/UTF-8');
  };

  const handleCrackCaesar = async () => {
    setBusy(true);
    try {
      const { result, elapsedUs } = await workerCrackCaesar(input);
      setCaesarResults(result);
      setOutput(result[0]?.plaintext || '');
      onTelemetry('BRUTE-FORCE CAESAR (26)', elapsedUs, 'ASCII');
    } catch (e) {
      onError('Caesar Solver Error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleVigenere = (decrypt: boolean) => {
    if (!vigenereKey.replace(/[^A-Za-z]/g, '')) {
      onError('Invalid Vigenere Key', 'Vigenere key must contain at least one alphabetic letter A-Z.');
      return;
    }
    const t0 = performance.now();
    const res = vigenereTransform(input, vigenereKey, decrypt);
    const us = Math.round((performance.now() - t0) * 1000);
    setOutput(res);
    onTelemetry(decrypt ? 'VIGENERE DECRYPT' : 'VIGENERE ENCRYPT', us, 'ASCII/UTF-8');
  };

  const handleCrackVigenere = async () => {
    if (analysis.res.totalLetters < 12) {
      onError('Insufficient Ciphertext', 'Vigenere IoC auto-crack requires at least 12 alphabetic letters.');
      return;
    }
    setBusy(true);
    try {
      const { result, elapsedUs } = await workerCrackVigenere(input);
      setVigResult(result);
      setOutput(result.plaintext);
      onTelemetry('VIGENERE IOC CRACK', elapsedUs, 'ASCII');
    } catch (e) {
      onError('Vigenere Solver Error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleXorApply = (inputIsHex: boolean) => {
    const keyParsed = parseHexBytes(xorKeyHex);
    if (!keyParsed.ok || keyParsed.bytes.length === 0) {
      onError('Invalid XOR Hex Key', keyParsed.ok ? 'XOR key cannot be empty.' : keyParsed.error);
      return;
    }
    const t0 = performance.now();
    if (inputIsHex) {
      const dataParsed = parseHexBytes(input);
      if (!dataParsed.ok) {
        onError('Malformed Ciphertext Hex', dataParsed.error);
        return;
      }
      const xored = xorBytes(dataParsed.bytes, keyParsed.bytes);
      setOutput(new TextDecoder('utf-8', { fatal: false }).decode(xored));
      onTelemetry('XOR HEX -> UTF8', Math.round((performance.now() - t0) * 1000), 'HEX -> UTF-8');
    } else {
      const raw = new TextEncoder().encode(input);
      const xored = xorBytes(raw, keyParsed.bytes);
      setOutput(bytesToHex(xored));
      onTelemetry('XOR UTF8 -> HEX', Math.round((performance.now() - t0) * 1000), 'UTF-8 -> HEX');
    }
  };

  const handleCrackXor = async () => {
    setBusy(true);
    try {
      const { result, elapsedUs } = await workerCrackXor(input);
      setXorResults(result);
      setOutput(result[0]?.plaintext || '');
      onTelemetry('XOR 256-KEY BRUTEFORCE', elapsedUs, 'HEX -> UTF-8');
    } catch (e) {
      onError('XOR Brute-Force Error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSubstitution = (decrypt: boolean) => {
    const t0 = performance.now();
    const res = substitutionTransform(input, subKey, decrypt);
    if (!res.ok) {
      onError('Invalid Substitution Key', res.error);
      return;
    }
    setOutput(res.output);
    onTelemetry(decrypt ? 'SUBSTITUTION DECRYPT' : 'SUBSTITUTION ENCRYPT', Math.round((performance.now() - t0) * 1000), 'ASCII');
  };

  return (
    <div className="space-y-3 p-3 text-xs">
      {/* Input Buffer */}
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="classical-input" className="font-bold">
            CIPHERTEXT / PLAINTEXT INPUT BUFFER
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onChangeInput('');
                setOutput('');
                setCaesarResults(null);
                setVigResult(null);
                setXorResults(null);
              }}
              className="win-btn"
            >
              Clear
            </button>
          </div>
        </div>
        <textarea
          id="classical-input"
          rows={4}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Enter plaintext, ciphertext, or hex-encoded XOR payload (or use Load Demo Data)..."
          className="win-input w-full font-mono"
        />
      </div>

      {/* Cryptanalysis Metrics Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">SHANNON ENTROPY</div>
          <div className="mt-0.5 text-base font-bold">{analysis.res.shannonEntropy.toFixed(4)} bits/B</div>
        </div>
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">INDEX OF COINCIDENCE</div>
          <div className="mt-0.5 text-base font-bold">{analysis.res.ioc.toFixed(4)}</div>
          <div className="text-[10px]">English ~0.0667 | Rand ~0.0385</div>
        </div>
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">CHI-SQUARED (VS EN)</div>
          <div className="mt-0.5 text-base font-bold">{analysis.res.chiSquared.toFixed(2)}</div>
        </div>
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">BUFFER LENGTH</div>
          <div className="mt-0.5 text-base font-bold">
            {analysis.res.byteLength} B / {analysis.res.totalLetters} A-Z
          </div>
        </div>
      </div>

      {/* Frequency Histogram + N-grams */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="border-2 border-black bg-[#FFFFFF] p-2 lg:col-span-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="font-bold">LETTER FREQUENCY HISTOGRAM (A-Z)</span>
            <span className="text-[11px]">
              <span className="bg-[#00AAAA] px-1 text-black">Observed</span> vs{' '}
              <span className="bg-[#0000AA] px-1 text-white">English</span>
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={560}
            height={145}
            data-testid="frequency-histogram"
            className="h-[145px] w-full border border-black"
          />
        </div>
        <div className="border-2 border-black bg-[#FFFFFF] p-2">
          <div className="mb-1 font-bold">TOP BIGRAMS / TRIGRAMS</div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <div className="border-b border-black font-bold">Bigrams</div>
              {analysis.res.bigrams.length === 0 ? (
                <div className="mt-1 text-[#555555]">No letters</div>
              ) : (
                analysis.res.bigrams.slice(0, 6).map((b) => (
                  <div key={b.gram} className="flex justify-between py-0.5">
                    <span>{b.gram}</span>
                    <span>{b.count}</span>
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="border-b border-black font-bold">Trigrams</div>
              {analysis.res.trigrams.length === 0 ? (
                <div className="mt-1 text-[#555555]">No letters</div>
              ) : (
                analysis.res.trigrams.slice(0, 6).map((t) => (
                  <div key={t.gram} className="flex justify-between py-0.5">
                    <span>{t.gram}</span>
                    <span>{t.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Solver Sub-tabs */}
      <div className="border-2 border-black bg-[#AAAAAA]/40 p-2">
        <div className="mb-2 flex flex-wrap gap-1 border-b-2 border-black pb-2">
          {(
            [
              ['caesar', 'Caesar Cipher'],
              ['vigenere', 'Vigenere (IoC Crack)'],
              ['xor', 'XOR (Hex Brute-Force)'],
              ['substitution', 'Substitution'],
            ] as Array<[CipherTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCipherTab(id)}
              className={`win-btn ${cipherTab === id ? 'win-btn-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        {cipherTab === 'caesar' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="caesar-shift" className="font-bold">
                Shift (0-25):
              </label>
              <input
                id="caesar-shift"
                type="number"
                min={0}
                max={25}
                value={caesarShift}
                onChange={(e) => setCaesarShift(Number(e.target.value) || 0)}
                className="win-input w-20"
              />
              <button type="button" onClick={() => handleCaesar(false)} className="win-btn">
                Encrypt (+Shift)
              </button>
              <button type="button" onClick={() => handleCaesar(true)} className="win-btn">
                Decrypt (-Shift)
              </button>
              <button type="button" disabled={busy} onClick={handleCrackCaesar} className="win-btn-primary">
                {busy ? 'Solving...' : 'Auto-Solve All 26 Shifts'}
              </button>
            </div>
            {caesarResults && (
              <div className="max-h-40 overflow-auto border-2 border-black bg-[#FFFFFF]">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b-2 border-black bg-[#AAAAAA]">
                    <tr>
                      <th className="p-1">Shift</th>
                      <th className="p-1">Chi2</th>
                      <th className="p-1">Candidate Plaintext</th>
                    </tr>
                  </thead>
                  <tbody>
                    {caesarResults.slice(0, 6).map((c, idx) => (
                      <tr
                        key={c.shift}
                        className={`cursor-pointer border-b border-[#AAAAAA] hover:bg-[#FFFF55] ${
                          idx === 0 ? 'bg-[#FFFF55]/60 font-bold' : ''
                        }`}
                        onClick={() => setOutput(c.plaintext)}
                      >
                        <td className="p-1">+{c.shift}</td>
                        <td className="p-1">{c.chiSquared.toFixed(1)}</td>
                        <td className="p-1 truncate max-w-md">{c.plaintext}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {cipherTab === 'vigenere' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="vig-key" className="font-bold">
                Keyword (A-Z):
              </label>
              <input
                id="vig-key"
                type="text"
                value={vigenereKey}
                onChange={(e) => setVigenereKey(e.target.value)}
                className="win-input w-40 uppercase"
              />
              <button type="button" onClick={() => handleVigenere(false)} className="win-btn">
                Encrypt
              </button>
              <button type="button" onClick={() => handleVigenere(true)} className="win-btn">
                Decrypt
              </button>
              <button type="button" disabled={busy} onClick={handleCrackVigenere} className="win-btn-primary">
                {busy ? 'Cracking...' : 'Auto-Crack Vigenere (IoC)'}
              </button>
            </div>
            {vigResult && (
              <div className="border-2 border-black bg-[#FFFF55]/50 p-2 text-[11px]">
                <span className="font-bold">Estimated Key Length:</span> {vigResult.estimatedKeyLength} |{' '}
                <span className="font-bold">Recovered Key:</span>{' '}
                <span className="bg-black px-1.5 py-0.5 text-[#FFFF55]">{vigResult.recoveredKey}</span> |{' '}
                <span className="font-bold">Chi2:</span> {vigResult.chiSquared.toFixed(2)}
              </div>
            )}
          </div>
        )}

        {cipherTab === 'xor' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="xor-key" className="font-bold">
                XOR Key (Hex):
              </label>
              <input
                id="xor-key"
                type="text"
                value={xorKeyHex}
                onChange={(e) => setXorKeyHex(e.target.value)}
                placeholder="e.g. 5a or deadbeef"
                className="win-input w-40"
              />
              <button type="button" onClick={() => handleXorApply(false)} className="win-btn">
                XOR Text -&gt; Hex
              </button>
              <button type="button" onClick={() => handleXorApply(true)} className="win-btn">
                XOR Hex -&gt; Text
              </button>
              <button type="button" disabled={busy} onClick={handleCrackXor} className="win-btn-primary">
                {busy ? 'Brute-Forcing...' : 'Auto-Solve Single-Byte XOR'}
              </button>
            </div>
            {xorResults && (
              <div className="max-h-44 overflow-auto border-2 border-black bg-[#FFFFFF]">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b-2 border-black bg-[#AAAAAA]">
                    <tr>
                      <th className="p-1">Key Hex</th>
                      <th className="p-1">ASCII</th>
                      <th className="p-1">Score</th>
                      <th className="p-1">Decoded Candidate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {xorResults.map((cand, idx) => (
                      <tr
                        key={cand.keyByte}
                        className={`cursor-pointer border-b border-[#AAAAAA] hover:bg-[#FFFF55] ${
                          idx === 0 ? 'bg-[#FFFF55]/60 font-bold' : ''
                        }`}
                        onClick={() => {
                          setOutput(cand.plaintext);
                          setXorKeyHex(cand.keyHex.replace('0x', ''));
                        }}
                      >
                        <td className="p-1">{cand.keyHex}</td>
                        <td className="p-1">&apos;{cand.keyChar}&apos;</td>
                        <td className="p-1">{cand.score.toFixed(1)}</td>
                        <td className="p-1 font-mono">{cand.plaintext}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {cipherTab === 'substitution' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="sub-key" className="font-bold">
                26-Letter Map (A-&gt;Z):
              </label>
              <input
                id="sub-key"
                type="text"
                value={subKey}
                onChange={(e) => setSubKey(e.target.value.toUpperCase())}
                className="win-input w-72 font-mono uppercase"
              />
              <button type="button" onClick={() => handleSubstitution(false)} className="win-btn">
                Encrypt
              </button>
              <button type="button" onClick={() => handleSubstitution(true)} className="win-btn">
                Decrypt
              </button>
            </div>
            <div className="text-[11px]">Plain Alphabet: ABCDEFGHIJKLMNOPQRSTUVWXYZ</div>
          </div>
        )}
      </div>

      {/* Output Pane */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="classical-output" className="font-bold">
            SOLVER OUTPUT
          </label>
          <button
            type="button"
            disabled={!output}
            onClick={() => onChangeInput(output)}
            className="win-btn"
          >
            Copy Output to Input
          </button>
        </div>
        <textarea
          id="classical-output"
          rows={3}
          readOnly
          value={output}
          placeholder="Decrypted plaintext or ciphertext output will appear here..."
          className="win-input w-full bg-[#FFFFFF] font-mono"
        />
      </div>
    </div>
  );
};
