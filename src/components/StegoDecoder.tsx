import React, { useMemo, useState } from 'react';
import { decodeSteganography, encodeZeroWidthStego } from '../core/unicodeForensics';

interface StegoDecoderProps {
  input: string;
  onChangeInput: (val: string) => void;
}

export const StegoDecoder: React.FC<StegoDecoderProps> = ({ input, onChangeInput }) => {
  const [carrierText, setCarrierText] = useState('Routine status report from terminal B.');
  const [secretText, setSecretText] = useState('CTF{HIDDEN_MSG}');

  const analysis = useMemo(() => decodeSteganography(input), [input]);

  const handleEmbed = () => {
    if (!carrierText || !secretText) return;
    const encoded = encodeZeroWidthStego(carrierText, secretText);
    onChangeInput(encoded);
  };

  return (
    <div className="space-y-3 p-3 text-xs">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="stego-input" className="font-bold">
            SUSPECT CARRIER TEXT (ZERO-WIDTH / TRAILING WHITESPACE)
          </label>
          <button type="button" onClick={() => onChangeInput('')} className="win-btn">
            Clear
          </button>
        </div>
        <textarea
          id="stego-input"
          rows={3}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="Paste carrier text containing invisible U+200B / U+200C / U+200D or trailing spaces/tabs..."
          className="win-input w-full font-mono"
        />
      </div>

      {/* Extracted Results */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="border-2 border-black bg-[#FFFF55]/60 p-2.5">
          <div className="font-bold">
            EXTRACTED ZERO-WIDTH MESSAGE ({analysis.zeroWidthCount} hidden chars)
          </div>
          <div
            data-testid="stego-zw-decoded"
            className="mt-1 min-h-8 break-all border border-black bg-[#FFFFFF] p-2 font-mono text-sm font-bold"
          >
            {analysis.decodedZeroWidth || '(none detected)'}
          </div>
          {analysis.decodedZeroWidthBits && (
            <div className="mt-1 break-all font-mono text-[10px]">
              Bits: {analysis.decodedZeroWidthBits.slice(0, 128)}
              {analysis.decodedZeroWidthBits.length > 128 ? '...' : ''}
            </div>
          )}
        </div>

        <div className="border-2 border-black bg-[#AAAAAA]/30 p-2.5">
          <div className="font-bold">
            TRAILING WHITESPACE STEGO ({analysis.trailingWhitespaceLines} line(s))
          </div>
          <div className="mt-1 min-h-8 break-all border border-black bg-[#FFFFFF] p-2 font-mono text-sm font-bold">
            {analysis.decodedWhitespace || '(none detected)'}
          </div>
        </div>
      </div>

      {/* Tokenized Visualization */}
      <div className="border-2 border-black bg-[#FFFFFF] p-2.5">
        <div className="mb-1 font-bold">VISIBLE TOKEN STREAM ([ZWSP:0], [ZWNJ:1], [ZWJ], [BOM])</div>
        <div className="max-h-32 overflow-auto break-all border border-black bg-[#AAAAAA]/20 p-2 font-mono text-[11px]">
          {analysis.visualizedText || '(empty)'}
        </div>
      </div>

      {/* Stego Encoder Sandbox */}
      <div className="border-2 border-black bg-[#AAAAAA]/40 p-3">
        <div className="mb-2 font-bold">ZERO-WIDTH STEGANOGRAPHY ENCODER (LAB SANDBOX)</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label htmlFor="stego-carrier" className="mb-1 block font-bold">
              Visible Carrier Text
            </label>
            <input
              id="stego-carrier"
              type="text"
              value={carrierText}
              onChange={(e) => setCarrierText(e.target.value)}
              className="win-input w-full"
            />
          </div>
          <div>
            <label htmlFor="stego-secret" className="mb-1 block font-bold">
              Secret Hidden Payload
            </label>
            <input
              id="stego-secret"
              type="text"
              value={secretText}
              onChange={(e) => setSecretText(e.target.value)}
              className="win-input w-full"
            />
          </div>
        </div>
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={handleEmbed} className="win-btn-primary">
            Encode &amp; Load into Decoder
          </button>
        </div>
      </div>
    </div>
  );
};
