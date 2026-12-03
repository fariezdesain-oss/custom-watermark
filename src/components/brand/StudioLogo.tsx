import type { ReactElement } from "react";

export interface StudioBrandMarkProps {
  className?: string;
}

/**
 * Vector emblem of Watermark Studio: rounded dark-indigo squircle with
 * viewfinder brackets, 4-point sparkle, and split lavender-sakura droplet.
 */
export function StudioBrandMark({
  className = "h-10 w-10",
}: StudioBrandMarkProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[11px] border-2 border-[var(--brand-mark-border)] shadow-[2px_3px_0_var(--sk-acc)] transition-transform duration-200 group-hover:-translate-y-0.5 ${className}`}
      style={{ backgroundColor: "var(--brand-mark-bg)" }}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ws-mark-bg" x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#241E63" />
            <stop offset="100%" stopColor="#14103B" />
          </linearGradient>
          <linearGradient id="ws-mark-bracket" x1="16" y1="16" x2="86" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#D6D1FF" />
          </linearGradient>
          <linearGradient id="ws-mark-drop-l" x1="58" y1="22" x2="33" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FAF9FF" />
            <stop offset="48%" stopColor="#ACA3FF" />
            <stop offset="100%" stopColor="#685CF4" />
          </linearGradient>
          <linearGradient id="ws-mark-drop-r" x1="65" y1="45" x2="54" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFAAD9" />
            <stop offset="100%" stopColor="#FF559F" />
          </linearGradient>
          <linearGradient id="ws-mark-spark" x1="65" y1="16" x2="88" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DDD7FF" />
          </linearGradient>
        </defs>

        <rect width="100" height="100" fill="url(#ws-mark-bg)" />

        {/* Viewfinder brackets (top-left, bottom-left, bottom-right) */}
        <path
          d="M 18 39 V 25 Q 18 18 25 18 H 37"
          stroke="url(#ws-mark-bracket)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 18 63 V 77 Q 18 84 25 84 H 38"
          stroke="url(#ws-mark-bracket)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 63 84 H 77 Q 84 84 84 77 V 63"
          stroke="url(#ws-mark-bracket)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Top-right 4-point sparkle */}
        <path
          d="M 76 14 C 77.8 22 80 24.2 88 26 C 80 27.8 77.8 30 76 38 C 74.2 30 72 27.8 64 26 C 72 24.2 74.2 22 76 14 Z"
          fill="url(#ws-mark-spark)"
        />

        {/* Central split droplet - left lavender/indigo crescent */}
        <path
          d="M 50.5 18.5 C 55.6 27.2 60 34.8 63.2 41 C 51.8 48.2 48.2 62.5 44.8 80.2 C 37.2 77.4 32.5 70.4 32.5 62 C 32.5 48.4 42.6 33.4 50.5 18.5 Z"
          fill="url(#ws-mark-drop-l)"
        />

        {/* Central split droplet - right sakura petal */}
        <path
          d="M 65.8 45.6 C 68.7 51.4 70 56.8 70 62 C 70 73.2 61.2 81.6 50.2 81.6 C 52.5 66.5 56.4 53.4 65.8 45.6 Z"
          fill="url(#ws-mark-drop-r)"
        />
      </svg>
    </span>
  );
}

export interface StudioLogoProps {
  compactOnMobile?: boolean;
}

/**
 * Full Watermark Studio brand lockup (emblem + theme-adaptive wordmark + sparkle).
 */
export function StudioLogo({
  compactOnMobile = false,
}: StudioLogoProps): ReactElement {
  return (
    <span className="group inline-flex items-center gap-2.5">
      <StudioBrandMark
        className={compactOnMobile ? "h-9 w-9 sm:h-10 sm:w-10" : "h-10 w-10"}
      />
      <span className="relative inline-flex items-start pr-3">
        <span className="brand-wordmark block w-min text-[15px] leading-[0.96] font-extrabold tracking-tight sm:text-[17px]">
          Watermark Studio
        </span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="absolute -top-1 right-0 h-3 w-3"
          style={{ color: "var(--brand-sparkle-fill)" }}
        >
          <path
            d="M 12 2 C 13.5 8.2 15.8 10.5 22 12 C 15.8 13.5 13.5 15.8 12 22 C 10.5 15.8 8.2 13.5 2 12 C 8.2 10.5 10.5 8.2 12 2 Z"
            fill="currentColor"
          />
        </svg>
      </span>
    </span>
  );
}
