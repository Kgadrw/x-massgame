"use client";

import { useEffect } from "react";
import confetti from "canvas-confetti";
import { track } from "@/lib/analytics";

type Prize = {
  name: string;
  description: string;
  claimInstructions: string | null;
};

type Props = {
  won: boolean;
  firstName: string;
  prize: Prize | null;
  whatsappNumber: string;
  websiteUrl?: string;
  logoUrl?: string;
  playsRemaining: number;
  onPlayAgain: () => void;
  onClose?: () => void;
};

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden>
      <path
        fill="currentColor"
        d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.91-7.01Zm-7.01 15.24h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.2 8.2 0 0 1 2.42 5.83c0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.22-.08-.39-.12-.55.12-.16.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.66.31-.22.25-.86.85-.86 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74 1.75.76 2.17.79 2.95.66.48-.08 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.17-.48-.29Z"
      />
    </svg>
  );
}

export function ResultScreen({
  won,
  firstName,
  prize,
  whatsappNumber,
  websiteUrl = "https://homehelp.rw",
  logoUrl = "/homehelp-xmas.png",
  playsRemaining,
  onPlayAgain,
  onClose,
}: Props) {
  useEffect(() => {
    if (!won) return;
    const end = Date.now() + 2200;
    const frame = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 58,
        origin: { x: 0, y: 0.65 },
        colors: ["#C41E3A", "#F5C842", "#FFFFFF", "#1B5E3B"],
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 58,
        origin: { x: 1, y: 0.65 },
        colors: ["#E8C547", "#C41E3A", "#FFFFFF", "#2E7D4F"],
      });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  }, [won]);

  useEffect(() => {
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
  }, [onClose]);

  const wa = whatsappNumber.replace(/\D/g, "");
  const claimLink = `https://wa.me/${wa}?text=${encodeURIComponent(
    `Hi HomeHelp! I won "${prize?.name ?? "a prize"}" on Spin & Win. My name is ${firstName}.`,
  )}`;
  const learnLink = `https://wa.me/${wa}?text=${encodeURIComponent(
    `Hi HomeHelp, I'm ${firstName}. I'd like to learn more about your services.`,
  )}`;

  const titleId = won ? "congrats-title" : "thanks-title";

  return (
    <div
      className="congrats-overlay festive-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`congrats-modal festive-panel${won ? "" : " thanks-modal"}`}
      >
        <button
          type="button"
          className="congrats-close"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>

        <header className="congrats-header">
          <img
            src={logoUrl}
            alt="HomeHelp"
            className="festive-logo"
            width={72}
            height={72}
          />

          {won && prize ? (
            <>
              <h2 id={titleId} className="festive-script">
                Congratulations!
              </h2>
              <p className="festive-win-line">
                You won <strong>{prize.name}</strong>
              </p>
              {(prize.claimInstructions || prize.description) && (
                <p className="festive-copy">
                  {prize.claimInstructions || prize.description}
                </p>
              )}
            </>
          ) : (
            <>
              <h2 id={titleId} className="festive-title">
                Thanks for playing
              </h2>
              <p className="festive-copy">
                Better luck on your next spin, {firstName}.
              </p>
            </>
          )}
        </header>

        <div className="discover-homehelp-row">
          <a
            className="thanks-brand-msg discover-homehelp"
            href={websiteUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => track("website_click", { source: "result" })}
          >
            Discover more
          </a>
          <a
            className="wa-icon-btn"
            href={learnLink}
            target="_blank"
            rel="noreferrer"
            aria-label="Chat on WhatsApp"
            title="Chat on WhatsApp"
            onClick={() => track("whatsapp_click", { source: "result" })}
          >
            <WhatsAppIcon />
          </a>
        </div>

        <div
          className={`result-actions discover-actions${won && prize ? " result-actions-row" : ""}`}
        >
          {won && prize ? (
            <>
              <a
                className="btn-festive"
                href={claimLink}
                target="_blank"
                rel="noreferrer"
                onClick={() => track("whatsapp_click", { source: "claim" })}
              >
                Claim WhatsApp
              </a>
              {playsRemaining > 0 ? (
                <button
                  type="button"
                  className="btn-festive-ghost"
                  onClick={onPlayAgain}
                >
                  Spin again
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-festive-ghost"
                  onClick={onClose}
                >
                  Got it
                </button>
              )}
            </>
          ) : (
            <>
              {playsRemaining > 0 ? (
                <button
                  type="button"
                  className="btn-festive"
                  onClick={onPlayAgain}
                >
                  Try again ({playsRemaining} left)
                </button>
              ) : (
                <a
                  className="btn-festive"
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Discover more
                </a>
              )}
              {playsRemaining > 0 && (
                <a
                  className="btn-festive-ghost"
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Discover more
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
