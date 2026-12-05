import React, { useEffect, useRef, useState } from 'react';
import { DEMO_VECTORS, type DemoVector } from '../core/demoVectors';

export type ModuleId =
  | 'classical'
  | 'modern'
  | 'pipeline'
  | 'unicode'
  | 'homoglyph'
  | 'stego'
  | 'font';

interface WinMenuBarProps {
  activeModule: ModuleId;
  onSelectModule: (mod: ModuleId) => void;
  onLoadDemo: (vec: DemoVector) => void;
  onOpenVault: () => void;
  onSaveCurrentToVault: () => void;
  onOpenAbout: () => void;
  onResetWorkspace: () => void;
}

type MenuKey = 'file' | 'crypto' | 'typography' | 'ctf' | 'demo' | null;

export const WinMenuBar: React.FC<WinMenuBarProps> = ({
  activeModule,
  onSelectModule,
  onLoadDemo,
  onOpenVault,
  onSaveCurrentToVault,
  onOpenAbout,
  onResetWorkspace,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      } else if (e.key === 'F1') {
        e.preventDefault();
        onOpenAbout();
      } else if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === '1') { e.preventDefault(); onSelectModule('classical'); }
        else if (k === '2') { e.preventDefault(); onSelectModule('modern'); }
        else if (k === '3') { e.preventDefault(); onSelectModule('pipeline'); }
        else if (k === '4') { e.preventDefault(); onSelectModule('unicode'); }
        else if (k === '5') { e.preventDefault(); onSelectModule('homoglyph'); }
        else if (k === '6') { e.preventDefault(); onSelectModule('stego'); }
        else if (k === '7') { e.preventDefault(); onSelectModule('font'); }
        else if (k === 'v') { e.preventDefault(); onOpenVault(); }
        else if (k === 'd') { e.preventDefault(); setOpenMenu((m) => (m === 'demo' ? null : 'demo')); }
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onOpenAbout, onOpenVault, onSelectModule]);

  const toggle = (key: MenuKey) => setOpenMenu((prev) => (prev === key ? null : key));

  const menuItemClass =
    'flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-xs font-bold text-black hover:bg-[#0000AA] hover:text-white whitespace-nowrap';

  return (
    <header
      ref={barRef}
      className="relative z-40 flex flex-wrap items-center justify-between border-b-2 border-black bg-[#FFFFFF] px-2 py-1 text-xs font-bold text-black"
    >
      <nav aria-label="Application Menu" className="flex flex-wrap items-center gap-1">
        {/* File Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle('file')}
            aria-expanded={openMenu === 'file'}
            className={`px-2.5 py-1 whitespace-nowrap ${
              openMenu === 'file' ? 'bg-black text-white' : 'hover:bg-[#00AAAA]'
            }`}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="absolute left-0 top-full z-50 mt-0.5 min-w-56 border-2 border-black bg-[#FFFFFF] py-1 shadow-[4px_4px_0px_#000000]">
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSaveCurrentToVault();
                  setOpenMenu(null);
                }}
              >
                <span>Save Active Case to Local DB</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onOpenVault();
                  setOpenMenu(null);
                }}
              >
                <span>Open Local Case Vault</span>
                <span className="opacity-70">Alt+V</span>
              </button>
              <div className="my-1 border-t border-black" />
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onResetWorkspace();
                  setOpenMenu(null);
                }}
              >
                <span>Reset Active Buffer</span>
              </button>
            </div>
          )}
        </div>

        {/* Cryptanalysis Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle('crypto')}
            aria-expanded={openMenu === 'crypto'}
            className={`px-2.5 py-1 whitespace-nowrap ${
              openMenu === 'crypto' ? 'bg-black text-white' : 'hover:bg-[#00AAAA]'
            }`}
          >
            Cryptanalysis
          </button>
          {openMenu === 'crypto' && (
            <div className="absolute left-0 top-full z-50 mt-0.5 min-w-64 border-2 border-black bg-[#FFFFFF] py-1 shadow-[4px_4px_0px_#000000]">
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('classical');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'classical' ? '* ' : ''}Classical Solver & Entropy</span>
                <span className="opacity-70">Alt+1</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('modern');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'modern' ? '* ' : ''}Modern Crypto Sandbox</span>
                <span className="opacity-70">Alt+2</span>
              </button>
            </div>
          )}
        </div>

        {/* Typography Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle('typography')}
            aria-expanded={openMenu === 'typography'}
            className={`px-2.5 py-1 whitespace-nowrap ${
              openMenu === 'typography' ? 'bg-black text-white' : 'hover:bg-[#00AAAA]'
            }`}
          >
            Typography
          </button>
          {openMenu === 'typography' && (
            <div className="absolute left-0 top-full z-50 mt-0.5 min-w-64 border-2 border-black bg-[#FFFFFF] py-1 shadow-[4px_4px_0px_#000000]">
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('unicode');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'unicode' ? '* ' : ''}Unicode & Byte Inspector</span>
                <span className="opacity-70">Alt+4</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('homoglyph');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'homoglyph' ? '* ' : ''}Homoglyph Spoof Detector</span>
                <span className="opacity-70">Alt+5</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('stego');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'stego' ? '* ' : ''}Zero-Width Stego Decoder</span>
                <span className="opacity-70">Alt+6</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('font');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'font' ? '* ' : ''}Font Table & Glyph Grid</span>
                <span className="opacity-70">Alt+7</span>
              </button>
            </div>
          )}
        </div>

        {/* CTF-Tools Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle('ctf')}
            aria-expanded={openMenu === 'ctf'}
            className={`px-2.5 py-1 whitespace-nowrap ${
              openMenu === 'ctf' ? 'bg-black text-white' : 'hover:bg-[#00AAAA]'
            }`}
          >
            CTF-Tools
          </button>
          {openMenu === 'ctf' && (
            <div className="absolute left-0 top-full z-50 mt-0.5 min-w-64 border-2 border-black bg-[#FFFFFF] py-1 shadow-[4px_4px_0px_#000000]">
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onSelectModule('pipeline');
                  setOpenMenu(null);
                }}
              >
                <span>{activeModule === 'pipeline' ? '* ' : ''}Hash ID & Encoding Pipeline</span>
                <span className="opacity-70">Alt+3</span>
              </button>
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onOpenVault();
                  setOpenMenu(null);
                }}
              >
                <span>Local Case Vault (IndexedDB)</span>
                <span className="opacity-70">Alt+V</span>
              </button>
            </div>
          )}
        </div>

        {/* Load Demo Data Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle('demo')}
            aria-expanded={openMenu === 'demo'}
            className={`border border-black px-2.5 py-1 whitespace-nowrap ${
              openMenu === 'demo' ? 'bg-black text-[#FFFF55]' : 'bg-[#FFFF55] text-black hover:bg-[#00AAAA]'
            }`}
          >
            Load Demo Data
          </button>
          {openMenu === 'demo' && (
            <div className="absolute left-0 top-full z-50 mt-0.5 w-80 border-2 border-black bg-[#FFFFFF] py-1 shadow-[4px_4px_0px_#000000]">
              {DEMO_VECTORS.map((vec) => (
                <button
                  key={vec.id}
                  type="button"
                  className="block w-full border-b border-[#AAAAAA] px-3 py-2 text-left text-xs text-black last:border-b-0 hover:bg-[#0000AA] hover:text-white"
                  onClick={() => {
                    onLoadDemo(vec);
                    setOpenMenu(null);
                  }}
                >
                  <div className="font-bold">{vec.title}</div>
                  <div className="mt-0.5 text-[11px] opacity-85">{vec.description}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* About */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onOpenAbout();
          }}
          className="px-2.5 py-1 whitespace-nowrap hover:bg-[#00AAAA]"
        >
          About
        </button>
      </nav>

      <div className="hidden items-center gap-3 text-[11px] font-bold sm:flex">
        <span>WINCRYPT/88 LOCAL SUITE</span>
      </div>
    </header>
  );
};
