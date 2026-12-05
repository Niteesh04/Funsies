import React, { useEffect } from 'react';

interface WinModalProps {
  open: boolean;
  title: string;
  variant?: 'error' | 'info' | 'demo';
  onClose: () => void;
  children: React.ReactNode;
}

export const WinModal: React.FC<WinModalProps> = ({
  open,
  title,
  variant = 'info',
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const headerBg = variant === 'error' ? 'bg-[#AA0000] text-white' : 'bg-[#00AAAA] text-black';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-modal-title"
    >
      <div className="w-full max-w-xl border-4 border-black bg-[#AAAAAA] p-1 shadow-[8px_8px_0px_#000000]">
        <div className={`flex items-center justify-between border-2 border-black px-3 py-1.5 ${headerBg}`}>
          <span id="win-modal-title" className="text-sm font-bold">
            {variant === 'error' ? '[!] SYSTEM ALERT — ' : ''}
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="border-2 border-black bg-[#AAAAAA] px-2 py-0.5 text-xs font-bold text-black hover:bg-[#FFFF55]"
          >
            X
          </button>
        </div>
        <div className="mt-1 border-2 border-black bg-[#FFFFFF] p-4 text-sm text-black">
          {children}
          <div className="mt-4 flex justify-end border-t-2 border-black pt-3">
            <button type="button" onClick={onClose} className="win-btn">
              OK [Esc]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
