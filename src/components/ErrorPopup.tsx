import { AlertCircle, X } from 'lucide-react';
import { useEffect } from 'react';

interface ErrorPopupProps {
  open: boolean;
  title?: string;
  message: string | null;
  onClose: () => void;
}

export function ErrorPopup({
  open,
  title = 'Unable to Complete Request',
  message,
  onClose,
}: ErrorPopupProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !message) return null;

  const sanitizeForDisplay = (raw: string): string => {
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (
      !trimmed ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[') ||
      trimmed.startsWith('<') ||
      lower.includes('{"error"') ||
      lower.includes('got status:') ||
      lower.includes('syntaxerror') ||
      lower.includes('typeerror') ||
      lower.includes('unexpected token') ||
      lower.includes('websocket')
    ) {
      return 'Something went wrong while processing your request. Please try again.';
    }
    return trimmed;
  };

  const displayMessage = sanitizeForDisplay(message);

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="error-popup-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 flex items-start justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="error-popup-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                {title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Please review the details below.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close error dialog"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-sm text-slate-700 leading-relaxed break-words">{displayMessage}</p>
        </div>

        <div className="px-5 py-4 sm:px-6 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
