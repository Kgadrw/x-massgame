"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  onClose: () => void;
  onEnterDetails: () => void;
};

export function UnlockPromptModal({ open, onClose, onEnterDetails }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="unlock-overlay festive-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="unlock-modal festive-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unlock-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="unlock-title" className="festive-title">
          Register to unlock SPIN
        </h2>
        <p className="festive-copy">
          Enter your details to unlock the spin.
        </p>
        <div className="ad-actions-row">
          <button
            type="button"
            className="btn-festive"
            onClick={onEnterDetails}
          >
            Enter details
          </button>
          <button
            type="button"
            className="btn-festive-ghost"
            onClick={onClose}
          >
            Not now
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
