"use client";

import { useEffect, useState } from "react";

type Props = {
  url: string;
  name: string;
  size?: number;
  compact?: boolean;
};

export function CampaignQr({ url, name, size = 180, compact = false }: Props) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QR = await import("qrcode");
        const next = await QR.toDataURL(url, {
          width: size,
          margin: 2,
          color: { dark: "#0b1c3a", light: "#ffffff" },
        });
        if (!cancelled) setDataUrl(next);
      } catch {
        if (!cancelled) setDataUrl(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore
    }
  }

  function downloadPng() {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "campaign"}-qr.png`;
    a.click();
  }

  return (
    <div className={compact ? "campaign-qr campaign-qr-compact" : "campaign-qr"}>
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={dataUrl} alt={`QR code for ${name}`} width={size} height={size} />
      ) : (
        <div className="campaign-qr-skel" style={{ width: size, height: size }} />
      )}
      <div className="campaign-qr-meta">
        <a href={url} target="_blank" rel="noreferrer" className="campaign-qr-link">
          {url.replace(/^https?:\/\//, "")}
        </a>
        <div className="campaign-qr-actions">
          <button type="button" className="btn-ghost" onClick={copyLink}>
            Copy link
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={downloadPng}
            disabled={!dataUrl}
          >
            Download QR
          </button>
        </div>
      </div>
    </div>
  );
}
