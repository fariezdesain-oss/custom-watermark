"use client";

import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { WatermarkSourceControls } from "@/components/editor/WatermarkSourceControls";
import { useWatermarkSourceController } from "@/components/editor/useWatermarkSourceController";
import { CelModal } from "@/components/layout/CelModal";
import { StudioTopbar } from "@/components/layout/StudioTopbar";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import { SakugaButton } from "@/components/sakuga/SakugaButton";
import {
  SakugaToast,
  type SakugaToastHandle,
} from "@/components/sakuga/SakugaToast";
import { MAX_PRESET_COUNT } from "@/core/constants";
import {
  fetchUserPresetsClient,
  uploadWatermarkPresetClient,
  type ClientPresetItem,
  type ClientQuotaUsage,
} from "@/lib/preset-client";
import { useStudioTheme } from "@/lib/theme";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const PREVIEW_CHECKERBOARD_STYLE = {
  backgroundColor: "var(--stage-checker-bg)",
  backgroundImage:
    "linear-gradient(45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(-45deg, var(--stage-checker-tile) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--stage-checker-tile) 75%), linear-gradient(-45deg, transparent 75%, var(--stage-checker-tile) 75%)",
  backgroundSize: "20px 20px",
  backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
} as const;

/**
 * Interactive Preset Manager at `/presets` with 3 separate modals (Add, Rename, Confirm Delete).
 */
export function PresetsWorkspace() {
  const { theme, toggleLightDark } = useStudioTheme();
  const toastRef = useRef<SakugaToastHandle | null>(null);

  const [items, setItems] = useState<ClientPresetItem[]>([]);
  const [usage, setUsage] = useState<ClientQuotaUsage>({
    used_bytes: 0,
    storage_quota_bytes: 262_144_000,
    preset_count: 0,
    max_presets: MAX_PRESET_COUNT,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modal 1: Add preset
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [nameDirty, setNameDirty] = useState(false);
  const [newAsDefault, setNewAsDefault] = useState(false);
  const [addModalError, setAddModalError] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const sourceController = useWatermarkSourceController({
    onStatusReady: () => setAddModalError(null),
    onStatusError: (message) => setAddModalError(message),
  });

  const suggestedPresetName = (sourceController.watermarkPreview?.name ?? "")
    .replace(/\.[^.]+$/, "")
    .replace(/^Tulisan:\s*/i, "")
    .slice(0, 80);
  const effectivePresetName = nameDirty
    ? newName
    : newName || suggestedPresetName;

  const openAddModal = () => {
    setNewName("");
    setNameDirty(false);
    setNewAsDefault(false);
    setAddModalError(null);
    sourceController.clearActiveAsset();
    setAddOpen(true);
  };

  // Modal 2: Rename preset
  const [renameTarget, setRenameTarget] = useState<ClientPresetItem | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Modal 3: Delete preset confirmation
  const [deleteTarget, setDeleteTarget] = useState<ClientPresetItem | null>(null);

  const refreshList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchUserPresetsClient();
      setItems(data.items);
      setUsage(data.usage);
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Gagal memuat daftar preset.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchUserPresetsClient()
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setUsage(data.usage);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFeedback({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "Gagal memuat daftar preset.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreatePreset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const activeBlob = sourceController.watermarkBlob;
    const trimmedName = effectivePresetName.trim();
    if (!activeBlob || !trimmedName) {
      setAddModalError(
        "Pilih sumber watermark (logo, tulisan, atau tanda tangan) dan isi nama preset.",
      );
      return;
    }

    setModalBusy(true);
    setAddModalError(null);
    setFeedback(null);
    try {
      await uploadWatermarkPresetClient({
        file: activeBlob,
        name: trimmedName,
        setAsDefault: newAsDefault,
      });
      setAddOpen(false);
      setNewName("");
      setNameDirty(false);
      setNewAsDefault(false);
      sourceController.clearActiveAsset();
      toastRef.current?.show("Preset tersimpan");
      await refreshList();
    } catch (error) {
      setAddModalError(
        error instanceof Error ? error.message : "Gagal mengunggah preset.",
      );
    } finally {
      setModalBusy(false);
    }
  };

  const handleRenameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;

    setModalBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/watermarks/${renameTarget.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: renameValue.trim() }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Gagal mengubah nama preset.");
      }

      setRenameTarget(null);
      setFeedback({
        type: "success",
        message: "Nama preset berhasil diperbarui.",
      });
      await refreshList();
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error ? error.message : "Gagal mengubah preset.",
      });
    } finally {
      setModalBusy(false);
    }
  };

  const handleSetDefault = async (item: ClientPresetItem) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/watermarks/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ is_default: true }),
      });
      if (!res.ok) {
        throw new Error("Gagal menetapkan preset default.");
      }
      setFeedback({
        type: "success",
        message: `"${item.name}" ditetapkan sebagai preset default akun.`,
      });
      await refreshList();
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Gagal menetapkan preset default.",
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setModalBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/watermarks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Gagal menghapus preset.");
      }
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      setFeedback({
        type: "success",
        message: `Preset "${deletedName}" dihapus permanen dari akun & storage.`,
      });
      await refreshList();
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error ? error.message : "Gagal menghapus preset.",
      });
    } finally {
      setModalBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <StudioTopbar
        theme={theme}
        onToggleTheme={toggleLightDark}
        rightSlot={
          <span className="cel-badge cel-mono">
            {usage.preset_count} / {usage.max_presets} Preset Terpakai
          </span>
        }
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <ScrollWordHeading
              as="h1"
              className="text-2xl font-extrabold"
              style={{ fontFamily: "var(--vk-font-display)" }}
            >
              Preset Watermark Saya
            </ScrollWordHeading>
            <p className="mt-1 max-w-[65ch] text-sm text-[var(--vk-color-muted)]">
              Simpan hingga {usage.max_presets} watermark custom (PNG transparan,
              JPG, WebP maks 10 MB) agar siap dipakai 1-klik di editor gambar dan
              video.
            </p>
          </div>

          {!loading ? (
            <div className="flex w-full flex-col items-start gap-1 sm:w-auto sm:items-end">
              <SakugaButton
                variant="primary"
                className="w-full sm:w-auto"
                disabled={usage.preset_count >= usage.max_presets}
                onClick={openAddModal}
              >
                + Tambah Preset
              </SakugaButton>
              {usage.preset_count >= usage.max_presets ? (
                <span className="text-xs font-semibold text-[var(--vk-color-muted)]">
                  Batas {usage.max_presets} preset tercapai. Hapus preset lama untuk menambah.
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {feedback ? (
          <div
            data-state={feedback.type}
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mb-5 flex items-start gap-2.5 rounded-xl border-2 p-3.5 text-sm ${feedback.type === "error"
                ? "border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 text-[var(--vk-color-danger)]"
                : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]"
              }`}
          >
            {feedback.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                aria-hidden="true"
              />
            )}
            <span>{feedback.message}</span>
          </div>
        ) : null}

        {loading ? (
          <CelMotionCard
            variant="subtle"
            immediate
            hoverStyle="none"
            className="flex items-center gap-3 p-6 text-sm"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span data-state="loading" role="status">
              Memuat koleksi preset watermark akun Anda...
            </span>
          </CelMotionCard>
        ) : items.length === 0 ? (
          <CelMotionCard
            variant="subtle"
            immediate
            className="flex flex-col items-center gap-3 p-10 text-center"
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] shadow-[3px_3px_0_var(--sk-soft)]">
              <FolderPlus className="h-6 w-6 text-[var(--sk-acc)]" aria-hidden="true" />
            </span>
            <ScrollWordHeading as="h2" className="text-lg font-extrabold">
              Belum ada preset watermark
            </ScrollWordHeading>
            <p
              data-state="empty"
              className="max-w-md text-sm text-[var(--vk-color-muted)]"
            >
              Unggah logo PNG transparan, JPG, atau WebP pertama Anda agar
              langsung tersedia di Editor Gambar dan Editor Video.
            </p>
            <SakugaButton
              variant="primary"
              onClick={openAddModal}
            >
              + Unggah Preset Baru
            </SakugaButton>
          </CelMotionCard>
        ) : (
          <section
            aria-label="Daftar preset watermark akun"
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {items.map((item, idx) => (
              <CelMotionCard
                key={item.id}
                as="article"
                delay={Math.min(idx, 8) * 0.05}
                className="flex flex-col gap-3 p-5"
              >
                <div
                  className="flex h-32 items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--vk-color-border)] p-4"
                  style={PREVIEW_CHECKERBOARD_STYLE}
                >
                  {item.preview_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.preview_url}
                      alt={item.name}
                      width={item.width}
                      height={item.height}
                      className="max-h-24 w-auto object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-center text-[var(--vk-color-muted)]">
                      <ImageIcon className="h-7 w-7" aria-hidden="true" />
                      <span className="text-[11px] font-semibold">
                        Pratinjau tidak tersedia
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="truncate text-base font-extrabold"
                    style={{ fontFamily: "var(--vk-font-display)" }}
                  >
                    {item.name}
                  </h2>
                  {item.is_default ? (
                    <span className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--vk-color-border)] bg-[#FFE4F1] px-2.5 py-0.5 text-xs font-extrabold text-[#1D1A4A]">
                      <Star className="h-3 w-3 text-[#FF5FA8]" aria-hidden="true" />
                      Default
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--vk-color-muted)]">
                  <span>{formatFileSize(item.file_size_bytes)}</span>
                  <span className="cel-mono">
                    {item.width} x {item.height} px
                  </span>
                </div>

                <div className="mt-auto grid gap-2 border-t-2 border-[var(--vk-color-border)]/15 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/editor?preset=${item.id}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[#1D1A4A] no-underline shadow-[2px_2px_0_var(--sk-soft)]"
                    >
                      Editor Gambar
                    </Link>
                    <Link
                      href={`/editor/video?preset=${item.id}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-center text-xs font-bold leading-tight text-[var(--vk-color-text)] no-underline"
                    >
                      Editor Video
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!item.is_default ? (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(item)}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 py-1.5 text-center text-xs font-bold leading-tight"
                      >
                        Jadikan Default
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(item);
                        setRenameValue(item.name);
                      }}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-xs font-bold"
                    >
                      <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Ubah</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--vk-color-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </CelMotionCard>
            ))}
          </section>
        )}
      </main>

      {/* Modal 1: Tambah Preset */}
      <CelModal
        open={addOpen}
        title="Tambah Preset Watermark Baru"
        description="Pilih upload logo, buat tulisan, atau buat tanda tangan untuk disimpan ke akun."
        onClose={() =>
          !modalBusy &&
          !sourceController.textModalOpen &&
          !sourceController.signatureModalOpen &&
          setAddOpen(false)
        }
      >
        <form onSubmit={handleCreatePreset} className="grid gap-4">
          {addModalError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 p-3 text-xs font-semibold text-[var(--vk-color-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{addModalError}</span>
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <label htmlFor="new-preset-name" className="text-xs font-bold">
              Nama Preset
            </label>
            <input
              id="new-preset-name"
              type="text"
              className="cel-input"
              placeholder="Misal: Logo Kira Studio"
              value={effectivePresetName}
              onChange={(e) => {
                setNameDirty(true);
                setNewName(e.target.value);
              }}
              maxLength={80}
              required
              disabled={modalBusy}
            />
          </div>

          <div className="grid gap-2">
            <span className="text-xs font-bold">
              Sumber Watermark (Logo / Tulisan / Tanda Tangan)
            </span>
            <WatermarkSourceControls
              controller={sourceController}
              disabled={modalBusy}
              fileInputAriaLabel="Pilih file logo preset"
            />
            {sourceController.watermarkPreview ? (
              <div className="grid gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-2.5">
                <div
                  className="flex h-24 items-center justify-center overflow-hidden rounded-lg border-2 border-[var(--vk-color-border)] p-3"
                  style={PREVIEW_CHECKERBOARD_STYLE}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sourceController.watermarkPreview.url}
                    alt={
                      sourceController.watermarkPreview.name ??
                      "Pratinjau watermark"
                    }
                    width={sourceController.watermarkPreview.width}
                    height={sourceController.watermarkPreview.height}
                    className="max-h-18 w-auto object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--vk-color-muted)]">
                  <span className="truncate">
                    {sourceController.watermarkPreview.name ??
                      "Watermark siap disimpan"}
                  </span>
                  <span className="cel-mono shrink-0">
                    {sourceController.watermarkPreview.width} x{" "}
                    {sourceController.watermarkPreview.height} px
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[var(--vk-color-muted)]">
                Klik Pilih Watermark untuk Upload Foto / Logo, Buat Tulisan, atau Buat Tanda Tangan.
              </p>
            )}
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-semibold">
            <input
              type="checkbox"
              checked={newAsDefault}
              onChange={(e) => setNewAsDefault(e.target.checked)}
              disabled={modalBusy}
              className="h-4 w-4 shrink-0 accent-[var(--sk-acc)]"
            />
            <span>Tetapkan langsung sebagai preset default editor</span>
          </label>

          <div className="sakuga-modal-actions grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 pt-2 sm:flex sm:flex-nowrap sm:items-center sm:justify-end sm:gap-2.5">
            <SakugaButton
              variant="secondary"
              className="sakuga-btn-mini"
              disabled={modalBusy}
              onClick={() => setAddOpen(false)}
            >
              Batal
            </SakugaButton>
            <SakugaButton
              type="submit"
              variant="primary"
              className="sakuga-btn-mini"
              disabled={modalBusy}
            >
              {modalBusy ? "Mengunggah..." : "Simpan Preset"}
            </SakugaButton>
          </div>
        </form>
      </CelModal>

      {/* Modal 2: Ubah Nama Preset */}
      <CelModal
        open={Boolean(renameTarget)}
        title="Ubah Nama Preset"
        onClose={() => !modalBusy && setRenameTarget(null)}
      >
        <form onSubmit={handleRenameSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="edit-preset-name" className="text-xs font-bold">
              Nama Preset Baru
            </label>
            <input
              id="edit-preset-name"
              type="text"
              className="cel-input"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              maxLength={80}
              required
              disabled={modalBusy}
            />
          </div>

          <div className="sakuga-modal-actions grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 pt-2 sm:flex sm:flex-nowrap sm:items-center sm:justify-end sm:gap-2.5">
            <SakugaButton
              variant="secondary"
              className="sakuga-btn-mini"
              disabled={modalBusy}
              onClick={() => setRenameTarget(null)}
            >
              Batal
            </SakugaButton>
            <SakugaButton
              type="submit"
              variant="primary"
              className="sakuga-btn-mini"
              disabled={modalBusy}
            >
              {modalBusy ? "Menyimpan..." : "Simpan Perubahan"}
            </SakugaButton>
          </div>
        </form>
      </CelModal>

      {/* Modal 3: Konfirmasi Hapus Preset */}
      <CelModal
        open={Boolean(deleteTarget)}
        title="Hapus Preset Watermark?"
        description="Preset yang dihapus akan dihilangkan permanen dari akun Anda."
        onClose={() => !modalBusy && setDeleteTarget(null)}
      >
        <div className="grid gap-4">
          <p className="text-sm">
            Anda akan menghapus preset{" "}
            <strong>{deleteTarget?.name ?? ""}</strong> dari koleksi akun.
          </p>

          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 pt-2 sm:flex sm:flex-nowrap sm:items-center sm:justify-end sm:gap-2.5">
            <button
              type="button"
              disabled={modalBusy}
              onClick={() => setDeleteTarget(null)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-xs font-bold"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={modalBusy}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-danger-bg)] px-4 text-xs font-extrabold text-[var(--vk-color-danger-contrast)] sm:w-auto"
            >
              {modalBusy ? "Menghapus..." : "Hapus Preset"}
            </button>
          </div>
        </div>
      </CelModal>

      <SakugaToast ref={toastRef} message="Preset tersimpan" />
    </div>
  );
}
