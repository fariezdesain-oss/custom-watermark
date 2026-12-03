"use client";

import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  GRADIENT_ANGLE_OPTIONS,
  GRADIENT_PRESETS,
  normalizeHexColor,
  SOLID_COLOR_PRESETS,
  type WatermarkFillConfig,
} from "@/core/domain/watermark-asset";

export interface WatermarkFillPickerProps {
  value: WatermarkFillConfig;
  onChange: (next: WatermarkFillConfig) => void;
  disabled?: boolean;
  idPrefix: string;
}

interface HexStopInputProps {
  id: string;
  label: string;
  color: string;
  disabled?: boolean;
  onColorChange: (hex: string) => void;
}

function HexStopInput({
  id,
  label,
  color,
  disabled = false,
  onColorChange,
}: HexStopInputProps) {
  const [editingDraft, setEditingDraft] = useState<string | null>(null);

  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={`${id}-hex`} className="text-xs font-bold">
        {label}
      </label>
      <div className="flex min-w-0 items-center gap-2">
        <input
          id={id}
          type="color"
          aria-label={`Pemilih ${label}`}
          disabled={disabled}
          value={color}
          onChange={(event) => {
            const next = normalizeHexColor(event.target.value) ?? color;
            setEditingDraft(null);
            onColorChange(next);
          }}
          className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-1 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <input
          id={`${id}-hex`}
          type="text"
          disabled={disabled}
          value={editingDraft ?? color}
          maxLength={7}
          pattern="^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$"
          aria-invalid={editingDraft !== null && !normalizeHexColor(editingDraft)}
          placeholder="#FFFFFF"
          onChange={(event) => {
            const raw = event.target.value;
            setEditingDraft(raw);
            const normalized = normalizeHexColor(raw);
            if (normalized) {
              onColorChange(normalized);
            }
          }}
          onBlur={() => {
            setEditingDraft(null);
          }}
          className="cel-input cel-mono min-w-0 flex-1 uppercase"
        />
      </div>
    </div>
  );
}

/**
 * Shared fill selector supporting `1 Warna` (solid) or `Gradasi` (2-stop linear gradient + angle).
 */
export function WatermarkFillPicker({
  value,
  onChange,
  disabled = false,
  idPrefix,
}: WatermarkFillPickerProps) {
  const solidRadioRef = useRef<HTMLButtonElement | null>(null);
  const gradientRadioRef = useRef<HTMLButtonElement | null>(null);

  const switchToSolid = () => {
    if (value.kind === "solid") return;
    onChange({ kind: "solid", color: value.startColor });
  };

  const switchToGradient = () => {
    if (value.kind === "gradient") return;
    onChange({
      kind: "gradient",
      startColor: value.color,
      endColor: value.color === "#8F8DF7" ? "#FF5FA8" : "#8F8DF7",
      angleDeg: 135,
    });
  };

  const handleRadioKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      if (value.kind === "solid") {
        switchToGradient();
        gradientRadioRef.current?.focus();
      } else {
        switchToSolid();
        solidRadioRef.current?.focus();
      }
    }
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold">Warna Watermark</span>
        <div
          role="radiogroup"
          aria-label="Mode warna watermark"
          onKeyDown={handleRadioKeyDown}
          className="grid grid-cols-2 gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-1"
        >
          <button
            ref={solidRadioRef}
            type="button"
            role="radio"
            aria-checked={value.kind === "solid"}
            tabIndex={value.kind === "solid" ? 0 : -1}
            disabled={disabled}
            onClick={switchToSolid}
            className={`min-h-11 rounded-lg border-2 px-3 text-xs font-extrabold transition-colors ${
              value.kind === "solid"
                ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                : "border-transparent bg-transparent text-[var(--vk-color-muted)] hover:text-[var(--vk-color-text)]"
            }`}
          >
            1 Warna
          </button>
          <button
            ref={gradientRadioRef}
            type="button"
            role="radio"
            aria-checked={value.kind === "gradient"}
            tabIndex={value.kind === "gradient" ? 0 : -1}
            disabled={disabled}
            onClick={switchToGradient}
            className={`min-h-11 rounded-lg border-2 px-3 text-xs font-extrabold transition-colors ${
              value.kind === "gradient"
                ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                : "border-transparent bg-transparent text-[var(--vk-color-muted)] hover:text-[var(--vk-color-text)]"
            }`}
          >
            Gradasi
          </button>
        </div>
      </div>

      {value.kind === "solid" ? (
        <div className="grid gap-2.5">
          <HexStopInput
            id={`${idPrefix}-solid`}
            label="Pilih 1 Warna"
            color={value.color}
            disabled={disabled}
            onColorChange={(color) => onChange({ kind: "solid", color })}
          />
          <div className="flex flex-wrap gap-2" aria-label="Pilihan warna cepat">
            {SOLID_COLOR_PRESETS.map((preset) => {
              const active = value.color === preset.color;
              return (
                <button
                  key={preset.color}
                  type="button"
                  disabled={disabled}
                  aria-label={`Pilih warna ${preset.label}`}
                  aria-pressed={active}
                  onClick={() =>
                    onChange({ kind: "solid", color: preset.color })
                  }
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-xs font-bold ${
                    active
                      ? "border-[var(--sk-acc)] bg-[var(--vk-color-surface-alt)] shadow-[2px_2px_0_var(--sk-acc)]"
                      : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border border-[var(--vk-color-border)]"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <HexStopInput
              id={`${idPrefix}-grad-start`}
              label="Warna Awal"
              color={value.startColor}
              disabled={disabled}
              onColorChange={(startColor) =>
                onChange({ ...value, startColor })
              }
            />
            <HexStopInput
              id={`${idPrefix}-grad-end`}
              label="Warna Akhir"
              color={value.endColor}
              disabled={disabled}
              onColorChange={(endColor) => onChange({ ...value, endColor })}
            />
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-bold">Arah Gradasi</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GRADIENT_ANGLE_OPTIONS.map((opt) => {
                const active = value.angleDeg === opt.angleDeg;
                return (
                  <button
                    key={opt.angleDeg}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() =>
                      onChange({ ...value, angleDeg: opt.angleDeg })
                    }
                    className={`min-h-11 rounded-xl border-2 border-[var(--vk-color-border)] px-2.5 text-xs font-bold ${
                      active
                        ? "bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                        : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-bold">Preset Gradasi Cepat</span>
            <div className="flex flex-wrap gap-2">
              {GRADIENT_PRESETS.map((preset) => {
                const active =
                  value.startColor === preset.startColor &&
                  value.endColor === preset.endColor;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() =>
                      onChange({
                        kind: "gradient",
                        startColor: preset.startColor,
                        endColor: preset.endColor,
                        angleDeg: preset.angleDeg,
                      })
                    }
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-xs font-bold ${
                      active
                        ? "border-[var(--sk-acc)] bg-[var(--vk-color-surface-alt)] shadow-[2px_2px_0_var(--sk-acc)]"
                        : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-4 w-6 rounded-md border border-[var(--vk-color-border)]"
                      style={{
                        backgroundImage: `linear-gradient(${preset.angleDeg}deg, ${preset.startColor}, ${preset.endColor})`,
                      }}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

