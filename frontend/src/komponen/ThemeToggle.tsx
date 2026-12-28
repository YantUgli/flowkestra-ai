"use client";

import { useId } from "react";
import { useAppState } from "./AppContext";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useAppState();
  const maskId = useId();
  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = event.clientX > 0 ? event.clientX : rect.left + rect.width / 2;
        const y = event.clientY > 0 ? event.clientY : rect.top + rect.height / 2;
        toggleTheme({ x, y });
      }}
      aria-pressed={isDark}
      aria-label={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
      title={isDark ? "Mode gelap aktif (klik untuk terang)" : "Mode terang aktif (klik untuk gelap)"}
      className="fk-interactive fk-theme-btn relative inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)]"
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        aria-hidden="true"
        className="overflow-visible"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            <circle
              cx="12"
              cy="12"
              r="7.2"
              fill="black"
              className="fk-moon-cutout"
              data-dark={isDark ? "true" : "false"}
            />
          </mask>
        </defs>

        {/* Sun core that seamlessly morphs into crescent moon */}
        <circle
          cx="12"
          cy="12"
          r="5"
          fill="currentColor"
          mask={`url(#${maskId})`}
          className="fk-sun-core"
          data-dark={isDark ? "true" : "false"}
        />

        {/* 8 radial sun rays that contract & spin as crescent forms */}
        <g
          className="fk-sun-rays"
          data-dark={isDark ? "true" : "false"}
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        >
          {RAY_ANGLES.map((angle) => (
            <line
              key={angle}
              x1="12"
              y1="2.2"
              x2="12"
              y2="4.1"
              transform={`rotate(${angle} 12 12)`}
            />
          ))}
        </g>

        {/* Accent night stars emerging in moon state */}
        <g className="fk-moon-stars" data-dark={isDark ? "true" : "false"}>
          <path
            d="M18.6 4.2l.45 1.15 1.15.45-1.15.45-.45 1.15-.45-1.15-1.15-.45 1.15-.45.45-1.15z"
            fill="currentColor"
          />
          <circle cx="20.2" cy="10.4" r="0.85" fill="currentColor" />
        </g>
      </svg>
    </button>
  );
}
