"use client";

import "@/types/sakuga";
import { useEffect, useId, useRef } from "react";
import type { SakugaSliderElement } from "@/types/sakuga";

export interface SakugaSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  onValueInput?: (value: number) => void;
  onValueChange?: (value: number) => void;
}

/**
 * React wrapper for `<sakuga-slider>` from `/slider.js`, forwarding native `input` and `change` events.
 */
export function SakugaSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "%",
  name,
  disabled = false,
  className = "",
  onValueInput,
  onValueChange,
}: SakugaSliderProps) {
  const sliderRef = useRef<SakugaSliderElement | null>(null);
  const labelId = useId();
  const inputCbRef = useRef(onValueInput);
  const changeCbRef = useRef(onValueChange);

  useEffect(() => {
    inputCbRef.current = onValueInput;
  }, [onValueInput]);

  useEffect(() => {
    changeCbRef.current = onValueChange;
  }, [onValueChange]);

  useEffect(() => {
    const el = sliderRef.current;
    if (!el) return;

    const handleInput = () => {
      const nextValue = Number(el.value);
      if (Number.isFinite(nextValue)) {
        inputCbRef.current?.(nextValue);
      }
    };

    const handleChange = () => {
      const nextValue = Number(el.value);
      if (Number.isFinite(nextValue)) {
        changeCbRef.current?.(nextValue);
      }
    };

    el.addEventListener("input", handleInput);
    el.addEventListener("change", handleChange);
    return () => {
      el.removeEventListener("input", handleInput);
      el.removeEventListener("change", handleChange);
    };
  }, []);

  return (
    <div className={`sakuga-slider-field ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2">
        <span
          id={labelId}
          className="text-xs font-bold tracking-wide text-[var(--vk-color-text)]"
        >
          {label}
        </span>
        <span className="cel-mono text-xs font-semibold text-[var(--vk-color-muted)]">
          {value}
          {unit}
        </span>
      </div>
      <sakuga-slider
        ref={sliderRef}
        aria-labelledby={labelId}
        label={label}
        value={String(value)}
        min={String(min)}
        max={String(max)}
        step={String(step)}
        unit={unit}
        name={name}
        disabled={disabled || undefined}
        suppressHydrationWarning
      />
    </div>
  );
}
