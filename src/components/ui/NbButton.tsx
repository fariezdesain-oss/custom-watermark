import React from "react";
import Link, { type LinkProps } from "next/link";

export type NbButtonVariant =
  | "primary"
  | "blue"
  | "green"
  | "pink"
  | "purple"
  | "orange"
  | "white"
  | "ghost"
  | "danger";

export type NbButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASS: Record<NbButtonVariant, string> = {
  primary: "nb-btn--primary",
  blue: "nb-btn--blue",
  green: "nb-btn--green",
  pink: "nb-btn--pink",
  purple: "nb-btn--purple",
  orange: "nb-btn--orange",
  white: "nb-btn--white",
  ghost: "nb-btn--ghost",
  danger: "nb-btn--danger cw-danger-btn",
};

const SIZE_CLASS: Record<NbButtonSize, string> = {
  sm: "nb-btn--sm",
  md: "",
  lg: "nb-btn--lg",
};

export function getNbButtonClassName(
  variant: NbButtonVariant = "primary",
  size: NbButtonSize = "md",
  className = ""
): string {
  return ["nb-btn", VARIANT_CLASS[variant], SIZE_CLASS[size], className]
    .filter(Boolean)
    .join(" ");
}

export interface NbButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: NbButtonVariant;
  size?: NbButtonSize;
}

export function NbButton({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  children,
  ...props
}: NbButtonProps) {
  return (
    <button
      type={type}
      className={getNbButtonClassName(variant, size, className)}
      {...props}
    >
      {children}
    </button>
  );
}

export interface NbLinkButtonProps extends LinkProps {
  variant?: NbButtonVariant;
  size?: NbButtonSize;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
  "aria-disabled"?: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

export function NbLinkButton({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: NbLinkButtonProps) {
  return (
    <Link className={getNbButtonClassName(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}

