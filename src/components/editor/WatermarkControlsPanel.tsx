"use client";

import React from "react";
import Link from "next/link";
import type { PositionPreset, WatermarkConfig } from "@/core/domain";
import { NbButton, NbCard, NbCardHead } from "@/components/ui";

export interface EditorPresetSummary {
  id: string;
  name: string;
  is_default: boolean;
  preview_url?: string;
}

export interface WatermarkControlsPanelProps {
  config: WatermarkConfig;
  onChange: (next: WatermarkConfig) => void;
  watermarkLabel: string;
  onWatermarkFileSelect: (file: File) => void;
  onOpenSavePreset: () => void;
  presets: EditorPresetSummary[];
  activePresetId: string | null;
  onSelectPreset: (presetId: string) => void;
  onMakeDefault?: () => void;
  headerTone?: "purple" | "pink";
  isGuest: boolean;
}

const POSITION_ITEMS: Array<{ value: PositionPreset; label: string }> = [
  { value: "top-left", label: "Kiri Atas" },
  { value: "center", label: "Tengah" },
  { value: "top-right", label: "Kanan Atas" },
  { value: "bottom-left", label: "Kiri Bawah" },
  { value: "custom", label: "Kustom" },
  { value: "bottom-right", label: "Kanan Bawah" },
];

export function WatermarkControlsPanel({
  config,
  onChange,
  watermarkLabel,
  onWatermarkFileSelect,
  onOpenSavePreset,
  presets,
  activePresetId,
  onSelectPreset,
  onMakeDefault,
  headerTone = "purple",
  isGuest,
}: WatermarkControlsPanelProps) {
  const update = (patch: Partial<WatermarkConfig>) => {
    onChange({ ...config, ...patch });
  };

  return (
    <NbCard as="aside" aria-labelledby="judul-panel-kontrol">
      <NbCardHead tone={headerTone} id="judul-panel-kontrol">
        Konfigurasi Watermark
      </NbCardHead>

      <div className="cw-control-group">
        <div className="nb-field">
          <label htmlFor="upload-wm-custom" className="nb-label">
            Watermark Custom (PNG disarankan, maks 10 MB)
          </label>
          <input
            id="upload-wm-custom"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="nb-input p-1.5 text-sm"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onWatermarkFileSelect(file);
              e.target.value = "";
            }}
          />
        </div>
        <div className="nb-row justify-between">
          <span className="cw-tabular text-xs text-[var(--vk-color-muted)]">
            Aktif: {watermarkLabel}
          </span>
          <NbButton
            type="button"
            variant="green"
            size="sm"
            onClick={onOpenSavePreset}
          >
            Simpan Preset
          </NbButton>
        </div>
      </div>

      <div className="cw-control-group">
        <div className="nb-row justify-between">
          <strong className="nb-display text-sm">Preset Saya (1 Klik)</strong>
          <Link href="/presets" className="cw-tabular text-xs font-bold underline">
            Kelola Preset
          </Link>
        </div>
        {presets.length === 0 ? (
          <p className="m-0 text-xs text-[var(--vk-color-muted)]">
            {isGuest
              ? "Masuk akun untuk memakai galeri Preset Watermark tersimpan."
              : "Belum ada preset tersimpan. Unggah logo lalu klik Simpan Preset."}
          </p>
        ) : (
          <div className="cw-preset-list">
            {presets.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <div key={preset.id} className="cw-preset-item">
                  <span className="cw-tabular truncate text-sm">
                    {preset.name}
                    {preset.is_default ? " (Default)" : ""}
                  </span>
                  <NbButton
                    type="button"
                    variant={isSelected ? "green" : "white"}
                    size="sm"
                    aria-label={
                      isSelected
                        ? `Preset aktif ${preset.name}`
                        : `Pakai preset ${preset.name}`
                    }
                    onClick={() => onSelectPreset(preset.id)}
                  >
                    {isSelected ? "Aktif" : "Pakai"}
                  </NbButton>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="cw-control-group">
        <fieldset className="m-0 border-0 p-0">
          <legend className="nb-label mb-2">Mode Penempatan</legend>
          <div className="cw-choice-row">
            <label className="cw-choice-label nb-check">
              <input
                type="radio"
                name="wm-mode"
                value="single"
                className="nb-radio"
                checked={config.mode === "single"}
                onChange={() => update({ mode: "single" })}
              />
              <span>Mode Single</span>
            </label>
            <label className="cw-choice-label nb-check">
              <input
                type="radio"
                name="wm-mode"
                value="tiling"
                className="nb-radio"
                checked={config.mode === "tiling"}
                onChange={() => update({ mode: "tiling" })}
              />
              <span>Mode Tiling</span>
            </label>
          </div>
        </fieldset>

        {config.mode === "tiling" ? (
          <div className="cw-range-row">
            <div className="cw-range-row__head">
              <label htmlFor="jarak-tiling" className="nb-label">
                Jarak Antar-Tile
              </label>
              <span className="cw-tabular text-xs">{config.tileSpacingPercent}%</span>
            </div>
            <input
              id="jarak-tiling"
              type="range"
              min={5}
              max={100}
              value={config.tileSpacingPercent}
              className="nb-input cw-range-input"
              onChange={(e) =>
                update({ tileSpacingPercent: Number(e.target.value) })
              }
            />
          </div>
        ) : null}
      </div>

      {config.mode === "single" ? (
        <div className="cw-control-group">
          <span className="nb-label">Preset Posisi Cepat</span>
          <div className="cw-pos-grid">
            {POSITION_ITEMS.map((item) => {
              const active = config.positionPreset === item.value;
              return (
                <NbButton
                  key={item.value}
                  type="button"
                  variant={active ? "blue" : "white"}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => update({ positionPreset: item.value })}
                >
                  {item.label}
                </NbButton>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="cw-control-group">
        <div className="cw-range-row">
          <div className="cw-range-row__head">
            <label htmlFor="wm-ukuran" className="nb-label">
              Ukuran (% Lebar Media)
            </label>
            <span className="cw-tabular text-xs">{Math.round(config.scalePercent)}%</span>
          </div>
          <input
            id="wm-ukuran"
            type="range"
            min={5}
            max={100}
            value={Math.round(config.scalePercent)}
            className="nb-input cw-range-input"
            onChange={(e) => update({ scalePercent: Number(e.target.value) })}
          />
        </div>

        <div className="cw-range-row">
          <div className="cw-range-row__head">
            <label htmlFor="wm-opacity" className="nb-label">
              Opacity
            </label>
            <span className="cw-tabular text-xs">{config.opacity}%</span>
          </div>
          <input
            id="wm-opacity"
            type="range"
            min={0}
            max={100}
            value={config.opacity}
            className="nb-input cw-range-input"
            onChange={(e) => update({ opacity: Number(e.target.value) })}
          />
        </div>

        <div className="cw-range-row">
          <div className="cw-range-row__head">
            <label htmlFor="wm-margin" className="nb-label">
              Margin dari Tepi
            </label>
            <span className="cw-tabular text-xs">{config.marginPercent}%</span>
          </div>
          <input
            id="wm-margin"
            type="range"
            min={0}
            max={20}
            value={config.marginPercent}
            className="nb-input cw-range-input"
            onChange={(e) => update({ marginPercent: Number(e.target.value) })}
          />
        </div>

        <div className="cw-range-row">
          <div className="cw-range-row__head">
            <label htmlFor="wm-rotasi" className="nb-label">
              Rotasi
            </label>
            <span className="cw-tabular text-xs">{config.rotationDeg} deg</span>
          </div>
          <input
            id="wm-rotasi"
            type="range"
            min={-180}
            max={180}
            value={config.rotationDeg}
            className="nb-input cw-range-input"
            onChange={(e) => update({ rotationDeg: Number(e.target.value) })}
          />
          <div className="nb-row">
            {[-45, 0, 45].map((deg) => (
              <NbButton
                key={deg}
                type="button"
                variant={config.rotationDeg === deg ? "blue" : "white"}
                size="sm"
                onClick={() => update({ rotationDeg: deg })}
              >
                {deg > 0 ? `+${deg} deg` : `${deg} deg`}
              </NbButton>
            ))}
          </div>
        </div>
      </div>

      {onMakeDefault ? (
        <NbButton
          type="button"
          variant="white"
          className="w-full justify-center"
          onClick={onMakeDefault}
        >
          Jadikan Pengaturan Default
        </NbButton>
      ) : (
        <Link href="/settings" className="nb-btn nb-btn--white w-full justify-center">
          Jadikan Pengaturan Default
        </Link>
      )}
    </NbCard>
  );
}

