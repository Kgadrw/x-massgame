"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { track } from "@/lib/analytics";

type Ad = {
  src: string;
  alt: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  websiteUrl?: string;
  whatsappNumber?: string;
  ad?: Ad;
};

const DEFAULT_AD: Ad = {
  src: "/ads1.png",
  alt: "HomeHelp — Need a nanny, cleaner, babysitter or chef? Reach out now.",
};

export function AdModal({
  open,
  onClose,
  websiteUrl = "https://homehelp.rw",
  whatsappNumber = "+250790533144",
  ad = DEFAULT_AD,
}: Props) {
  const wa = whatsappNumber.replace(/\D/g, "");
  const href =
    websiteUrl ||
    `https://wa.me/${wa}?text=${encodeURIComponent(
      "Hi HomeHelp, I'd like to learn more about your services.",
    )}`;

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
    <div className="ad-overlay festive-overlay" role="presentation" onClick={onClose}>
      <div
        className="ad-modal festive-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ad-title"
        onClick={(e) => e.stopPropagation()}
      >
        <a
          className="ad-poster"
          href={href}
          target="_blank"
          rel="noreferrer"
          onClick={onClose}
          aria-labelledby="ad-title"
        >
          <span id="ad-title" className="sr-only">
            HomeHelp offer
          </span>
          <img src={ad.src} alt={ad.alt} width={720} height={1280} />
        </a>
        <div className="ad-actions-row">
          <a
            className="btn-festive ad-cta"
            href={href}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              track(websiteUrl ? "website_click" : "whatsapp_click", {
                source: "ad",
              });
              onClose();
            }}
          >
            Reach out
          </a>
          <button
            type="button"
            className="btn-festive-ghost ad-skip"
            onClick={onClose}
          >
            Continue
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
