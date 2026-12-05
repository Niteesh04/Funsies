import React, { useState } from 'react';
import { type SavedForensicCase } from '../core/localDb';

interface LocalVaultModalProps {
  open: boolean;
  cases: SavedForensicCase[];
  currentModule: string;
  currentPayload: string;
  onClose: () => void;
  onSaveCase: (title: string, notes: string) => Promise<void>;
  onLoadCase: (c: SavedForensicCase) => void;
  onDeleteCase: (id: string) => Promise<void>;
}

export const LocalVaultModal: React.FC<LocalVaultModalProps> = ({
  open,
  cases,
  currentModule,
  currentPayload,
  onClose,
  onSaveCase,
  onLoadCase,
  onDeleteCase,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSaveCase(title.trim(), notes.trim());
      setTitle('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col border-4 border-black bg-[#AAAAAA] p-1 shadow-[8px_8px_0px_#000000]">
        <div className="flex items-center justify-between border-2 border-black bg-[#00AAAA] px-3 py-1.5 text-black">
          <h2 id="vault-modal-title" className="text-sm font-bold">
            LOCAL CASE VAULT (OFFLINE INDEXEDDB — NO LOGIN REQUIRED)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Local Case Vault"
            className="border-2 border-black bg-[#AAAAAA] px-2 py-0.5 text-xs font-bold hover:bg-[#FFFF55]"
          >
            X
          </button>
        </div>

        <div className="mt-1 flex-1 overflow-auto border-2 border-black bg-[#FFFFFF] p-4 text-xs text-black">
          <form onSubmit={handleSave} className="border-2 border-black bg-[#AAAAAA]/40 p-3">
            <div className="mb-2 font-bold">SAVE CURRENT WORKSPACE BUFFER ({currentModule.toUpperCase()})</div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="vault-title" className="mb-1 block font-bold">
                  Case Title
                </label>
                <input
                  id="vault-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. CTF Challenge #4 XOR"
                  className="win-input w-full"
                  required
                />
              </div>
              <div>
                <label htmlFor="vault-notes" className="mb-1 block font-bold">
                  Analyst Notes
                </label>
                <input
                  id="vault-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional key or observation"
                  className="win-input w-full"
                />
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-[11px]">
                Buffer Preview: {currentPayload ? currentPayload.slice(0, 48) : '(empty)'}
              </span>
              <button type="submit" disabled={saving || !title.trim()} className="win-btn-primary">
                {saving ? 'Saving...' : 'Save to Local DB'}
              </button>
            </div>
          </form>

          <div className="mt-4">
            <div className="mb-2 font-bold">STORED LOCAL CASES ({cases.length})</div>
            {cases.length === 0 ? (
              <div className="border-2 border-dashed border-black p-4 text-center">
                No saved cases in local IndexedDB yet. Save your active buffer above.
              </div>
            ) : (
              <div className="space-y-2">
                {cases.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-2 border-2 border-black bg-[#FFFFFF] p-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">
                        {c.title} <span className="bg-[#FFFF55] px-1">[{c.module}]</span>
                      </div>
                      {c.notes && <div className="mt-0.5 text-[11px]">{c.notes}</div>}
                      <div className="mt-1 truncate font-mono text-[11px] text-[#555555]">
                        {c.payload.slice(0, 80)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadCase(c);
                          onClose();
                        }}
                        className="win-btn"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.title}`}
                        onClick={() => onDeleteCase(c.id)}
                        className="border-2 border-black bg-[#FF5555] px-2.5 py-1 font-bold text-black hover:bg-[#AA0000] hover:text-white"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
