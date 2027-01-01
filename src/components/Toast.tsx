import { Check, Info } from 'lucide-react';

interface ToastProps {
  message: string | null;
  tone?: 'neutral' | 'accent';
}

export function Toast({ message, tone = 'neutral' }: ToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 modal-enter"
    >
      <div className="flex items-center gap-2 rounded-lg border border-white/12 bg-[#1e1e22] px-3 py-1.5 text-[12px] font-medium text-[#ededef] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        {tone === 'accent' ? (
          <Check className="h-3.5 w-3.5 text-[#ef5b3a]" strokeWidth={2} />
        ) : (
          <Info className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.75} />
        )}
        <span>{message}</span>
      </div>
    </div>
  );
}
