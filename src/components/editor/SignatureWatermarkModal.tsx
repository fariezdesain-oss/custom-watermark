"use client";

import { Eraser, Undo2 } from "lucide-react";
import { ZodError } from "zod";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { CelModal } from "@/components/layout/CelModal";
import {
  parseSignatureWatermarkSpec,
  type SignaturePoint,
  type SignatureStroke,
  type SignatureWatermarkSpec,
} from "@/core/domain/watermark-asset";
import {
  getSignatureStyleById,
  SIGNATURE_STYLE_OPTIONS,
  type SignatureFontStyleOption,
  type SignatureStrokeStyleOption,
  type SignatureStyleId,
} from "@/core/watermark/font-catalog";
import {
  rasterizeSignatureWatermark,
  renderStyledSignatureOnTarget,
  type RasterizedWatermarkAsset,
  type RasterizerCanvas2DLike,
  type RasterizerSurfaceLike,
} from "@/core/watermark/rasterizer";
import {
  CHECKERBOARD_BACKDROP_STYLES,
  ModalAlertBanner,
  CollapsibleFontStyleGrid,
  ModalFooterActions,
  PreviewBackdropToggle,
  TypographyPreviewBox,
  type PreviewBackdropMode,
} from "./PreviewBackdropControl";
import { WatermarkFillPicker } from "./WatermarkFillPicker";

export interface SignatureWatermarkModalProps {
  open: boolean;
  initialSpec: SignatureWatermarkSpec;
  onClose: () => void;
  onApply: (
    spec: SignatureWatermarkSpec,
    asset: RasterizedWatermarkAsset,
  ) => void;
}

const LOGICAL_PAD_WIDTH = 520;
const LOGICAL_PAD_HEIGHT = 220;

const STROKE_WIDTH_PRESETS: ReadonlyArray<{ label: string; width: number }> = [
  { label: "Tipis", width: 2.5 },
  { label: "Sedang", width: 4 },
  { label: "Tebal", width: 7 },
];

const STROKE_STYLES = SIGNATURE_STYLE_OPTIONS.filter(
  (s): s is SignatureStrokeStyleOption => s.kind === "stroke",
);
const FONT_STYLES = SIGNATURE_STYLE_OPTIONS.filter(
  (s): s is SignatureFontStyleOption => s.kind === "font",
);

function SignatureWatermarkForm({
  initialSpec,
  onClose,
  onApply,
}: Omit<SignatureWatermarkModalProps, "open">) {
  const typedInputId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<SignaturePoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const strokeStartTimeRef = useRef<number>(0);

  const [styleId, setStyleId] = useState<SignatureStyleId>(initialSpec.styleId);
  const [strokes, setStrokes] = useState<SignatureStroke[]>(
    initialSpec.strokes,
  );
  const [strokeWidthPx, setStrokeWidthPx] = useState<number>(
    initialSpec.strokeWidthPx,
  );
  const [typedText, setTypedText] = useState<string>(initialSpec.typedText);
  const [fill, setFill] = useState(initialSpec.fill);
  const [padBackdrop, setPadBackdrop] = useState<PreviewBackdropMode>("dark");
  const [isDrawing, setIsDrawing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeStyle = getSignatureStyleById(styleId);

  useEffect(() => {
    return () => {
      if (maskCanvasRef.current) {
        maskCanvasRef.current.width = 0;
        maskCanvasRef.current.height = 0;
        maskCanvasRef.current = null;
      }
    };
  }, []);

  const redrawPad = useCallback(
    (inProgressPoints?: SignaturePoint[] | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr =
        typeof window !== "undefined"
          ? Math.min(2, window.devicePixelRatio || 1)
          : 1;
      const targetW = Math.round(LOGICAL_PAD_WIDTH * dpr);
      const targetH = Math.round(LOGICAL_PAD_HEIGHT * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.clearRect(0, 0, targetW, targetH);

      const allStrokes: SignatureStroke[] =
        inProgressPoints && inProgressPoints.length > 0
          ? [...strokes, { points: inProgressPoints }]
          : strokes;

      if (allStrokes.length === 0 || activeStyle.kind !== "stroke") return;

      renderStyledSignatureOnTarget(
        ctx as unknown as RasterizerCanvas2DLike,
        targetW,
        targetH,
        {
          strokes: allStrokes,
          styleId: activeStyle.id,
          strokeWidthPx,
          fill,
          scale: dpr,
          offsetX: 0,
          offsetY: 0,
        },
        (w, h) => {
          if (!maskCanvasRef.current) {
            maskCanvasRef.current = document.createElement("canvas");
          }
          maskCanvasRef.current.width = w;
          maskCanvasRef.current.height = h;
          return maskCanvasRef.current as unknown as RasterizerSurfaceLike;
        },
      );
    },
    [activeStyle, fill, strokeWidthPx, strokes],
  );

  useEffect(() => {
    if (activeStyle.kind !== "stroke") return;
    redrawPad(activeStrokeRef.current);
  }, [activeStyle.kind, redrawPad]);

  const toLogicalPoint = (
    event: ReactPointerEvent<HTMLCanvasElement>,
    t: number,
  ): SignaturePoint => {
    const rect = event.currentTarget.getBoundingClientRect();
    const safeW = Math.max(1, rect.width);
    const safeH = Math.max(1, rect.height);
    const x = Math.min(
      LOGICAL_PAD_WIDTH,
      Math.max(0, ((event.clientX - rect.left) / safeW) * LOGICAL_PAD_WIDTH),
    );
    const y = Math.min(
      LOGICAL_PAD_HEIGHT,
      Math.max(0, ((event.clientY - rect.top) / safeH) * LOGICAL_PAD_HEIGHT),
    );
    return { x, y, t };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (submitting || activeStyle.kind !== "stroke") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    const pointerId = event.pointerId ?? 0;
    event.preventDefault();
    if (errorMessage) setErrorMessage(null);
    activePointerIdRef.current = pointerId;
    strokeStartTimeRef.current = performance.now();
    const first = toLogicalPoint(event, 0);
    activeStrokeRef.current = [first];
    setIsDrawing(true);
    event.currentTarget.setPointerCapture?.(pointerId);
    redrawPad(activeStrokeRef.current);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointerId = event.pointerId ?? 0;
    if (pointerId !== activePointerIdRef.current) return;
    const current = activeStrokeRef.current;
    if (!current) return;
    event.preventDefault();
    const elapsed = Math.max(
      0,
      Math.round(performance.now() - strokeStartTimeRef.current),
    );
    const pt = toLogicalPoint(event, elapsed);
    const last = current[current.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) {
      return;
    }
    current.push(pt);
    redrawPad(current);
  };

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointerId = event.pointerId ?? 0;
    if (pointerId !== activePointerIdRef.current) return;
    const current = activeStrokeRef.current;
    activePointerIdRef.current = null;
    if (!current) return;
    event.preventDefault();
    const elapsed = Math.max(
      0,
      Math.round(performance.now() - strokeStartTimeRef.current),
    );
    const endPt = toLogicalPoint(event, elapsed);
    const finalized =
      current.length === 1 &&
      current[0]?.x === endPt.x &&
      current[0]?.y === endPt.y
        ? current
        : [...current, endPt];
    activeStrokeRef.current = null;
    setIsDrawing(false);
    setStrokes((prev) => [...prev, { points: finalized }]);
  };

  const cancelActiveStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointerId = event.pointerId ?? 0;
    if (pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    setIsDrawing(false);
    redrawPad(null);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    activeStrokeRef.current = null;
    setStrokes([]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    let validated: SignatureWatermarkSpec;
    try {
      validated = parseSignatureWatermarkSpec({
        styleId,
        strokes,
        strokeWidthPx,
        typedText,
        fill,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMessage(
          err.issues[0]?.message ?? "Lengkapi tanda tangan terlebih dahulu.",
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Lengkapi tanda tangan terlebih dahulu.",
        );
      }
      return;
    }

    setSubmitting(true);
    try {
      const asset = await rasterizeSignatureWatermark(validated);
      onApply(validated, asset);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal memproses gambar tanda tangan.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3.5">
      <ModalAlertBanner message={errorMessage} />

      <div className="grid gap-2">
        <span className="text-xs font-bold">
          1. Gaya Tanda Tangan Kanvas (Asli &amp; Penyesuaian Sistem)
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STROKE_STYLES.map((style) => {
            const active = style.id === styleId;
            return (
              <button
                key={style.id}
                type="button"
                disabled={submitting}
                aria-pressed={active}
                onClick={() => {
                  setStyleId(style.id);
                  if (errorMessage) setErrorMessage(null);
                }}
                className={`min-h-11 rounded-xl border-2 px-3 py-2 text-left text-xs font-extrabold transition-colors ${
                  active
                    ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                    : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface-alt)]"
                }`}
              >
                {style.label}
              </button>
            );
          })}
        </div>

        <span className="pt-1 text-xs font-bold">
          Atau Pilih Gaya Font Tanda Tangan (Ketik Nama)
        </span>
        <CollapsibleFontStyleGrid
          items={FONT_STYLES}
          selectedId={styleId}
          topCount={6}
          groupLabel="Pilihan gaya font tanda tangan"
          columnsClassName="grid-cols-2 sm:grid-cols-3"
          disabled={submitting}
          renderItem={(style) => {
            const active = style.id === styleId;
            return (
              <button
                key={style.id}
                type="button"
                disabled={submitting}
                aria-label={style.label}
                aria-pressed={active}
                onClick={() => {
                  setStyleId(style.id);
                  if (errorMessage) setErrorMessage(null);
                }}
                className={`flex min-h-12 items-center justify-center rounded-xl border-2 px-2.5 py-2 text-center transition-colors ${
                  active
                    ? "border-[var(--vk-color-border)] bg-[#1D1A4A] text-white shadow-[3px_3px_0_#FF5FA8]"
                    : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface-alt)]"
                }`}
              >
                <span
                  className="block w-full overflow-x-clip overflow-y-visible text-ellipsis whitespace-nowrap text-base leading-[1.7]"
                  style={{
                    fontFamily: `var(${style.cssVar}), ${style.fallbackFamily}`,
                    fontWeight: style.fontWeight,
                  }}
                >
                  {typedText.trim() || "Tanda Tangan"}
                </span>
              </button>
            );
          }}
        />
        <p className="text-xs text-[var(--vk-color-muted)]">
          {activeStyle.description}
        </p>
      </div>

      {activeStyle.kind === "stroke" ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold">2. Kanvas Tanda Tangan</span>
            <PreviewBackdropToggle
              value={padBackdrop}
              onChange={setPadBackdrop}
            />
          </div>

          <div
            className="relative overflow-hidden rounded-xl border-2 border-[var(--vk-color-border)]"
            style={CHECKERBOARD_BACKDROP_STYLES[padBackdrop]}
          >
            <canvas
              ref={canvasRef}
              width={LOGICAL_PAD_WIDTH}
              height={LOGICAL_PAD_HEIGHT}
              aria-label="Area kanvas tanda tangan"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={cancelActiveStroke}
              className="block aspect-[520/220] w-full cursor-crosshair touch-none"
            />
            {strokes.length === 0 && !isDrawing ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center">
                <span
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    padBackdrop === "dark"
                      ? "bg-[#1D1A4A]/80 text-[#E5E1F8]"
                      : "bg-white/85 text-[#1D1A4A]"
                  }`}
                >
                  Tanda tangan di sini menggunakan mouse, jari, atau stylus
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {STROKE_WIDTH_PRESETS.map((preset) => {
                const active = strokeWidthPx === preset.width;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={submitting}
                    aria-pressed={active}
                    onClick={() => setStrokeWidthPx(preset.width)}
                    className={`min-h-11 rounded-xl border-2 border-[var(--vk-color-border)] px-3 text-xs font-bold ${
                      active
                        ? "bg-[#1D1A4A] text-white"
                        : "bg-[var(--vk-color-surface)] text-[var(--vk-color-text)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting || strokes.length === 0}
                onClick={handleUndo}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-text)] disabled:opacity-45"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                disabled={submitting || strokes.length === 0}
                onClick={handleClear}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface)] px-3 text-xs font-bold text-[var(--vk-color-danger)] disabled:opacity-45"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor={typedInputId} className="text-xs font-bold">
              Nama atau Inisial Tanda Tangan
            </label>
            <input
              id={typedInputId}
              type="text"
              maxLength={80}
              disabled={submitting}
              value={typedText}
              onChange={(event) => {
                setTypedText(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Misal: Kira Pratama"
              className="cel-input"
            />
          </div>

          <TypographyPreviewBox
            label="Pratinjau Font Tanda Tangan"
            text={typedText}
            placeholder="Tanda Tangan Anda"
            backdrop={padBackdrop}
            onBackdropChange={setPadBackdrop}
            cssVar={activeStyle.cssVar}
            fallbackFamily={activeStyle.fallbackFamily}
            fontWeight={activeStyle.fontWeight}
            fontStyle={activeStyle.fontStyle}
            fill={fill}
            textSizeClass="text-3xl"
          />
        </div>
      )}

      <WatermarkFillPicker
        idPrefix="sig-wm"
        value={fill}
        onChange={setFill}
        disabled={submitting}
      />

      <ModalFooterActions
        submitting={submitting}
        submitLabel="Terapkan Tanda Tangan"
        submittingLabel="Menyiapkan TTD..."
        onCancel={onClose}
      />
    </form>
  );
}

/**
 * Form modal for creating or editing a Signature Watermark:
 * supports freehand canvas drawing (`Asli` or adaptive pen/brush styles)
 * and cursive signature font styles, both with 1 color or gradient fill.
 */
export function SignatureWatermarkModal({
  open,
  initialSpec,
  onClose,
  onApply,
}: SignatureWatermarkModalProps) {
  return (
    <CelModal
      open={open}
      size="lg"
      title="Buat Watermark Tanda Tangan"
      description="Tanda tangan langsung di kanvas (Asli atau disesuaikan gaya pena) atau pilih gaya font tanda tangan dengan 1 warna maupun gradasi."
      onClose={onClose}
    >
      {open ? (
        <SignatureWatermarkForm
          initialSpec={initialSpec}
          onClose={onClose}
          onApply={onApply}
        />
      ) : null}
    </CelModal>
  );
}
