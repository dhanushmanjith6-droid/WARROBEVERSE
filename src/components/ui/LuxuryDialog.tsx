"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface LuxuryDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Native HTML <dialog> modal following Modern Web Guidance:
 * - Uses .showModal() for automatic focus trapping & inert background
 * - Supports Escape key, light-dismiss backdrop click (closedby="any" + fallback),
 *   and pure-CSS overscroll-behavior: contain scroll isolation
 */
export function LuxuryDialog({
  open,
  onClose,
  title,
  subtitle,
  children,
}: LuxuryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        // Fallback light-dismiss for browsers without native closedby="any"
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="wv-dialog w-full"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-black/10 bg-[#F4EFE8] px-6 py-4">
          <div>
            <h2 id={titleId} className="font-editorial text-2xl font-semibold text-[#0B0A0C]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#5E5866]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-black/15 bg-white text-[#0B0A0C] transition hover:bg-[#0B0A0C] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </dialog>
  );
}
