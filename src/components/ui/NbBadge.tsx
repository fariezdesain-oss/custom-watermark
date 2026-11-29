import React from "react";

export type NbBadgeVariant =
  | "yellow"
  | "blue"
  | "green"
  | "pink"
  | "purple"
  | "orange"
  | "neutral";

const BADGE_CLASS: Record<NbBadgeVariant, string> = {
  yellow: "",
  blue: "nb-badge--blue",
  green: "nb-badge--green",
  pink: "nb-badge--pink",
  purple: "nb-badge--purple",
  orange: "nb-badge--orange",
  neutral: "nb-badge--neutral",
};

export interface NbBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: NbBadgeVariant;
}

export function NbBadge({
  variant = "yellow",
  className = "",
  children,
  ...props
}: NbBadgeProps) {
  return (
    <span
      className={["nb-badge", BADGE_CLASS[variant], className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </span>
  );
}

