"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  onContinue: () => void;
  firstName?: string;
};

export function HowToPlay({ open, onContinue, firstName }: Props) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="howto-overlay"
      role="presentation"
      onClick={onContinue}
    >
      <div
        className="howto-panel festive-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="howto-title"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src="/homehelp-xmas.png"
          alt="HomeHelp"
          className="festive-logo"
          width={72}
          height={72}
        />
        <h2 id="howto-title" className="festive-title">
          How To Play
        </h2>
        <p className="festive-copy">
          {firstName ? `Hi ${firstName}. ` : ""}
          Tap <strong>SPIN</strong> on the next screen to spin the wheel and
          win. Let&apos;s play!
        </p>
        <button type="button" className="btn-festive" onClick={onContinue}>
          SPIN
        </button>
      </div>
    </div>,
    document.body,
  );
}
