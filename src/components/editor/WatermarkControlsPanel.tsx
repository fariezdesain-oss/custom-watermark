"use client";

import { SakugaSlider } from "@/components/sakuga/SakugaSlider";
import {
  WATERMARK_MARGIN_MAX,
  WATERMARK_MARGIN_MIN,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  WATERMARK_ROTATION_MAX,
  WATERMARK_ROTATION_MIN,
  WATERMARK_SCALE_MAX,
  WATERMARK_SCALE_MIN,
  WATERMARK_TILE_SPACING_MAX,
  WATERMARK_TILE_SPACING_MIN,
} from "@/core/constants";
import type {
  WatermarkConfig,
  WatermarkPositionPreset,
} from "@/core/domain/watermark-config";

const POSITION_SHORTCUTS: ReadonlyArray<{
  key: Exclude<WatermarkPositionPreset, "custom">;
  label: string;
}> = [
  { key: "top-left", label: "Kiri Atas" },
  { key: "top-center", label: "Tengah Atas" },
  { key: "top-right", label: "Kanan Atas" },
  { key: "middle-left", label: "Tengah Kiri" },
  { key: "center", label: "Tengah" },
  { key: "middle-right", label: "Tengah Kanan" },
  { key: "bottom-left", label: "Kiri Bawah" },
  { key: "bottom-center", label: "Tengah Bawah" },
  { key: "bottom-right", label: "Kanan Bawah" },
];

const QUICK_ROTATIONS = [0, -45, 45] as const;

export interface WatermarkControlsPanelProps {
  config: WatermarkConfig;
  onConfigInput: (next: WatermarkConfig) => void;
  onConfigCommit?: (next: WatermarkConfig) => void;
  disabled?: boolean;
}

/**
 * Watermark precision control panel powered exclusively by `<sakuga-slider>` web components.
 * `input` events update live preview immediately; `change` commits history/state.
 */
export function WatermarkControlsPanel({
  config,
  onConfigInput,
  onConfigCommit,
  disabled = false,
}: WatermarkControlsPanelProps) {
  const applyInstant = (patch: Partial<WatermarkConfig>) => {
    const next: WatermarkConfig = { ...config, ...patch };
    onConfigInput(next);
  };

  const applyAndCommit = (patch: Partial<WatermarkConfig>) => {
    const next: WatermarkConfig = { ...config, ...patch };
    onConfigInput(next);
    onConfigCommit?.(next);
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2.5 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold">
            2. Mode Penempatan
          </h3>
          <span className="text-xs text-[var(--vk-color-muted)]">
            Single vs Tiling
          </span>
        </div>

        <div
          role="group"
          aria-label="Mode penempatan watermark"
          className="grid grid-cols-2 gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-1"
        >
          {(["single", "tiling"] as const).map((mode) => {
            const active = config.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                onClick={() => applyAndCommit({ mode })}
                className={`min-h-11 rounded-lg border-2 text-xs font-extrabold italic transition-colors ${active
                    ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[2px_2px_0_#FF5FA8]"
                    : "border-transparent bg-transparent text-[var(--vk-color-muted)] hover:text-[var(--vk-color-text)]"
                  }`}
              >
                {mode === "single" ? "Mode Single" : "Mode Tiling"}
              </button>
            );
          })}
        </div>

        {config.mode === "single" ? (
          <div className="grid gap-2 pt-1">
            <div
              role="group"
              aria-label="Preset posisi watermark"
              className="grid grid-cols-3 gap-2"
            >
              {POSITION_SHORTCUTS.map((preset) => {
                const active = config.positionPreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      applyAndCommit({ positionPreset: preset.key })
                    }
                    className={`min-h-11 rounded-xl border-2 border-[var(--vk-color-border)] px-2 text-xs font-extrabold italic transition-transform ${active
                        ? "bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                        : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] shadow-[2px_3px_0_var(--sk-soft)]"
                      }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => applyAndCommit({ positionPreset: "custom" })}
              className={`min-h-11 w-full rounded-xl border-2 border-[var(--vk-color-border)] px-3 text-xs font-extrabold italic transition-transform ${config.positionPreset === "custom"
                  ? "bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                  : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] shadow-[2px_3px_0_var(--sk-soft)]"
                }`}
            >
              Geser Bebas
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 border-b-2 border-[var(--vk-color-border)]/15 pb-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold">
            3. Ukuran, Opacity &amp; Gaya
          </h3>
          <span className="text-xs text-[var(--vk-color-muted)]">
            Sakuga Slider
          </span>
        </div>

        <SakugaSlider
          label="Ukuran (% lebar gambar)"
          name="scale"
          min={WATERMARK_SCALE_MIN}
          max={WATERMARK_SCALE_MAX}
          step={1}
          unit="%"
          value={config.scalePercent}
          disabled={disabled}
          onValueInput={(scalePercent) => applyInstant({ scalePercent })}
          onValueChange={(scalePercent) => applyAndCommit({ scalePercent })}
        />

        <SakugaSlider
          label="Opacity (Transparansi)"
          name="opacity"
          min={WATERMARK_OPACITY_MIN}
          max={WATERMARK_OPACITY_MAX}
          step={1}
          unit="%"
          value={config.opacity}
          disabled={disabled}
          onValueInput={(opacity) => applyInstant({ opacity })}
          onValueChange={(opacity) => applyAndCommit({ opacity })}
        />

        <SakugaSlider
          label="Margin dari Tepi"
          name="margin"
          min={WATERMARK_MARGIN_MIN}
          max={WATERMARK_MARGIN_MAX}
          step={1}
          unit="%"
          value={config.marginPercent}
          disabled={disabled}
          onValueInput={(marginPercent) => applyInstant({ marginPercent })}
          onValueChange={(marginPercent) => applyAndCommit({ marginPercent })}
        />

        <div className="grid gap-2">
          <SakugaSlider
            label="Rotasi"
            name="rotation"
            min={WATERMARK_ROTATION_MIN}
            max={WATERMARK_ROTATION_MAX}
            step={1}
            unit=" deg"
            value={config.rotationDeg}
            disabled={disabled}
            onValueInput={(rotationDeg) => applyInstant({ rotationDeg })}
            onValueChange={(rotationDeg) => applyAndCommit({ rotationDeg })}
          />
          <div className="flex flex-wrap gap-2">
            {QUICK_ROTATIONS.map((deg) => (
              <button
                key={deg}
                type="button"
                disabled={disabled}
                onClick={() => applyAndCommit({ rotationDeg: deg })}
                className={`cel-mono min-h-11 rounded-lg border-2 border-[var(--vk-color-border)] px-3 text-xs font-bold ${config.rotationDeg === deg
                    ? "bg-[#1D1A4A] text-white"
                    : "bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
                  }`}
              >
                {deg > 0 ? `+${deg}` : deg} deg
              </button>
            ))}
          </div>
        </div>

        {config.mode === "tiling" ? (
          <SakugaSlider
            label="Jarak Antar Tile (Mode Tiling)"
            name="tileGap"
            min={WATERMARK_TILE_SPACING_MIN}
            max={WATERMARK_TILE_SPACING_MAX}
            step={1}
            unit="%"
            value={config.tileSpacingPercent}
            disabled={disabled}
            onValueInput={(tileSpacingPercent) =>
              applyInstant({ tileSpacingPercent })
            }
            onValueChange={(tileSpacingPercent) =>
              applyAndCommit({ tileSpacingPercent })
            }
          />
        ) : null}
      </div>
    </div>
  );
}
