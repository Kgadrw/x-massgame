"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type WheelSegment = {
  name: string;
  segmentKey: string;
  color: string;
  isWinning: boolean;
};

type Props = {
  segments: WheelSegment[];
  spinning: boolean;
  targetIndex: number | null;
  onSpin: () => void;
  onComplete: () => void;
  disabled?: boolean;
  playsRemaining: number;
  showPlays?: boolean;
};

const SIZE = 420;
const CX = SIZE / 2;
const CY = SIZE / 2;
const FRAME_OUTER = 200;
const FRAME_INNER = 178;
const WHEEL_R = 174;
const HUB_R = 40;
/** Label band between hub and rim — keep icon+text fully inside */
const LABEL_INNER = HUB_R + 18;
const LABEL_OUTER = WHEEL_R - 14;
const CONTENT_R = (LABEL_INNER + LABEL_OUTER) / 2;
const LABEL_PX = 12;
const ICON_SCALE = LABEL_PX / 24; // match Lucide 24px icon to text size
const LABEL_GAP = 5;
const MAX_LABEL_W = LABEL_OUTER - LABEL_INNER;
const SPIN_MS = 6200;
/** Pointer sits at top (12 o'clock) */
const POINTER_ANGLE = 0;

const CARNIVAL = [
  "#7CB342",
  "#8E24AA",
  "#C62828",
  "#FB8C00",
  "#1E88E5",
  "#FDD835",
  "#43A047",
  "#3949AB",
  "#FFB300",
  "#C0CA33",
];

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  // Round to avoid SSR/client float hydration mismatches
  return {
    x: Math.round((cx + r * Math.cos(rad)) * 1000) / 1000,
    y: Math.round((cy + r * Math.sin(rad)) * 1000) / 1000,
  };
}

function wedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const large = endAngle - startAngle > 180 ? 1 : 0;
  const a = polar(cx, cy, r, startAngle);
  const b = polar(cx, cy, r, endAngle);
  return `M ${cx} ${cy} L ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y} Z`;
}

function shade(hex: string, amount: number) {
  const raw = hex.replace("#", "");
  const num = parseInt(
    raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw,
    16,
  );
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function shortPrizeLabel(name: string) {
  const map: Record<string, string> = {
    "Free Coffee": "Coffee",
    "Free Snacks": "Snacks",
    "Try Again": "Retry",
    Retry: "Retry",
  };
  return map[name] ?? name;
}

/** Approx glyph width for bold sans at LABEL_PX */
function estimateTextWidth(label: string) {
  return label.length * LABEL_PX * 0.62;
}

function easeOutExpo(t: number) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

/** Real Lucide-style icons (24×24), centered at origin */
function PrizeIcon({ segmentKey }: { segmentKey: string }) {
  const stroke = {
    fill: "none" as const,
    stroke: "#ffffff",
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  const body = (() => {
    switch (segmentKey) {
      case "free_coffee":
      case "coffee_again":
        // Lucide: Coffee
        return (
          <>
            <path d="M10 2v2" {...stroke} />
            <path d="M14 2v2" {...stroke} />
            <path d="M6 2v2" {...stroke} />
            <path d="M18 8h1a4 4 0 0 1 0 8h-1" {...stroke} />
            <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" {...stroke} />
          </>
        );
      case "free_snacks":
      case "snacks_again":
        // Lucide: Cookie
        return (
          <>
            <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" {...stroke} />
            <path d="M8.5 8.5v.01" {...stroke} />
            <path d="M16 15.5v.01" {...stroke} />
            <path d="M12 12v.01" {...stroke} />
            <path d="M11 17v.01" {...stroke} />
            <path d="M7 14v.01" {...stroke} />
          </>
        );
      case "try_again":
      case "better_luck":
        // Lucide: RefreshCw
        return (
          <>
            <path
              d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"
              {...stroke}
            />
            <path d="M21 3v5h-5" {...stroke} />
            <path
              d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
              {...stroke}
            />
            <path d="M8 16H3v5" {...stroke} />
          </>
        );
      default:
        return <circle cx="12" cy="12" r="9" {...stroke} />;
    }
  })();

  return <g transform="translate(-12 -12)">{body}</g>;
}

export function SpinWheel({
  segments,
  spinning,
  targetIndex,
  onSpin,
  onComplete,
  disabled,
  playsRemaining,
  showPlays = true,
}: Props) {
  const rotorRef = useRef<SVGGElement | null>(null);
  const rotationRef = useRef(0);
  const completedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const idleRef = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const count = Math.max(segments.length, 1);
  const slice = 360 / count;
  const bulbCount = Math.max(count * 2, 12);

  useEffect(() => {
    setMounted(true);
  }, []);

  const applyRotation = (deg: number) => {
    rotationRef.current = deg;
    if (rotorRef.current) {
      rotorRef.current.setAttribute("transform", `rotate(${deg} ${CX} ${CY})`);
    }
  };

  const slices = useMemo(() => {
    return segments.map((seg, i) => {
      const start = i * slice - slice / 2;
      const end = start + slice;
      const mid = start + slice / 2;
      const color = CARNIVAL[i % CARNIVAL.length]!;
      return {
        seg,
        start,
        end,
        mid,
        index: i,
        color,
        light: shade(color, 36),
        dark: shade(color, -28),
      };
    });
  }, [segments, slice]);

  useEffect(() => {
    applyRotation(rotationRef.current);
  }, []);

  useEffect(() => {
    if (spinning) {
      if (idleRef.current) cancelAnimationFrame(idleRef.current);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      applyRotation(rotationRef.current + dt * 4);
      idleRef.current = requestAnimationFrame(tick);
    };
    idleRef.current = requestAnimationFrame(tick);
    return () => {
      if (idleRef.current) cancelAnimationFrame(idleRef.current);
    };
  }, [spinning]);

  useEffect(() => {
    if (!spinning || targetIndex == null) return;
    completedRef.current = false;
    if (idleRef.current) cancelAnimationFrame(idleRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const startRot = rotationRef.current;
    const normalized = ((startRot % 360) + 360) % 360;
    const segmentCenter = targetIndex * slice;
    // Bring segment center under the right-side pointer
    const desired = (POINTER_ANGLE - segmentCenter + 360) % 360;
    let delta = (desired - normalized + 360) % 360;
    if (delta < 40) delta += 360;
    const totalDelta = (5 + Math.floor(Math.random() * 2)) * 360 + delta;
    const start = performance.now();

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / SPIN_MS);
      applyRotation(startRot + totalDelta * easeOutExpo(t));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spinning, targetIndex, slice, onComplete]);

  const canSpin = !disabled && !spinning && playsRemaining > 0;

  return (
    <div
      className={`wheel-stage carnival${spinning ? " is-spinning" : ""}${canSpin ? " is-ready" : ""}`}
    >
      <div className="wheel-frame carnival-frame">
        <svg className="wheel-svg carnival-svg" viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <defs>
            <linearGradient id="goldRim" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF3C4" />
              <stop offset="22%" stopColor="#F5C842" />
              <stop offset="48%" stopColor="#D4A017" />
              <stop offset="72%" stopColor="#B8860B" />
              <stop offset="100%" stopColor="#F0D060" />
            </linearGradient>
            <linearGradient id="goldRimDeep" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#E8C547" />
              <stop offset="100%" stopColor="#8B6914" />
            </linearGradient>
            <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFDE7" />
              <stop offset="55%" stopColor="#FFE082" />
              <stop offset="100%" stopColor="#FFB300" />
            </radialGradient>
            <radialGradient id="hubWhite" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F5F5F5" />
            </radialGradient>
            {slices.map(({ seg, color, light, dark }) => (
              <linearGradient
                key={`cg-${seg.segmentKey}`}
                id={`carnival-${seg.segmentKey}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={light} />
                <stop offset="55%" stopColor={color} />
                <stop offset="100%" stopColor={dark} />
              </linearGradient>
            ))}
            <clipPath id="wheelFaceClip">
              <circle cx={CX} cy={CY} r={WHEEL_R - 2} />
            </clipPath>
          </defs>

          {/* Static gold frame */}
          <circle cx={CX} cy={CY} r={FRAME_OUTER} fill="url(#goldRim)" />
          <circle cx={CX} cy={CY} r={FRAME_OUTER - 3} fill="url(#goldRimDeep)" opacity="0.35" />
          <circle cx={CX} cy={CY} r={FRAME_INNER + 2} fill="#5D4E06" opacity="0.28" />
          <circle cx={CX} cy={CY} r={FRAME_INNER} fill="#2a2108" opacity="0.15" />

          {/* Marquee bulbs + rotor only after mount to avoid hydration float drift */}
          {mounted && (
            <>
              {Array.from({ length: bulbCount }).map((_, i) => {
                const a = (i / bulbCount) * 360;
                const p = polar(CX, CY, (FRAME_OUTER + FRAME_INNER) / 2, a);
                return (
                  <g key={`bulb-${i}`}>
                    <circle cx={p.x} cy={p.y} r="5.2" fill="url(#bulbGlow)" />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="2.2"
                      fill="#FFFDE7"
                      opacity="0.95"
                    />
                  </g>
                );
              })}

              <g ref={rotorRef} clipPath="url(#wheelFaceClip)">
                {slices.map(({ seg, start, end }) => (
                  <path
                    key={seg.segmentKey}
                    d={wedgePath(CX, CY, WHEEL_R, start, end)}
                    fill={`url(#carnival-${seg.segmentKey})`}
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1.2"
                  />
                ))}

                {slices.map(({ seg, mid }) => {
                  const label = shortPrizeLabel(seg.name);
                  const textW = Math.min(
                    estimateTextWidth(label),
                    MAX_LABEL_W - LABEL_PX - LABEL_GAP,
                  );
                  const totalW = LABEL_PX + LABEL_GAP + textW;
                  const startX = -totalW / 2;
                  return (
                    <g
                      key={`label-${seg.segmentKey}`}
                      transform={`rotate(${mid} ${CX} ${CY}) translate(${CX} ${CY - CONTENT_R}) rotate(-90)`}
                    >
                      <g
                        transform={`translate(${startX + LABEL_PX / 2} 0) scale(${ICON_SCALE})`}
                      >
                        <PrizeIcon segmentKey={seg.segmentKey} />
                      </g>
                      <text
                        x={startX + LABEL_PX + LABEL_GAP}
                        y={0}
                        textAnchor="start"
                        dominantBaseline="middle"
                        className="wheel-svg-label"
                        fill="#ffffff"
                        fontSize={LABEL_PX}
                        textLength={textW}
                        lengthAdjust="spacingAndGlyphs"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </g>
            </>
          )}

          {/* Fixed center hub */}
          <circle cx={CX} cy={CY} r={HUB_R + 4} fill="url(#goldRim)" />
          <circle cx={CX} cy={CY} r={HUB_R} fill="url(#hubWhite)" />

        </svg>

        {/* Top pointer — CSS-centered on the wheel rim */}
        <div className="wheel-pointer-top" aria-hidden>
          <svg viewBox="0 0 40 44" width="34" height="38">
            <defs>
              <linearGradient id="pointerGoldCss" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFF3C4" />
                <stop offset="45%" stopColor="#F5C842" />
                <stop offset="100%" stopColor="#A67C00" />
              </linearGradient>
            </defs>
            <polygon
              points="4,2 36,2 20,40"
              fill="url(#pointerGoldCss)"
              stroke="#8B6914"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon points="12,4 28,4 20,24" fill="#FFF8E1" opacity="0.5" />
          </svg>
        </div>

        <button
          type="button"
          className="spin-hub"
          onClick={onSpin}
          disabled={spinning}
          aria-label="Spin the wheel"
        />
      </div>

      <button
        type="button"
        className="spin-cta"
        onClick={onSpin}
        disabled={spinning}
      >
        {spinning ? "Spinning..." : "SPIN"}
      </button>

      {showPlays ? (
        <p className="plays-left">
          {playsRemaining > 0
            ? `${playsRemaining} of 2 spins remaining today`
            : "Come back tomorrow for another chance"}
        </p>
      ) : null}
    </div>
  );
}
