import { useCallback, useEffect, useState } from 'react';
import { ClassicalLab } from './components/ClassicalLab';
import { FontVisualizer } from './components/FontVisualizer';
import { HashPipelineLab } from './components/HashPipelineLab';
import { HomoglyphDetector } from './components/HomoglyphDetector';
import { LocalVaultModal } from './components/LocalVaultModal';
import { ModernCryptoLab } from './components/ModernCryptoLab';
import { StegoDecoder } from './components/StegoDecoder';
import { UnicodeInspector } from './components/UnicodeInspector';
import { type ModuleId, WinMenuBar } from './components/WinMenuBar';
import { WinModal } from './components/WinModal';
import { type StatusTelemetry, WinStatusBar } from './components/WinStatusBar';
import { WinWindow } from './components/WinWindow';
import { DEMO_VECTORS, type DemoVector } from './core/demoVectors';
import {
  deleteLocalCase,
  ensureSeededLocalCases,
  type SavedForensicCase,
  saveLocalCase,
} from './core/localDb';

const MODULE_META: Record<ModuleId, { title: string; group: 'A' | 'B'; short: string }> = {
  classical: { title: 'A1: Classical Cipher Solver & Frequency Lab', group: 'A', short: '1. Classical Solver' },
  modern: { title: 'A2: Modern Cryptography Sandbox (AEAD/PKI)', group: 'A', short: '2. Modern Crypto' },
  pipeline: { title: 'A3: Hash Identifier & Encoding Pipeline', group: 'A', short: '3. Hash & Pipeline' },
  unicode: { title: 'B1: Unicode & Byte-Level Inspector', group: 'B', short: '4. Unicode Bytes' },
  homoglyph: { title: 'B2: Homoglyph & Spoofing Detector', group: 'B', short: '5. Homoglyph Scan' },
  stego: { title: 'B3: Zero-Width & Whitespace Steganography', group: 'B', short: '6. Zero-Width Stego' },
  font: { title: 'B4: SFNT Font Table & Glyph Visualizer', group: 'B', short: '7. Font Glyph Grid' },
};

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('classical');
  const [focusedTile, setFocusedTile] = useState<'nav' | 'main'>('main');
  const [maximized, setMaximized] = useState<boolean>(false);

  // Per-module buffers so switching modules preserves user work
  const [buffers, setBuffers] = useState<Record<ModuleId, string>>({
    classical: DEMO_VECTORS[0].payload,
    modern: '',
    pipeline: 'WinCrypt/88 Local Forensic Lab',
    unicode: DEMO_VECTORS[4].payload,
    homoglyph: DEMO_VECTORS[3].payload,
    stego: DEMO_VECTORS[5].payload,
    font: '',
  });

  const [activeHint, setActiveHint] = useState<string>(DEMO_VECTORS[0].hint || '');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<StatusTelemetry>({
    opName: 'READY',
    elapsedUs: 120,
    encoding: 'UTF-8',
    byteLength: new TextEncoder().encode(DEMO_VECTORS[0].payload).length,
  });

  // Modals
  const [errorModal, setErrorModal] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });
  const [aboutOpen, setAboutOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [cases, setCases] = useState<SavedForensicCase[]>([]);

  useEffect(() => {
    ensureSeededLocalCases().then(setCases).catch(() => {});
  }, []);

  const currentPayload = buffers[activeModule] || '';

  useEffect(() => {
    if (activeModule !== 'modern' && activeModule !== 'font') {
      const byteLen = new TextEncoder().encode(currentPayload).length;
      setTelemetry((prev) => ({ ...prev, byteLength: byteLen }));
    }
  }, [currentPayload, activeModule]);

  const handleTelemetry = useCallback(
    (opName: string, elapsedUs: number, encoding = 'UTF-8', byteLength?: number) => {
      setTelemetry((prev) => ({
        ...prev,
        opName,
        elapsedUs,
        encoding,
        byteLength: byteLength !== undefined ? byteLength : prev.byteLength,
      }));
    },
    []
  );

  const selectModule = useCallback((mod: ModuleId) => {
    setActiveModule(mod);
    setFocusedTile('main');
    setActiveHint('');
    setMobileNavOpen(false);
  }, []);

  const handleError = useCallback((title: string, message: string) => {
    setErrorModal({ open: true, title, message });
  }, []);

  const setModuleBuffer = useCallback(
    (val: string) => {
      setBuffers((prev) => ({ ...prev, [activeModule]: val }));
    },
    [activeModule]
  );

  const handleLoadDemo = useCallback((vec: DemoVector) => {
    const t0 = performance.now();
    setActiveModule(vec.targetModule);
    setBuffers((prev) => ({ ...prev, [vec.targetModule]: vec.payload }));
    setActiveHint(vec.hint || vec.description);
    setFocusedTile('main');
    setMobileNavOpen(false);
    setTelemetry({
      opName: `DEMO: ${vec.id.toUpperCase()}`,
      elapsedUs: Math.round((performance.now() - t0) * 1000) + 15,
      encoding: 'UTF-8',
      byteLength: new TextEncoder().encode(vec.payload).length,
    });
  }, []);

  const handleSaveCaseToVault = async (title: string, notes: string) => {
    const saved = await saveLocalCase({
      title,
      module: activeModule,
      payload: currentPayload,
      notes,
    });
    setCases((prev) => [saved, ...prev]);
    handleTelemetry('SAVED TO LOCAL DB', 450, 'INDEXEDDB');
  };

  const handleLoadCaseFromVault = (c: SavedForensicCase) => {
    const mod = (c.module in MODULE_META ? c.module : 'classical') as ModuleId;
    setActiveModule(mod);
    setBuffers((prev) => ({ ...prev, [mod]: c.payload }));
    setActiveHint(c.notes || `Loaded local case "${c.title}"`);
    setMobileNavOpen(false);
    handleTelemetry('LOADED LOCAL CASE', 320, 'INDEXEDDB');
  };

  const handleDeleteCase = async (id: string) => {
    await deleteLocalCase(id);
    setCases((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0000AA] text-black lg:h-screen lg:overflow-hidden">
      {/* Classic Windows 1.0/2.0 Menu Bar */}
      <WinMenuBar
        activeModule={activeModule}
        onSelectModule={selectModule}
        onLoadDemo={handleLoadDemo}
        onOpenVault={() => setVaultOpen(true)}
        onSaveCurrentToVault={() => setVaultOpen(true)}
        onOpenAbout={() => setAboutOpen(true)}
        onResetWorkspace={() => {
          setModuleBuffer('');
          setActiveHint('');
          handleTelemetry('BUFFER CLEARED', 45, 'UTF-8');
        }}
      />

      {/* Mobile Compact Module Drawer Bar (<1024px only) */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-black bg-[#AAAAAA] px-2 py-1.5 text-xs font-bold lg:hidden">
        <span className="truncate">{MODULE_META[activeModule].short}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            className="win-btn py-0.5"
          >
            {mobileNavOpen ? 'Hide Modules' : 'Modules'}
          </button>
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="win-btn-primary py-0.5"
          >
            Vault ({cases.length})
          </button>
        </div>
      </div>

      {/* Tiled Desktop Area (#0000AA Navy) */}
      <main className="flex flex-1 flex-col gap-2 p-2 lg:flex-row lg:overflow-hidden">
        {/* Left Tiled Window: Module Navigator & Quick Demo Vectors */}
        {!maximized && (
          <WinWindow
            title="WINCRYPT.EXE — MODULES"
            active={focusedTile === 'nav'}
            onFocus={() => setFocusedTile('nav')}
            className={`${mobileNavOpen ? 'flex' : 'hidden'} shrink-0 lg:flex lg:w-72`}
            bodyClassName="p-2.5 text-xs"
          >
            <div className="space-y-3">
              <div>
                <div className="mb-1 border-b-2 border-black pb-0.5 font-bold">
                  MODULE A: CRYPTANALYSIS
                </div>
                <div className="space-y-1">
                  {(['classical', 'modern', 'pipeline'] as ModuleId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectModule(id)}
                      className={`block w-full border-2 border-black px-2.5 py-1.5 text-left font-bold ${
                        activeModule === id
                          ? 'bg-[#000000] text-[#FFFF55]'
                          : 'bg-[#AAAAAA] text-black hover:bg-[#FFFF55]'
                      }`}
                    >
                      {MODULE_META[id].short}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 border-b-2 border-black pb-0.5 font-bold">
                  MODULE B: TYPOGRAPHY LAB
                </div>
                <div className="space-y-1">
                  {(['unicode', 'homoglyph', 'stego', 'font'] as ModuleId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectModule(id)}
                      className={`block w-full border-2 border-black px-2.5 py-1.5 text-left font-bold ${
                        activeModule === id
                          ? 'bg-[#000000] text-[#FFFF55]'
                          : 'bg-[#AAAAAA] text-black hover:bg-[#FFFF55]'
                      }`}
                    >
                      {MODULE_META[id].short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t-2 border-black pt-2">
                <div className="mb-1 font-bold">QUICK DEMO VECTORS</div>
                <div className="space-y-1">
                  {DEMO_VECTORS.slice(0, 4).map((vec) => (
                    <button
                      key={vec.id}
                      type="button"
                      onClick={() => handleLoadDemo(vec)}
                      className="block w-full border border-black bg-[#FFFF55]/70 px-2 py-1 text-left text-[11px] font-bold hover:bg-[#00AAAA]"
                    >
                      &gt; {vec.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t-2 border-black pt-2">
                <button
                  type="button"
                  onClick={() => setVaultOpen(true)}
                  className="win-btn-primary w-full"
                >
                  Local Case Vault ({cases.length})
                </button>
              </div>
            </div>
          </WinWindow>
        )}

        {/* Right Tiled Primary Window: Active Workbench */}
        <WinWindow
          title={MODULE_META[activeModule].title}
          active={focusedTile === 'main'}
          onFocus={() => setFocusedTile('main')}
          className="min-h-0 flex-1"
          rightAction={
            <button
              type="button"
              onClick={() => setMaximized((m) => !m)}
              aria-label={maximized ? 'Restore tiled window' : 'Maximize workbench window'}
              className="border-2 border-black bg-[#AAAAAA] px-1.5 text-[10px] font-bold text-black hover:bg-[#FFFF55]"
            >
              {maximized ? 'RESTORE' : 'MAX'}
            </button>
          }
        >
          {activeHint && (
            <div className="flex items-center justify-between gap-2 border-b-2 border-black bg-[#FFFF55] px-3 py-1.5 text-xs font-bold">
              <span>HINT: {activeHint}</span>
              <button
                type="button"
                onClick={() => setActiveHint('')}
                aria-label="Dismiss hint"
                className="border border-black bg-[#FFFFFF] px-1.5 text-[10px]"
              >
                X
              </button>
            </div>
          )}

          {activeModule === 'classical' && (
            <ClassicalLab
              input={buffers.classical}
              onChangeInput={(val) => setBuffers((prev) => ({ ...prev, classical: val }))}
              onTelemetry={handleTelemetry}
              onError={handleError}
            />
          )}
          {activeModule === 'modern' && (
            <ModernCryptoLab onTelemetry={handleTelemetry} onError={handleError} />
          )}
          {activeModule === 'pipeline' && (
            <HashPipelineLab
              input={buffers.pipeline}
              onChangeInput={(val) => setBuffers((prev) => ({ ...prev, pipeline: val }))}
              onTelemetry={handleTelemetry}
            />
          )}
          {activeModule === 'unicode' && (
            <UnicodeInspector
              input={buffers.unicode}
              onChangeInput={(val) => setBuffers((prev) => ({ ...prev, unicode: val }))}
            />
          )}
          {activeModule === 'homoglyph' && (
            <HomoglyphDetector
              input={buffers.homoglyph}
              onChangeInput={(val) => setBuffers((prev) => ({ ...prev, homoglyph: val }))}
            />
          )}
          {activeModule === 'stego' && (
            <StegoDecoder
              input={buffers.stego}
              onChangeInput={(val) => setBuffers((prev) => ({ ...prev, stego: val }))}
            />
          )}
          {activeModule === 'font' && (
            <FontVisualizer onTelemetry={handleTelemetry} onError={handleError} />
          )}
        </WinWindow>
      </main>

      {/* Bottom Telemetry Status Bar */}
      <WinStatusBar telemetry={telemetry} caseCount={cases.length} />

      {/* Classic Windows 2.0 Error Modal */}
      <WinModal
        open={errorModal.open}
        title={errorModal.title}
        variant="error"
        onClose={() => setErrorModal((prev) => ({ ...prev, open: false }))}
      >
        <p className="font-bold">{errorModal.message}</p>
      </WinModal>

      {/* About Modal */}
      <WinModal
        open={aboutOpen}
        title="About WinCrypt/88 Suite"
        variant="info"
        onClose={() => setAboutOpen(false)}
      >
        <div className="space-y-2 text-xs">
          <div className="font-bold">WinCrypt/88 — Educational Cryptography &amp; Typography Forensics Suite</div>
          <p>
            Designed with an authentic 1980s Windows 1.0/2.0 EGA 16-color tiled interface.
            Runs 100% locally in your browser with background Web Workers and offline IndexedDB storage.
          </p>
          <div className="border-2 border-black bg-[#AAAAAA]/30 p-2 font-mono text-[11px]">
            <div>Shortcuts:</div>
            <div>Alt+1..7 : Switch Modules | Alt+D : Demo Vectors | Alt+V : Local Vault | Esc : Close</div>
          </div>
          <p className="font-bold">Zero login, zero telemetry cloud, zero external APIs.</p>
        </div>
      </WinModal>

      {/* Local IndexedDB Case Vault Modal */}
      <LocalVaultModal
        open={vaultOpen}
        cases={cases}
        currentModule={activeModule}
        currentPayload={currentPayload}
        onClose={() => setVaultOpen(false)}
        onSaveCase={handleSaveCaseToVault}
        onLoadCase={handleLoadCaseFromVault}
        onDeleteCase={handleDeleteCase}
      />
    </div>
  );
}
