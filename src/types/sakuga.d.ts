import type { DOMAttributes, DetailedHTMLProps, HTMLAttributes } from "react";

export interface SakugaButtonElement extends HTMLElement {
  variant?: "primary" | "secondary";
  disabled: boolean;
  done: (holdSeconds?: number) => void;
  impact?: () => void;
}

export interface SakugaSliderElement extends HTMLElement {
  value: string;
  readonly valueAsNumber: number;
  disabled: boolean;
}

export interface SakugaToggleElement extends HTMLElement {
  checked: boolean;
  disabled: boolean;
  readonly value: string;
}

export interface SakugaProgressElement extends HTMLElement {
  value: number;
  readonly done: boolean;
  set: (n: number, instant?: boolean) => void;
  reset: () => void;
}

export interface SakugaToastElement extends HTMLElement {
  readonly open: boolean;
  show: (text?: string) => void;
  hide: () => void;
}

type CustomElementProps<T extends HTMLElement> = DetailedHTMLProps<
  HTMLAttributes<T>,
  T
> &
  DOMAttributes<T>;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-button": CustomElementProps<SakugaButtonElement> & {
        variant?: "primary" | "secondary";
        type?: "button" | "submit";
        disabled?: boolean;
        "data-full"?: "true" | "false";
      };
      "sakuga-slider": CustomElementProps<SakugaSliderElement> & {
        value?: string | number;
        min?: string | number;
        max?: string | number;
        step?: string | number;
        unit?: string;
        label?: string;
        name?: string;
        disabled?: boolean;
      };
      "sakuga-toggle": CustomElementProps<SakugaToggleElement> & {
        label?: string;
        name?: string;
        value?: string;
        checked?: boolean;
        disabled?: boolean;
      };
      "sakuga-progress": CustomElementProps<SakugaProgressElement> & {
        label?: string;
        value?: string | number;
        "done-label"?: string;
      };
      "sakuga-toast": CustomElementProps<SakugaToastElement> & {
        duration?: string | number;
        message?: string;
      };
    }
  }
}
