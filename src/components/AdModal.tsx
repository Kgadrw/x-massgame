"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { track } from "@/lib/analytics";

export type AdCreative = {
  src: string;
  alt: string;
  linkUrl?: string | null;
  ctaLabel?: string;
  title?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  websiteUrl?: string;
  whatsappNumber?: string;
  ad?: AdCreative | null;
};

const DEFAULT_AD: AdCreative = {
  src: "/ads1.png",
  alt: "HomeHelp — Need a nanny, cleaner, babysitter or chef? Reach out now.",
  ctaLabel: "Reach out",
};

export function AdModal({
  open,
  onClose,
  websiteUrl = "https://homehelp.rw",
  whatsappNumber = "+250790533144",
  ad,
}: Props) {
  const creative = ad ?? DEFAULT_AD;
  const wa = whatsappNumber.replace(/\D/g, "");
  const href =
    creative.linkUrl ||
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
            {creative.title || "Offer"}
          </span>
          <img
            src={creative.src}
            alt={creative.alt}
            width={720}
            height={1280}
            loading="eager"
            decoding="async"
            onError={(e) => {
              const el = e.currentTarget;
              el.style.minHeight = "180px";
              el.alt = `Could not load image: ${creative.src}`;
            }}
          />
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
            {creative.ctaLabel || "Reach out"}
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
