"use client";

const FLAKES = [
  { left: "4%", delay: "0s", duration: "11s", size: "3px", opacity: 0.55 },
  { left: "12%", delay: "2.1s", duration: "14s", size: "5px", opacity: 0.75 },
  { left: "19%", delay: "5.4s", duration: "12s", size: "2px", opacity: 0.4 },
  { left: "27%", delay: "1.2s", duration: "15s", size: "4px", opacity: 0.65 },
  { left: "35%", delay: "7s", duration: "13s", size: "3px", opacity: 0.5 },
  { left: "43%", delay: "0.6s", duration: "16s", size: "6px", opacity: 0.8 },
  { left: "51%", delay: "3.8s", duration: "11s", size: "2px", opacity: 0.45 },
  { left: "58%", delay: "6.2s", duration: "14s", size: "4px", opacity: 0.7 },
  { left: "66%", delay: "1.9s", duration: "12s", size: "3px", opacity: 0.55 },
  { left: "74%", delay: "4.5s", duration: "15s", size: "5px", opacity: 0.72 },
  { left: "82%", delay: "8.1s", duration: "13s", size: "2px", opacity: 0.4 },
  { left: "89%", delay: "2.7s", duration: "16s", size: "4px", opacity: 0.68 },
  { left: "95%", delay: "5.9s", duration: "12s", size: "3px", opacity: 0.5 },
  { left: "8%", delay: "9s", duration: "17s", size: "5px", opacity: 0.6 },
  { left: "48%", delay: "10.2s", duration: "14s", size: "3px", opacity: 0.48 },
  { left: "71%", delay: "0.3s", duration: "18s", size: "6px", opacity: 0.78 },
];

export function Snowfall() {
  return (
    <div className="snowfall" aria-hidden>
      {FLAKES.map((flake, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        />
      ))}
    </div>
  );
}
