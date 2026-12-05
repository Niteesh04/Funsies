import React, { useMemo } from 'react';
import { inspectUnicodeString } from '../core/unicodeForensics';

interface UnicodeInspectorProps {
  input: string;
  onChangeInput: (val: string) => void;
}

export const UnicodeInspector: React.FC<UnicodeInspectorProps> = ({ input, onChangeInput }) => {
  const report = useMemo(() => inspectUnicodeString(input), [input]);

  return (
    <div className="space-y-3 p-3 text-xs">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="unicode-input" className="font-bold">
            UNICODE &amp; BYTE-LEVEL STRING INPUT
          </label>
          <button type="button" onClick={() => onChangeInput('')} className="win-btn">
            Clear
          </button>
        </div>
        <textarea
          id="unicode-input"
          rows={3}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Paste text, source code, or suspicious strings to inspect UTF-8 / UTF-16 bytes and BiDi overrides..."
          className="win-input w-full font-mono"
        />
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">CODE POINTS</div>
          <div className="text-base font-bold">{report.chars.length}</div>
        </div>
        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
          <div className="text-[11px] font-bold">UTF-8 / UTF-16 BYTES</div>
          <div className="text-base font-bold">
            {report.utf8TotalBytes} B / {report.utf16TotalBytes} B
          </div>
        </div>
        <div
          className={`border-2 border-black p-2 ${
            report.bidiCount > 0 ? 'bg-[#FF5555] text-black' : 'bg-[#AAAAAA]/30'
          }`}
        >
          <div className="text-[11px] font-bold">BIDI OVERRIDES</div>
          <div className="text-base font-bold">
            {report.bidiCount > 0 ? `[!] ${report.bidiCount} DETECTED` : '0 (Clean)'}
          </div>
        </div>
        <div
          className={`border-2 border-black p-2 ${
            report.zeroWidthCount > 0 ? 'bg-[#FFFF55] text-black' : 'bg-[#AAAAAA]/30'
          }`}
        >
          <div className="text-[11px] font-bold">ZERO-WIDTH FORMATS</div>
          <div className="text-base font-bold">
            {report.zeroWidthCount > 0 ? `[!] ${report.zeroWidthCount} HIDDEN` : '0 (Clean)'}
          </div>
        </div>
      </div>

      {report.bidiCount > 0 && (
        <div className="border-2 border-black bg-[#FF5555] p-2 font-bold text-black">
          [TROJAN SOURCE ALERT] Found {report.bidiCount} Bidirectional control character(s) (e.g. U+202E RLO). These can visually reorder source code or filenames!
        </div>
      )}

      {/* Byte Inspection Grid */}
      <div className="max-h-80 overflow-auto border-2 border-black bg-[#FFFFFF]">
        <table className="w-full text-left text-[11px]">
          <thead className="sticky top-0 border-b-2 border-black bg-[#AAAAAA]">
            <tr>
              <th className="p-1.5">#</th>
              <th className="p-1.5">Glyph</th>
              <th className="p-1.5">Code Point</th>
              <th className="p-1.5">UTF-8 Hex</th>
              <th className="p-1.5">UTF-16LE Hex</th>
              <th className="p-1.5">Script / Block</th>
              <th className="p-1.5">Forensic Flag</th>
            </tr>
          </thead>
          <tbody>
            {report.chars.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-[#555555]">
                  Buffer is empty. Type text or load a demo vector from the top menu.
                </td>
              </tr>
            ) : (
              report.chars.slice(0, 300).map((c) => (
                <tr
                  key={c.index}
                  className={`border-b border-[#AAAAAA] ${
                    c.isBidiControl
                      ? 'bg-[#FF5555] font-bold'
                      : c.isZeroWidth
                        ? 'bg-[#FFFF55] font-bold'
                        : ''
                  }`}
                >
                  <td className="p-1">{c.index}</td>
                  <td className="p-1 text-center font-bold">{c.char}</td>
                  <td className="p-1 font-mono">{c.codePointHex}</td>
                  <td className="p-1 font-mono">{c.utf8Hex}</td>
                  <td className="p-1 font-mono">{c.utf16LeHex}</td>
                  <td className="p-1">
                    {c.script} / {c.block}
                  </td>
                  <td className="p-1">
                    {c.bidiName ? `[BIDI] ${c.bidiName}` : c.zeroWidthName ? `[ZW] ${c.zeroWidthName}` : 'OK'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
