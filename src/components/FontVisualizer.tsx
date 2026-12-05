import React, { useEffect, useRef, useState } from 'react';
import {
  buildDemoRetroTtf,
  type ParsedFont,
  type ParsedGlyph,
  rasterizeGlyphToGrid,
} from '../core/ttfParser';
import { workerParseTtf } from '../core/workerClient';

interface FontVisualizerProps {
  onTelemetry: (opName: string, elapsedUs: number, encoding?: string, byteLength?: number) => void;
  onError: (title: string, msg: string) => void;
}

export const FontVisualizer: React.FC<FontVisualizerProps> = ({ onTelemetry, onError }) => {
  const [font, setFont] = useState<ParsedFont | null>(null);
  const [selectedGid, setSelectedGid] = useState<number>(1);
  const [fileName, setFileName] = useState<string>('');
  const contourCanvasRef = useRef<HTMLCanvasElement>(null);
  const pixelCanvasRef = useRef<HTMLCanvasElement>(null);

  const loadBuffer = async (buf: ArrayBuffer, label: string) => {
    try {
      const { result, elapsedUs } = await workerParseTtf(buf);
      setFont(result);
      setFileName(label);
      const firstMapped = result.cmapEntries[0]?.glyphId ?? 0;
      setSelectedGid(firstMapped);
      onTelemetry(`PARSE SFNT (${result.numTables} TBLS)`, elapsedUs, 'SFNT BINARY', buf.byteLength);
    } catch (e) {
      onError('Invalid Font Binary', e instanceof Error ? e.message : String(e));
    }
  };

  const handleLoadBuiltIn = () => {
    const buf = buildDemoRetroTtf();
    loadBuffer(buf, 'WinCrypt88_RetroMono.ttf (Built-In)');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    loadBuffer(buf, file.name);
  };

  // Load built-in retro TTF automatically on first mount so user sees a real font immediately
  useEffect(() => {
    const buf = buildDemoRetroTtf();
    loadBuffer(buf, 'WinCrypt88_RetroMono.ttf (Built-In)');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedGlyph: ParsedGlyph | undefined = font?.glyphs.get(selectedGid);

  // Draw TrueType quadratic contours + rasterized retro pixel grid
  useEffect(() => {
    if (!font || !selectedGlyph) return;
    const unitsPerEm = font.head?.unitsPerEm || 1000;

    // 1. Contour Canvas
    const cCanvas = contourCanvasRef.current;
    if (cCanvas) {
      const ctx = cCanvas.getContext('2d');
      if (ctx) {
        const w = cCanvas.width;
        const h = cCanvas.height;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);

        // Grid
        ctx.strokeStyle = '#AAAAAA';
        ctx.lineWidth = 1;
        for (let g = 0; g < w; g += 24) {
          ctx.beginPath();
          ctx.moveTo(g, 0);
          ctx.lineTo(g, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, g);
          ctx.lineTo(w, g);
          ctx.stroke();
        }

        const pad = 24;
        const scale = (Math.min(w, h) - pad * 2) / unitsPerEm;
        const baseY = h - 36;
        const tx = (x: number) => pad + x * scale;
        const ty = (y: number) => baseY - y * scale;

        // Baseline & Advance Width
        ctx.strokeStyle = '#0000AA';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, baseY);
        ctx.lineTo(w, baseY);
        ctx.stroke();

        ctx.strokeStyle = '#00AAAA';
        ctx.strokeRect(
          tx(selectedGlyph.xMin),
          ty(selectedGlyph.yMax),
          (selectedGlyph.xMax - selectedGlyph.xMin) * scale,
          (selectedGlyph.yMax - selectedGlyph.yMin) * scale
        );

        // Draw contours
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        for (const contour of selectedGlyph.contours) {
          if (contour.length === 0) continue;
          ctx.beginPath();
          ctx.moveTo(tx(contour[0].x), ty(contour[0].y));
          for (let i = 1; i < contour.length; i++) {
            ctx.lineTo(tx(contour[i].x), ty(contour[i].y));
          }
          ctx.closePath();
          ctx.stroke();

          // Control points
          for (const pt of contour) {
            ctx.fillStyle = pt.onCurve ? '#AA0000' : '#0000AA';
            ctx.fillRect(tx(pt.x) - 2.5, ty(pt.y) - 2.5, 5, 5);
          }
        }
      }
    }

    // 2. Retro Pixel Grid Canvas (20x20 rasterized bitmap)
    const pCanvas = pixelCanvasRef.current;
    if (pCanvas) {
      const ctx = pCanvas.getContext('2d');
      if (ctx) {
        const gridSize = 20;
        const grid = rasterizeGlyphToGrid(selectedGlyph, unitsPerEm, gridSize);
        const w = pCanvas.width;
        const cell = Math.floor(w / gridSize);
        ctx.fillStyle = '#0000AA';
        ctx.fillRect(0, 0, w, w);

        for (let r = 0; r < gridSize; r++) {
          for (let c = 0; c < gridSize; c++) {
            ctx.fillStyle = grid[r][c] ? '#FFFF55' : '#000000';
            ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
          }
        }
      }
    }
  }, [font, selectedGlyph]);

  return (
    <div className="space-y-3 p-3 text-xs">
      {/* File Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-black bg-[#AAAAAA]/40 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleLoadBuiltIn} className="win-btn-primary">
            Load Built-In Retro.ttf
          </button>
          <label className="win-btn cursor-pointer">
            Upload .TTF / .OTF File
            <input
              type="file"
              accept=".ttf,.otf"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>
        <span className="font-bold">{fileName || 'No font loaded'}</span>
      </div>

      {font && (
        <>
          {/* Header Metadata */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
              <div className="text-[11px] font-bold">SFNT FLAVOR</div>
              <div className="font-bold">{font.flavor}</div>
              <div className="text-[10px]">Version: {font.sfntVersionHex}</div>
            </div>
            <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
              <div className="text-[11px] font-bold">UNITS PER EM / MAGIC</div>
              <div className="font-bold">{font.head?.unitsPerEm ?? '?'} UPEM</div>
              <div className="text-[10px]">Magic: {font.head?.magicNumberHex ?? '?'}</div>
            </div>
            <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
              <div className="text-[11px] font-bold">GLYPHS / TABLES</div>
              <div className="font-bold">
                {font.numGlyphs} glyphs / {font.numTables} tables
              </div>
            </div>
            <div className="border-2 border-black bg-[#AAAAAA]/30 p-2">
              <div className="text-[11px] font-bold">ASCENT / DESCENT</div>
              <div className="font-bold">
                {font.ascent} / {font.descent}
              </div>
            </div>
          </div>

          {/* Glyph Picker + Canvases */}
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="border-2 border-black bg-[#FFFFFF] p-2">
              <div className="mb-1.5 font-bold">CMAP GLYPH SELECTOR</div>
              <div className="flex flex-wrap gap-1">
                {font.cmapEntries.slice(0, 60).map((entry) => (
                  <button
                    key={`${entry.codePoint}-${entry.glyphId}`}
                    type="button"
                    onClick={() => setSelectedGid(entry.glyphId)}
                    className={`border-2 border-black px-2 py-1 font-mono text-xs font-bold ${
                      selectedGid === entry.glyphId
                        ? 'bg-[#000000] text-[#FFFF55]'
                        : 'bg-[#AAAAAA] text-black hover:bg-[#FFFF55]'
                    }`}
                  >
                    {entry.char}
                  </button>
                ))}
              </div>
              {selectedGlyph && (
                <div className="mt-2 border-t-2 border-black pt-2 text-[11px]">
                  <div>
                    <span className="font-bold">GID:</span> {selectedGlyph.glyphId} |{' '}
                    <span className="font-bold">Chars:</span>{' '}
                    {selectedGlyph.unicodeChars.join(', ') || '.notdef'}
                  </div>
                  <div>
                    <span className="font-bold">Contours:</span> {selectedGlyph.numberOfContours} |{' '}
                    <span className="font-bold">AdvWidth:</span> {selectedGlyph.advanceWidth}
                  </div>
                  <div>
                    <span className="font-bold">BBox:</span> [{selectedGlyph.xMin}, {selectedGlyph.yMin}] to [
                    {selectedGlyph.xMax}, {selectedGlyph.yMax}]
                  </div>
                </div>
              )}
            </div>

            <div className="border-2 border-black bg-[#FFFFFF] p-2">
              <div className="mb-1 font-bold">TRUETYPE VECTOR CONTOURS</div>
              <canvas
                ref={contourCanvasRef}
                width={240}
                height={240}
                data-testid="glyph-contour-canvas"
                className="mx-auto block h-[220px] w-[220px] border-2 border-black"
              />
            </div>

            <div className="border-2 border-black bg-[#FFFFFF] p-2">
              <div className="mb-1 font-bold">20x20 RETRO PIXEL RASTER</div>
              <canvas
                ref={pixelCanvasRef}
                width={220}
                height={220}
                data-testid="glyph-pixel-canvas"
                className="mx-auto block h-[220px] w-[220px] border-2 border-black"
              />
            </div>
          </div>

          {/* Tables & Kern / Name */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="max-h-48 overflow-auto border-2 border-black bg-[#FFFFFF]">
              <div className="border-b-2 border-black bg-[#AAAAAA] p-1.5 font-bold">
                SFNT TABLE DIRECTORY ({font.tables.length})
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-black bg-[#AAAAAA]/40">
                  <tr>
                    <th className="p-1">Tag</th>
                    <th className="p-1">Offset</th>
                    <th className="p-1">Length</th>
                    <th className="p-1">Checksum</th>
                  </tr>
                </thead>
                <tbody>
                  {font.tables.map((t) => (
                    <tr key={t.tag} className="border-b border-[#AAAAAA]">
                      <td className="p-1 font-mono font-bold">{t.tag}</td>
                      <td className="p-1 font-mono">0x{t.offset.toString(16)}</td>
                      <td className="p-1">{t.length} B</td>
                      <td className="p-1 font-mono">0x{t.checksum.toString(16).padStart(8, '0')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="max-h-48 overflow-auto border-2 border-black bg-[#FFFFFF] p-2 text-[11px]">
              <div className="mb-1 border-b-2 border-black pb-1 font-bold">NAME METADATA &amp; KERNING PAIRS</div>
              {font.names.map((n) => (
                <div key={n.nameId} className="py-0.5">
                  <span className="font-bold">{n.label}:</span> {n.value}
                </div>
              ))}
              {font.kernPairs.length > 0 && (
                <div className="mt-2 border-t border-black pt-1">
                  <div className="font-bold">Kern Pairs:</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {font.kernPairs.map((kp, i) => (
                      <span key={i} className="border border-black bg-[#FFFF55]/60 px-1.5 py-0.5">
                        {kp.leftChar}+{kp.rightChar}: {kp.value}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
