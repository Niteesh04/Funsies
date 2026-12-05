import React, { useMemo } from 'react';
import { detectHomoglyphs } from '../core/unicodeForensics';

interface HomoglyphDetectorProps {
  input: string;
  onChangeInput: (val: string) => void;
}

export const HomoglyphDetector: React.FC<HomoglyphDetectorProps> = ({ input, onChangeInput }) => {
  const report = useMemo(() => detectHomoglyphs(input), [input]);

  return (
    <div className="space-y-3 p-3 text-xs">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="homoglyph-input" className="font-bold">
            DOMAIN / IDENTIFIER / CODE TO SCAN FOR SPOOFING
          </label>
          <button type="button" onClick={() => onChangeInput('')} className="win-btn">
            Clear
          </button>
        </div>
        <textarea
          id="homoglyph-input"
          rows={3}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Paste a suspicious domain or identifier (e.g. https://раураӏ.com)..."
          className="win-input w-full font-mono"
        />
      </div>

      {/* Verdict Banner */}
      <div
        className={`border-2 border-black p-2.5 font-bold ${
          report.hasSpoofing ? 'bg-[#FF5555] text-black' : 'bg-[#55FF55] text-black'
        }`}
      >
        {report.hasSpoofing
          ? `[SPOOFING RISK DETECTED] Found ${report.findings.length} homoglyph confusable(s) across scripts: ${report.mixedScripts.join(', ')}`
          : input.trim()
            ? `[CLEAN] No mixed-script homoglyph confusables detected (${report.mixedScripts.join(', ') || 'ASCII'}).`
            : '[IDLE] Enter text or load the Homoglyph Demo Vector to scan.'}
      </div>

      {/* Inline Visual Highlighter */}
      <div className="border-2 border-black bg-[#FFFFFF] p-3">
        <div className="mb-1 font-bold">VISUAL GLYPH HIGHLIGHTER (SUSPICIOUS CHARS IN RED/YELLOW)</div>
        <div className="min-h-10 break-all border border-black bg-[#AAAAAA]/20 p-2 font-mono text-base leading-relaxed">
          {report.tokens.map((tok, i) =>
            tok.isSuspicious ? (
              <mark
                key={i}
                title={`${tok.finding?.codePointHex} (${tok.finding?.script}) -> looks like '${tok.finding?.expectedLatin}'`}
                className="mx-0.5 inline-block border-2 border-black bg-[#FF5555] px-1 font-bold text-[#FFFF55]"
              >
                {tok.text}
              </mark>
            ) : (
              <span key={i}>{tok.text}</span>
            )
          )}
        </div>
      </div>

      {/* Normalized Skeleton & Punycode */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="font-bold">NORMALIZED ASCII SKELETON</div>
          <div className="mt-1 break-all border border-black bg-[#FFFFFF] p-1.5 font-mono">
            {report.skeletonText || '(empty)'}
          </div>
        </div>
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="font-bold">RFC 3492 PUNYCODE PREVIEW</div>
          <div className="mt-1 break-all border border-black bg-[#FFFFFF] p-1.5 font-mono">
            {report.punycodePreview || '(empty)'}
          </div>
        </div>
      </div>

      {/* Findings Table */}
      {report.findings.length > 0 && (
        <div className="max-h-56 overflow-auto border-2 border-black bg-[#FFFFFF]">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b-2 border-black bg-[#AAAAAA]">
              <tr>
                <th className="p-1.5">Pos</th>
                <th className="p-1.5">Char</th>
                <th className="p-1.5">Code Point</th>
                <th className="p-1.5">Script</th>
                <th className="p-1.5">Confused With</th>
                <th className="p-1.5">Unicode Name</th>
              </tr>
            </thead>
            <tbody>
              {report.findings.map((f, idx) => (
                <tr key={idx} className="border-b border-[#AAAAAA]">
                  <td className="p-1.5">{f.index}</td>
                  <td className="p-1.5 bg-[#FF5555] text-center font-bold text-[#FFFF55]">{f.char}</td>
                  <td className="p-1.5 font-mono font-bold">{f.codePointHex}</td>
                  <td className="p-1.5">{f.script}</td>
                  <td className="p-1.5 font-bold">&apos;{f.expectedLatin}&apos;</td>
                  <td className="p-1.5">{f.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
