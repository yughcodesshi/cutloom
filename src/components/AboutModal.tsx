import { Download, ShieldCheck, X } from 'lucide-react';
import { CutloomMark } from './Logo';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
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
        aria-labelledby="about-title"
        className="modal-enter flex w-full max-w-[440px] flex-col overflow-hidden rounded-xl border border-white/[0.12] bg-[#161618] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
      >
        <div className="flex h-12 items-center justify-between border-b border-white/[0.08] px-4">
          <h2 id="about-title" className="text-[14px] font-medium text-[#ededef]">
            About Cutloom
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#ededef]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3.5">
            <CutloomMark size={48} />
            <div>
              <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#ededef]">
                Cutloom
              </div>
              <div className="text-[12px] text-[#a1a1aa]">
                Open-source video editor · v1.0.0 · MIT License
              </div>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-[#a1a1aa]">
            A local-first non-linear editor for reels, cuts, captions, and sound design. Everything runs directly in your browser using Canvas 2D, the Web Audio API, and MediaRecorder—with no accounts, watermarks, or cloud uploads.
          </p>

          <div className="flex items-start gap-2.5 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4cc38a]" strokeWidth={1.6} />
            <div className="text-[12px] leading-relaxed text-[#a1a1aa]">
              <strong className="font-medium text-[#ededef]">Private by design.</strong>{' '}
              Imported media never leaves your machine. Project timelines auto-save in local browser storage and export cleanly as open JSON.
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-medium text-[#8a8a93]">Brand kit</span>
            <div className="grid grid-cols-2 gap-2">
              <a
                href="./logo-mark.svg"
                download="cutloom-mark.svg"
                className="flex h-8 items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[12px] font-medium text-[#ededef] hover:bg-[#242428]"
              >
                <Download className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
                <span>Mark SVG</span>
              </a>
              <a
                href="./logo-wordmark.svg"
                download="cutloom-wordmark.svg"
                className="flex h-8 items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[12px] font-medium text-[#ededef] hover:bg-[#242428]"
              >
                <Download className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
                <span>Wordmark SVG</span>
              </a>
            </div>
          </div>

          <div className="flex justify-end border-t border-white/[0.06] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded-lg bg-[#ededef] px-4 text-[12px] font-medium text-[#0d0d0e] hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
