import { useId, type ReactElement } from "react";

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
  const uid = useId().replace(/:/g, "");
  const bgId = `ws-mark-bg-${uid}`;
  const bracketId = `ws-mark-bracket-${uid}`;
  const dropLId = `ws-mark-drop-l-${uid}`;
  const dropRId = `ws-mark-drop-r-${uid}`;
  const sparkId = `ws-mark-spark-${uid}`;

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex aspect-square shrink-0 grow-0 items-center justify-center overflow-hidden rounded-[11px] border-2 border-[var(--brand-mark-border)] shadow-[2px_3px_0_var(--sk-acc)] transition-transform duration-200 group-hover:-translate-y-0.5 ${className}`}
      style={{ backgroundColor: "var(--brand-mark-bg)" }}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid meet"
        fill="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#241E63" />
            <stop offset="100%" stopColor="#14103B" />
          </linearGradient>
          <linearGradient id={bracketId} x1="16" y1="16" x2="86" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#D6D1FF" />
          </linearGradient>
          <linearGradient id={dropLId} x1="56" y1="22" x2="30" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FAF9FF" />
            <stop offset="48%" stopColor="#ACA3FF" />
            <stop offset="100%" stopColor="#685CF4" />
          </linearGradient>
          <linearGradient id={dropRId} x1="66" y1="47" x2="54" y2="81" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFAAD9" />
            <stop offset="100%" stopColor="#FF559F" />
          </linearGradient>
          <linearGradient id={sparkId} x1="66" y1="14" x2="88" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DDD7FF" />
          </linearGradient>
        </defs>

        <rect width="100" height="100" fill={`url(#${bgId})`} />

        {/* Viewfinder brackets (top-left, bottom-left, bottom-right) */}
        <path
          d="M 16 37 V 23 Q 16 16 23 16 H 35"
          stroke={`url(#${bracketId})`}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 16 63 V 77 Q 16 84 23 84 H 37"
          stroke={`url(#${bracketId})`}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 63 84 H 77 Q 84 84 84 77 V 63"
          stroke={`url(#${bracketId})`}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Top-right 4-point sparkle */}
        <path
          d="M 77.5 14 C 79.1 21.4 81.1 23.4 88.5 25 C 81.1 26.6 79.1 28.6 77.5 36 C 75.9 28.6 73.9 26.6 66.5 25 C 73.9 23.4 75.9 21.4 77.5 14 Z"
          fill={`url(#${sparkId})`}
        />

        {/* Balanced split droplet - left lavender/indigo crescent */}
        <path
          d="M 50 21 C 55.5 29 60.5 36.5 63.5 42.5 C 51 50.5 46.8 64.5 44.5 80.5 C 34.2 78.2 28 70.2 28 60 C 28 46.8 40.5 33.2 50 21 Z"
          fill={`url(#${dropLId})`}
        />

        {/* Balanced split droplet - right sakura petal */}
        <path
          d="M 66.5 47.2 C 70 53 72 56.8 72 60.5 C 72 72.5 62.5 81 50.5 81 C 52.8 66.5 56.8 54.5 66.5 47.2 Z"
          fill={`url(#${dropRId})`}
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
