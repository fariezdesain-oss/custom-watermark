"use client";

import {
  ChevronDown,
  ImageUp,
  Pencil,
  PenTool,
  Type,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { WatermarkSourceKind } from "@/core/domain/watermark-asset";

export interface WatermarkSourceSelectorProps {
  activeKind: WatermarkSourceKind | null;
  activeName?: string;
  disabled?: boolean;
  onPickUploadFile: () => void;
  onOpenTextModal: () => void;
  onOpenSignatureModal: () => void;
  onEditActiveGenerated?: () => void;
}

const SOURCE_LABELS: Record<WatermarkSourceKind, string> = {
  image: "Logo / Foto",
  text: "Tulisan",
  signature: "Tanda Tangan",
};

interface MenuItemSpec {
  id: WatermarkSourceKind;
  title: string;
  subtitle: string;
  Icon: LucideIcon;
  iconColorClass: string;
  restoreFocusBeforeAction: boolean;
}

const MENU_ITEMS: ReadonlyArray<MenuItemSpec> = [
  {
    id: "image",
    title: "Upload Foto / Logo",
    subtitle: "PNG transparan, JPG, atau WebP",
    Icon: ImageUp,
    iconColorClass: "text-[var(--sk-acc)]",
    restoreFocusBeforeAction: true,
  },
  {
    id: "text",
    title: "Buat Tulisan",
    subtitle: "Teks kustom, gaya huruf & gradasi",
    Icon: Type,
    iconColorClass: "text-[var(--sk-pri)]",
    restoreFocusBeforeAction: true,
  },
  {
    id: "signature",
    title: "Buat Tanda Tangan",
    subtitle: "Asli, gaya pena, atau font TTD",
    Icon: PenTool,
    iconColorClass: "text-[var(--sk-acc)]",
    restoreFocusBeforeAction: true,
  },
];

/**
 * 3-in-1 watermark source selector replacing the standalone "Upload Logo" button
 * across Image and Video editors.
 */
export function WatermarkSourceSelector({
  activeKind,
  activeName,
  disabled = false,
  onPickUploadFile,
  onOpenTextModal,
  onOpenSignatureModal,
  onEditActiveGenerated,
}: WatermarkSourceSelectorProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [menuOpen]);

  const handleContainerKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (!menuOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const activeIdx = itemRefs.current.findIndex(
        (el) => el === document.activeElement,
      );
      const count = itemRefs.current.length;
      const nextIdx =
        activeIdx === -1
          ? event.key === "ArrowDown"
            ? 0
            : count - 1
          : event.key === "ArrowDown"
            ? (activeIdx + 1) % count
            : (activeIdx - 1 + count) % count;
      itemRefs.current[nextIdx]?.focus();
    }
  };

  const handleContainerBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (!menuOpen) return;
    const nextFocused = event.relatedTarget;
    if (nextFocused instanceof Node && !rootRef.current?.contains(nextFocused)) {
      setMenuOpen(false);
    }
  };

  const triggerMenuAction = (item: MenuItemSpec) => {
    setMenuOpen(false);
    if (item.restoreFocusBeforeAction) {
      triggerRef.current?.focus();
    }
    if (item.id === "image") onPickUploadFile();
    else if (item.id === "text") onOpenTextModal();
    else onOpenSignatureModal();
  };

  const triggerText = activeKind ? SOURCE_LABELS[activeKind] : "Pilih Watermark";
  const canQuickEdit =
    Boolean(onEditActiveGenerated) &&
    (activeKind === "text" || activeKind === "signature");

  return (
    <div
      ref={rootRef}
      onKeyDown={handleContainerKeyDown}
      onBlur={handleContainerBlur}
      className="relative grid w-full min-w-0 grid-cols-1 gap-1.5"
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={`Sumber watermark: ${triggerText}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="cel-press-btn relative inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-1.5 py-1.5 text-center text-[11px] font-extrabold leading-tight text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] disabled:opacity-50 min-[390px]:px-2 min-[390px]:text-xs sm:gap-1.5 sm:px-3"
      >
        {activeKind === "text" ? (
          <Type className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : activeKind === "signature" ? (
          <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ImageUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="min-w-0">{triggerText}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
            menuOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {canQuickEdit ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onEditActiveGenerated}
          title={activeName}
          className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-2.5 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface-alt)] disabled:opacity-50"
        >
          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {activeKind === "text"
              ? "Ubah Tulisan Aktif"
              : "Ubah Tanda Tangan Aktif"}
          </span>
        </button>
      ) : null}

      {menuOpen ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Pilihan jenis watermark"
          className="cel-card absolute top-[calc(100%+6px)] left-0 min-[360px]:left-auto min-[360px]:right-0 z-30 grid w-[min(16rem,calc(100vw-2rem))] gap-1.5 p-2"
        >
          {MENU_ITEMS.map((item, idx) => {
            const { Icon } = item;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                onClick={() => triggerMenuAction(item)}
                className="flex min-h-11 w-full items-start gap-2.5 rounded-xl border-2 border-transparent px-3 py-2 text-left transition-colors hover:border-[var(--vk-color-border)] hover:bg-[var(--vk-color-surface-alt)]"
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${item.iconColorClass}`}
                  aria-hidden="true"
                />
                <span className="grid">
                  <span className="text-xs font-extrabold">{item.title}</span>
                  <span className="text-[11px] text-[var(--vk-color-muted)]">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
