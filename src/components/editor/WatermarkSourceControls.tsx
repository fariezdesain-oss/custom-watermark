"use client";

import { useRef } from "react";
import { SignatureWatermarkModal } from "./SignatureWatermarkModal";
import { TextWatermarkModal } from "./TextWatermarkModal";
import { WatermarkSourceSelector } from "./WatermarkSourceSelector";
import type { useWatermarkSourceController } from "./useWatermarkSourceController";

export interface WatermarkSourceControlsProps {
  controller: ReturnType<typeof useWatermarkSourceController>;
  disabled?: boolean;
  fileInputAriaLabel: string;
}

/**
 * Renders the 3-in-1 watermark source selector button alongside its hidden file input,
 * Text modal, and Signature modal so Image and Video editors share one uniform control.
 */
export function WatermarkSourceControls({
  controller,
  disabled = false,
  fileInputAriaLabel,
}: WatermarkSourceControlsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label={fileInputAriaLabel}
        onChange={controller.handleWatermarkFileChange}
      />

      <WatermarkSourceSelector
        activeKind={controller.activeSourceKind}
        activeName={controller.watermarkPreview?.name}
        disabled={disabled}
        onPickUploadFile={() => fileInputRef.current?.click()}
        onOpenTextModal={controller.openTextModal}
        onOpenSignatureModal={controller.openSignatureModal}
        onEditActiveGenerated={controller.openEditActiveGenerated}
      />

      <TextWatermarkModal
        open={controller.textModalOpen}
        initialSpec={controller.textDraft}
        onClose={() => controller.setTextModalOpen(false)}
        onApply={controller.handleApplyTextAsset}
      />

      <SignatureWatermarkModal
        open={controller.signatureModalOpen}
        initialSpec={controller.signatureDraft}
        onClose={() => controller.setSignatureModalOpen(false)}
        onApply={controller.handleApplySignatureAsset}
      />
    </>
  );
}
