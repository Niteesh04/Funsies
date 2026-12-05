import React, { useEffect, useMemo, useState } from 'react';
import {
  computeAllHashes,
  identifyHash,
  type PipelineOpType,
  type PipelineStep,
  runPipeline,
} from '../core/hashAndPipeline';

interface HashPipelineLabProps {
  input: string;
  onChangeInput: (val: string) => void;
  onTelemetry: (opName: string, elapsedUs: number, encoding?: string) => void;
}

const OP_LABELS: Record<PipelineOpType, string> = {
  base64_encode: 'Base64 Encode',
  base64_decode: 'Base64 Decode',
  base32_encode: 'Base32 Encode',
  base32_decode: 'Base32 Decode',
  hex_encode: 'Hex Encode',
  hex_decode: 'Hex Decode',
  binary_encode: 'Binary (8-bit) Encode',
  binary_decode: 'Binary (8-bit) Decode',
  url_encode: 'URL Encode',
  url_decode: 'URL Decode',
  rot13: 'ROT13',
  xor_hex: 'XOR (Hex Key)',
  reverse: 'Reverse Characters',
};

export const HashPipelineLab: React.FC<HashPipelineLabProps> = ({
  input,
  onChangeInput,
  onTelemetry,
}) => {
  const [hashInput, setHashInput] = useState('900150983cd24fb0d6963f7d28e17f72');
  const [digests, setDigests] = useState<Awaited<ReturnType<typeof computeAllHashes>> | null>(null);

  const [steps, setSteps] = useState<PipelineStep[]>([
    { id: 'step-1', op: 'base64_encode' },
    { id: 'step-2', op: 'hex_encode' },
  ]);
  const [newOp, setNewOp] = useState<PipelineOpType>('base64_decode');

  const identified = useMemo(() => identifyHash(hashInput), [hashInput]);

  useEffect(() => {
    let cancelled = false;
    const t0 = performance.now();
    computeAllHashes(input).then((res) => {
      if (!cancelled) {
        setDigests(res);
        onTelemetry('MULTI-HASH + PIPELINE', Math.round((performance.now() - t0) * 1000), 'UTF-8');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [input, onTelemetry]);

  const pipelineRes = useMemo(() => runPipeline(input, steps), [input, steps]);

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        op: newOp,
        param: newOp === 'xor_hex' ? '5a' : undefined,
      },
    ]);
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    setSteps((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  return (
    <div className="space-y-4 p-3 text-xs">
      {/* Hash Identifier */}
      <div className="border-2 border-black bg-[#AAAAAA]/30 p-3">
        <div className="mb-2 font-bold">HASH FORMAT IDENTIFIER (MD5 / SHA-256 / BLAKE3 / ARGON2 / BCRYPT)</div>
        <label htmlFor="hash-id-input" className="mb-1 block font-bold">
          Paste Unknown Hash String
        </label>
        <input
          id="hash-id-input"
          type="text"
          value={hashInput}
          onChange={(e) => setHashInput(e.target.value)}
          placeholder="Paste MD5, SHA-256, $argon2id$..., $2b$..., or CRC32"
          className="win-input w-full font-mono"
        />
        <div className="mt-2 space-y-1">
          {identified.map((item, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between border border-black bg-[#FFFFFF] px-2 py-1">
              <span className="font-bold">
                {item.algorithm} ({item.bits}-bit)
              </span>
              <span>
                <span className={item.confidence === 'HIGH' ? 'bg-[#FFFF55] px-1 font-bold' : 'px-1'}>
                  [{item.confidence}]
                </span>{' '}
                {item.notes}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Live Multi-Hash Digests */}
      <div className="border-2 border-black bg-[#FFFFFF] p-3">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="pipeline-input" className="font-bold">
            PIPELINE INPUT &amp; LIVE CRYPTOGRAPHIC DIGESTS
          </label>
          <button type="button" onClick={() => onChangeInput('')} className="win-btn">
            Clear
          </button>
        </div>
        <textarea
          id="pipeline-input"
          rows={3}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Type text or paste encoded payload..."
          className="win-input w-full font-mono"
        />

        {digests && (
          <div className="mt-2 grid gap-1 border-t-2 border-black pt-2 font-mono text-[11px]">
            {(
              [
                ['CRC32', digests.crc32],
                ['MD5', digests.md5],
                ['SHA-1', digests.sha1],
                ['SHA-256', digests.sha256],
                ['BLAKE3', digests.blake3],
                ['SHA-512', digests.sha512],
              ] as Array<[string, string]>
            ).map(([algo, val]) => (
              <div key={algo} className="flex flex-wrap items-center justify-between gap-2 border border-[#AAAAAA] px-2 py-0.5">
                <span className="w-16 font-bold">{algo}</span>
                <span className="flex-1 break-all">{val}</span>
                <button type="button" onClick={() => setHashInput(val)} className="win-btn py-0 text-[10px]">
                  Identify
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Encoding Pipeline Builder (Retro CyberChef) */}
      <div className="border-2 border-black bg-[#AAAAAA]/30 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">MULTI-STEP ENCODING PIPELINE (RETRO CYBERCHEF)</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select pipeline operation"
              value={newOp}
              onChange={(e) => setNewOp(e.target.value as PipelineOpType)}
              className="win-input"
            >
              {Object.entries(OP_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <button type="button" onClick={addStep} className="win-btn-primary">
              + Add Step
            </button>
            <button type="button" onClick={() => setSteps([])} className="win-btn">
              Clear Recipe
            </button>
          </div>
        </div>

        {/* Active Recipe Steps */}
        {steps.length === 0 ? (
          <div className="border-2 border-dashed border-black bg-[#FFFFFF] p-3 text-center">
            Pipeline is empty. Add an encoding or decoding step above.
          </div>
        ) : (
          <div className="space-y-1.5">
            {steps.map((step, idx) => (
              <div
                key={step.id}
                className="flex flex-wrap items-center justify-between gap-2 border-2 border-black bg-[#FFFFFF] px-2 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="bg-[#00AAAA] px-1.5 py-0.5 font-bold">#{idx + 1}</span>
                  <span className="font-bold">{OP_LABELS[step.op]}</span>
                  {step.op === 'xor_hex' && (
                    <input
                      type="text"
                      aria-label={`XOR hex key for step ${idx + 1}`}
                      value={step.param || ''}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s) => (s.id === step.id ? { ...s, param: e.target.value } : s))
                        )
                      }
                      placeholder="Hex key"
                      className="win-input w-24 py-0.5"
                    />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move step ${idx + 1} up`}
                    onClick={() => moveStep(idx, -1)}
                    className="win-btn py-0.5"
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    aria-label={`Move step ${idx + 1} down`}
                    onClick={() => moveStep(idx, 1)}
                    className="win-btn py-0.5"
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove step ${idx + 1}`}
                    onClick={() => setSteps((prev) => prev.filter((s) => s.id !== step.id))}
                    className="border-2 border-black bg-[#FF5555] px-2 py-0.5 font-bold"
                  >
                    Del
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {pipelineRes.error && (
          <div className="mt-2 border-2 border-black bg-[#FF5555] p-2 font-bold text-black">
            PIPELINE ERROR: {pipelineRes.error}
          </div>
        )}

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="pipeline-output" className="font-bold">
              PIPELINE FINAL OUTPUT
            </label>
            <button
              type="button"
              onClick={() => onChangeInput(pipelineRes.finalOutput)}
              className="win-btn"
            >
              Use Output as Input
            </button>
          </div>
          <textarea
            id="pipeline-output"
            rows={3}
            readOnly
            value={pipelineRes.finalOutput}
            className="win-input w-full font-mono"
          />
        </div>
      </div>
    </div>
  );
};
