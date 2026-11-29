import React from "react";

export type NbCardTint = "none" | "green" | "blue" | "pink" | "purple" | "orange";
export type NbCardHeadTone = "green" | "yellow" | "blue" | "pink" | "purple" | "orange";

const TINT_CLASS: Record<NbCardTint, string> = {
  none: "",
  green: "cw-tint-green",
  blue: "cw-tint-blue",
  pink: "cw-tint-pink",
  purple: "cw-tint-purple",
  orange: "cw-tint-orange",
};

const HEAD_TONE_CLASS: Record<NbCardHeadTone, string> = {
  green: "nb-card__head--green",
  yellow: "nb-card__head--yellow",
  blue: "nb-card__head--blue",
  pink: "nb-card__head--pink",
  purple: "nb-card__head--purple",
  orange: "nb-card__head--orange",
};

export interface NbCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: "article" | "section" | "div" | "aside";
  tint?: NbCardTint;
}

export function NbCard({
  as = "section",
  tint = "none",
  className = "",
  children,
  ...props
}: NbCardProps) {
  const Tag = as;
  const classes = ["nb-card", TINT_CLASS[tint], className].filter(Boolean).join(" ");
  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  );
}

export interface NbCardHeadProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: NbCardHeadTone;
}

export function NbCardHead({
  tone = "green",
  className = "",
  children,
  ...props
}: NbCardHeadProps) {
  const classes = ["nb-card__head", HEAD_TONE_CLASS[tone], className]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}

