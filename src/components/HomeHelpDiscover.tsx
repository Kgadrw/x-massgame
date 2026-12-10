"use client";

import { useEffect } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  whatsappNumber: string;
  websiteUrl: string;
  firstName?: string;
};

const iconProps = {
  viewBox: "0 0 24 24",
  width: 16,
  height: 16,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const SERVICES = [
  {
    title: "Professional Cleaning",
    detail: "Verified home & office cleaning.",
    icon: (
      <svg {...iconProps}>
        <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
        <path d="M20 3v4" />
        <path d="M22 5h-4" />
        <path d="M4 17v2" />
        <path d="M5 18H3" />
      </svg>
    ),
  },
  {
    title: "Trusted Domestic Help",
    detail: "Housekeeping, childcare & cooking.",
    icon: (
      <svg {...iconProps}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    title: "Hygiene & Care",
    detail: "Everyday household support.",
    icon: (
      <svg {...iconProps}>
        <path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z" />
        <path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97" />
      </svg>
    ),
  },
];

export function HomeHelpDiscover({
  open,
  onClose,
  whatsappNumber,
  websiteUrl,
  firstName,
}: Props) {
  const wa = whatsappNumber.replace(/\D/g, "");
  const greeting = firstName
    ? `Hi HomeHelp, I'm ${firstName}.`
    : "Hi HomeHelp!";
  const waLink = `https://wa.me/${wa}?text=${encodeURIComponent(
    `${greeting} I'd like to learn more about your services.`,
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

  if (!open) return null;

  return (
    <div className="discover-overlay festive-overlay" role="presentation" onClick={onClose}>
      <div
        className="discover-banner festive-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="discover-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="discover-close"
          onClick={onClose}
          aria-label="Close"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
            <path
              fill="currentColor"
              d="M18.3 5.7a1 1 0 0 0-1.4 0L12 10.6 7.1 5.7a1 1 0 0 0-1.4 1.4l4.9 4.9-4.9 4.9a1 1 0 1 0 1.4 1.4l4.9-4.9 4.9 4.9a1 1 0 0 0 1.4-1.4L13.4 12l4.9-4.9a1 1 0 0 0 0-1.4Z"
            />
          </svg>
        </button>

        <header className="discover-header">
          <img
            src="/homehelp-xmas.png"
            alt="HomeHelp"
            className="festive-logo"
            width={64}
            height={64}
          />
          <p className="discover-kicker">Making Everyday Living Easier</p>
          <h3 id="discover-heading" className="festive-title">
            {firstName
              ? `${firstName}, meet HomeHelp`
              : "Meet HomeHelp"}
          </h3>
          <p className="discover-lead festive-copy">
            Trusted domestic help & cleaning in Rwanda.
          </p>
        </header>

        <ul className="discover-services">
          {SERVICES.map((service) => (
            <li key={service.title}>
              <div className="discover-icon" aria-hidden>
                {service.icon}
              </div>
              <div>
                <strong>{service.title}</strong>
                <span>{service.detail}</span>
              </div>
            </li>
          ))}
        </ul>

        <div className="discover-actions">
          <a
            className="btn-festive discover-more-btn"
            href={websiteUrl}
            target="_blank"
            rel="noreferrer"
          >
            Discover more
          </a>
          <a
            className="wa-icon-btn"
            href={waLink}
            target="_blank"
            rel="noreferrer"
            aria-label="Chat on WhatsApp"
            title="Chat on WhatsApp"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path
                fill="currentColor"
                d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.91-7.01Zm-7.01 15.24h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.2 8.2 0 0 1 2.42 5.83c0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.22-.08-.39-.12-.55.12-.16.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.66.31-.22.25-.86.85-.86 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74 1.75.76 2.17.79 2.95.66.48-.08 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.17-.48-.29Z"
              />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
}
