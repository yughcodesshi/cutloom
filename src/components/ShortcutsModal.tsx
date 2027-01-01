import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const GROUPS = [
  {
    title: 'Playback',
    items: [
      ['Play / Pause', 'Space'],
      ['Step backward / forward 1 frame', '← / →'],
      ['Jump to start / end', 'Home / End'],
    ],
  },
  {
    title: 'Timeline editing',
    items: [
      ['Split selected clip at playhead', 'S'],
      ['Delete selected clip(s)', 'Delete'],
      ['Duplicate selected clip', 'Ctrl + D'],
      ['Copy / Paste selection at playhead', 'Ctrl + C / V'],
      ['Toggle magnetic snapping', 'N'],
      ['Undo / Redo', 'Ctrl + Z / Shift + Z'],
    ],
  },
  {
    title: 'Workspace',
    items: [
      ['Open keyboard shortcuts', '?'],
      ['Close open dialog', 'Esc'],
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="modal-enter flex w-full max-w-[440px] flex-col overflow-hidden rounded-xl border border-white/[0.12] bg-[#161618] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
      >
        <div className="flex h-12 items-center justify-between border-b border-white/[0.08] px-4">
          <h2 id="shortcuts-title" className="text-[14px] font-medium text-[#ededef]">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#ededef]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-4">
          {GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-1.5">
              <div className="text-[11px] font-medium text-[#8a8a93]">
                {group.title}
              </div>
              <div className="flex flex-col divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#1a1a1d]">
                {group.items.map(([label, keys]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between px-3 py-2 text-[12px]"
                  >
                    <span className="text-[#d4d4d8]">{label}</span>
                    <kbd className="rounded border border-white/[0.12] bg-[#111113] px-1.5 py-0.5 font-mono text-[10px] text-[#ededef]">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
