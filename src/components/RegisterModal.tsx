"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { RegistrationForm } from "./RegistrationForm";

type ParticipantStatus = {
  firstName: string;
  playsRemaining: number;
  maxPlaysPerDay: number;
  fullName: string;
};

type Props = {
  open: boolean;
  locationSlug: string;
  headline?: string;
  onSuccess: (participant: ParticipantStatus) => void;
  onClose?: () => void;
};

export function RegisterModal({
  open,
  locationSlug,
  headline = "Spin The Wheel",
  onSuccess,
  onClose,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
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
      className="register-overlay festive-overlay"
      id="register"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="register-modal festive-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="register-title" className="festive-title">
          {headline}
        </h2>
        <p className="festive-copy">
          Submit your details and play the game
        </p>
        <RegistrationForm
          locationSlug={locationSlug}
          onSuccess={onSuccess}
        />
      </div>
    </div>,
    document.body,
  );
}
