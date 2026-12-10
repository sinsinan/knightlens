import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

/**
 * Accessible mobile bottom sheet drawer (`lg:hidden`) for secondary controls
 * that would otherwise stack multiple rows above the chessboard.
 */
export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  open,
  onClose,
  title,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 rounded-t-xl bg-[#161311] border-t border-[#ede6d6]/[0.14] max-h-[82dvh] flex flex-col pb-safe shadow-2xl">
        <div className="flex justify-center pt-2 pb-1">
          <span
            className="w-9 h-1 rounded-full bg-[#ede6d6]/20"
            aria-hidden="true"
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pb-2.5 border-b border-[#ede6d6]/[0.08]">
          <h2 className="font-serif text-base font-medium text-[#ede6d6] truncate">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-11 h-11 -mr-2 flex items-center justify-center rounded-[6px] text-[#a89f91] hover:text-[#ede6d6] hover:bg-[#1c1815] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3 space-y-4">{children}</div>
      </div>
    </div>
  );
};
