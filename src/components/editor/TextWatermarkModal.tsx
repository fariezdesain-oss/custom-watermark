"use client";

import { useId, useState, type FormEvent } from "react";
import { ZodError } from "zod";
import { CelModal } from "@/components/layout/CelModal";
import {
  parseTextWatermarkSpec,
  type TextWatermarkSpec,
} from "@/core/domain/watermark-asset";
import {
  getTextFontById,
  TEXT_FONT_OPTIONS,
  type TextFontId,
} from "@/core/watermark/font-catalog";
import {
  rasterizeTextWatermark,
  type RasterizedWatermarkAsset,
} from "@/core/watermark/rasterizer";
import {
  ModalAlertBanner,
  CollapsibleFontStyleGrid,
  ModalFooterActions,
  TypographyPreviewBox,
  type PreviewBackdropMode,
} from "./PreviewBackdropControl";
import { WatermarkFillPicker } from "./WatermarkFillPicker";

export interface TextWatermarkModalProps {
  open: boolean;
  initialSpec: TextWatermarkSpec;
  onClose: () => void;
  onApply: (spec: TextWatermarkSpec, asset: RasterizedWatermarkAsset) => void;
}

function TextWatermarkForm({
  initialSpec,
  onClose,
  onApply,
}: Omit<TextWatermarkModalProps, "open">) {
  const inputId = useId();
  const [text, setText] = useState(initialSpec.text);
  const [fontId, setFontId] = useState<TextFontId>(initialSpec.fontId);
  const [fill, setFill] = useState(initialSpec.fill);
  const [previewBackdrop, setPreviewBackdrop] =
    useState<PreviewBackdropMode>("dark");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeFont = getTextFontById(fontId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    let validated: TextWatermarkSpec;
    try {
      validated = parseTextWatermarkSpec({
        text,
        fontId,
        fill,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMessage(
          err.issues[0]?.message ?? "Isi teks watermark terlebih dahulu.",
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Isi teks watermark terlebih dahulu.",
        );
      }
      return;
    }

    setSubmitting(true);
    try {
      const asset = await rasterizeTextWatermark(validated);
      onApply(validated, asset);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal memproses gambar teks watermark.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3.5">
      <ModalAlertBanner message={errorMessage} />

      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-bold">
            Isi Teks Watermark
          </label>
          <span className="cel-mono text-[11px] text-[var(--vk-color-muted)]">
            {text.length} / 200
          </span>
        </div>
        <textarea
          id={inputId}
          rows={2}
          maxLength={200}
          disabled={submitting}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (errorMessage) setErrorMessage(null);
          }}
          placeholder="Misal: © Studio Anda atau @username"
          className="cel-input min-h-[76px] resize-y"
        />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-2">
        <span className="text-xs font-bold">Pilih Gaya Tulisan</span>
        <CollapsibleFontStyleGrid
          items={TEXT_FONT_OPTIONS}
          selectedId={fontId}
          topCount={6}
          groupLabel="Pilihan gaya huruf watermark"
          columnsClassName="grid-cols-2 sm:grid-cols-3"
          disabled={submitting}
          renderItem={(font) => {
            const active = font.id === fontId;
            return (
              <button
                key={font.id}
                type="button"
                disabled={submitting}
                aria-pressed={active}
                onClick={() => setFontId(font.id)}
                className={`flex h-auto min-h-11 w-full min-w-0 flex-col items-start justify-center gap-0.5 overflow-hidden rounded-xl border-2 px-2.5 py-2 text-left transition-colors sm:px-3 ${
                  active
                    ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                    : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface-alt)]"
                }`}
              >
                <span
                  className="block w-full min-w-0 truncate text-[13px] leading-[1.45] sm:text-sm"
                  style={{
                    fontFamily: `var(${font.cssVar}), ${font.fallbackFamily}`,
                    fontWeight: font.fontWeight,
                    fontStyle: font.fontStyle,
                  }}
                >
                  {font.label}
                </span>
                <span
                  className={`block w-full min-w-0 break-words text-[11px] leading-[1.3] ${
                    active ? "text-[#E5E1F8]" : "text-[var(--vk-color-muted)]"
                  }`}
                >
                  {font.previewHint}
                </span>
              </button>
            );
          }}
        />
      </div>

      <WatermarkFillPicker
        idPrefix="text-wm"
        value={fill}
        onChange={setFill}
        disabled={submitting}
      />

      <TypographyPreviewBox
        label="Pratinjau Tulisan"
        text={text}
        placeholder="Contoh Watermark Studio"
        backdrop={previewBackdrop}
        onBackdropChange={setPreviewBackdrop}
        cssVar={activeFont.cssVar}
        fallbackFamily={activeFont.fallbackFamily}
        fontWeight={activeFont.fontWeight}
        fontStyle={activeFont.fontStyle}
        fill={fill}
      />

      <ModalFooterActions
        submitting={submitting}
        submitLabel="Terapkan Tulisan"
        submittingLabel="Menyiapkan Tulisan..."
        onCancel={onClose}
      />
    </form>
  );
}

/**
 * Form modal for creating or editing a custom Text Watermark with typography style
 * and solid/gradient color options, shared between Image and Video editors.
 */
export function TextWatermarkModal({
  open,
  initialSpec,
  onClose,
  onApply,
}: TextWatermarkModalProps) {
  return (
    <CelModal
      open={open}
      size="lg"
      title="Buat Watermark Tulisan"
      description="Tulis teks, pilih gaya huruf, dan tentukan 1 warna atau gradasi sebelum ditempel ke kanvas."
      onClose={onClose}
    >
      {open ? (
        <TextWatermarkForm
          initialSpec={initialSpec}
          onClose={onClose}
          onApply={onApply}
        />
      ) : null}
    </CelModal>
  );
}
