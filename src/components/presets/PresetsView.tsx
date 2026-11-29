"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { validateWatermarkFile } from "@/core/media/canvas-engine";
import type { QuotaUsage, WatermarkPresetItem } from "@/core/domain";
import { MAX_PRESETS_PER_USER, MAX_WATERMARK_PRESET_BYTES } from "@/shared/constants";
import { AppShell } from "@/components/layout/AppShell";
import { EditorTopbarActions } from "@/components/editor/EditorTopbarActions";
import { GuestUpgradeModal } from "@/components/auth/GuestUpgradeModal";
import { NbBadge, NbButton, NbInput, NbModal } from "@/components/ui";
import { readApiErrorMessage } from "@/lib/auth-client";

export interface PresetsViewProps {
  isAuthenticated: boolean;
  initialItems?: WatermarkPresetItem[];
  initialUsage?: QuotaUsage;
  skipInitialFetch?: boolean;
}

const DEFAULT_USAGE: QuotaUsage = {
  used_bytes: 0,
  storage_quota_bytes: 262_144_000,
  preset_count: 0,
  max_presets: MAX_PRESETS_PER_USER,
};

const SAMPLE_SVG_DATA_URLS = {
  toko:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 90" width="220" height="90"><rect x="8" y="14" width="204" height="62" fill="#FFD93D" stroke="#161616" stroke-width="3"/><text x="110" y="51" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="18" font-weight="700" fill="#161616">TOKO UTAMA</text></svg>`,
    ),
  ttd:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 90" width="220" height="90"><path d="M26 60 C52 24, 78 68, 108 32 C124 14, 134 62, 160 40 L194 46" fill="none" stroke="#161616" stroke-width="4" stroke-linecap="square"/></svg>`,
    ),
  katalog:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 90" width="220" height="90"><rect x="24" y="16" width="172" height="58" fill="#6FA8FF" stroke="#161616" stroke-width="3"/><text x="110" y="51" text-anchor="middle" font-family="Space Mono, monospace" font-size="14" font-weight="700" fill="#161616">KATALOG ASLI</text></svg>`,
    ),
};

const GUEST_SAMPLE_PRESETS: WatermarkPresetItem[] = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    name: "Logo Toko Utama",
    mime_type: "image/png",
    file_size_bytes: 186 * 1024,
    width: 840,
    height: 340,
    is_default: true,
    preview_url: SAMPLE_SVG_DATA_URLS.toko,
    created_at: "2026-11-29T08:00:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    name: "Tanda Tangan Hitam",
    mime_type: "image/png",
    file_size_bytes: 94 * 1024,
    width: 620,
    height: 240,
    is_default: false,
    preview_url: SAMPLE_SVG_DATA_URLS.ttd,
    created_at: "2026-11-28T08:00:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    name: "Stempel Katalog PNG",
    mime_type: "image/webp",
    file_size_bytes: 112 * 1024,
    width: 720,
    height: 260,
    is_default: false,
    preview_url: SAMPLE_SVG_DATA_URLS.katalog,
    created_at: "2026-11-27T08:00:00.000Z",
  },
];

const CARD_HEAD_TONES = [
  "nb-card__head--blue",
  "nb-card__head--pink",
  "nb-card__head--green",
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMimeLabel(mime: WatermarkPresetItem["mime_type"]): string {
  if (mime === "image/png") return "PNG Transparan";
  if (mime === "image/webp") return "WebP Transparan";
  return "JPG";
}

function readImageFileDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 1;
      const height = img.naturalHeight || 1;
      URL.revokeObjectURL(objectUrl);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Berkas gambar watermark gagal dibaca oleh browser."));
    };
    img.src = objectUrl;
  });
}

export function PresetsView({
  isAuthenticated,
  initialItems,
  initialUsage,
  skipInitialFetch = false,
}: PresetsViewProps) {
  const [items, setItems] = useState<WatermarkPresetItem[]>(() =>
    initialItems ?? (isAuthenticated ? [] : GUEST_SAMPLE_PRESETS),
  );
  const [usage, setUsage] = useState<QuotaUsage>(() => {
    if (initialUsage) return initialUsage;
    if (!isAuthenticated) {
      return {
        ...DEFAULT_USAGE,
        preset_count: GUEST_SAMPLE_PRESETS.length,
      };
    }
    return DEFAULT_USAGE;
  });

  const [loading, setLoading] = useState(
    Boolean(isAuthenticated && !initialItems && !skipInitialFetch),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [successBanner, setSuccessBanner] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const [guestModalOpen, setGuestModalOpen] = useState(false);

  // Add modal state
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addFile, setAddFile] = useState<File | null>(null);
  const [addDefault, setAddDefault] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<WatermarkPresetItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDefault, setEditDefault] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Delete confirm modal state
  const [deleteTarget, setDeleteTarget] = useState<WatermarkPresetItem | null>(
    null,
  );
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || initialItems || skipInitialFetch) {
      return;
    }

    let cancelled = false;
    fetch("/api/watermarks", { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          const msg = await readApiErrorMessage(
            response,
            "Gagal memuat galeri Preset Watermark.",
          );
          if (!cancelled) {
            setErrorBanner({
              title: "Gagal Memuat Galeri Preset",
              message: msg,
            });
          }
          return;
        }
        const data = (await response.json()) as {
          items: WatermarkPresetItem[];
          usage: QuotaUsage;
        };
        if (!cancelled) {
          setItems(data.items);
          setUsage(data.usage);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorBanner({
            title: "Koneksi Gagal",
            message:
              "Tidak dapat terhubung ke server untuk memuat Preset Watermark.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, initialItems, skipInitialFetch]);

  const quotaPercent = useMemo(() => {
    if (usage.max_presets <= 0) return 0;
    return Math.min(100, Math.round((usage.preset_count / usage.max_presets) * 100));
  }, [usage.preset_count, usage.max_presets]);

  const handleOpenAdd = () => {
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }
    if (usage.preset_count >= usage.max_presets) {
      setSuccessBanner(null);
      setErrorBanner({
        title: `Kuota ${usage.max_presets} Preset Sudah Penuh`,
        message:
          "Hapus salah satu preset yang tidak terpakai sebelum mengunggah Watermark Custom baru.",
      });
      return;
    }
    setAddName("");
    setAddFile(null);
    setAddDefault(items.length === 0);
    setAddOpen(true);
  };

  const handleCreatePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setAddOpen(false);
      setGuestModalOpen(true);
      return;
    }
    if (!addFile) {
      setErrorBanner({
        title: "File Watermark Belum Dipilih",
        message: "Pilih file gambar PNG, JPG, atau WebP terlebih dahulu.",
      });
      return;
    }

    const fileValidation = validateWatermarkFile(addFile);
    if (!fileValidation.ok) {
      setErrorBanner({
        title: "File Watermark Ditolak",
        message: fileValidation.message,
      });
      return;
    }
    const resolvedMime = fileValidation.mimeType;

    const trimmedName = addName.trim();
    if (!trimmedName) {
      setErrorBanner({
        title: "Nama Preset Wajib Diisi",
        message: "Masukkan nama preset watermark antara 1 hingga 80 karakter.",
      });
      return;
    }

    setAddSubmitting(true);
    setErrorBanner(null);
    setSuccessBanner(null);

    try {
      const dims = await readImageFileDimensions(addFile);

      const presignRes = await fetch("/api/watermarks/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          mime_type: resolvedMime,
          file_size_bytes: addFile.size,
          width: dims.width,
          height: dims.height,
        }),
      });

      if (!presignRes.ok) {
        const msg = await readApiErrorMessage(
          presignRes,
          "Gagal menyiapkan URL unggahan preset.",
        );
        setErrorBanner({
          title:
            presignRes.status === 409
              ? `Kuota ${usage.max_presets} Preset Sudah Penuh`
              : "Gagal Mengunggah Preset",
          message: msg,
        });
        return;
      }

      const presignData = (await presignRes.json()) as {
        storage_key: string;
        upload_url: string;
      };

      const uploadRes = await fetch(presignData.upload_url, {
        method: "PUT",
        headers: { "Content-Type": resolvedMime },
        body: addFile,
      });

      if (!uploadRes.ok) {
        setErrorBanner({
          title: "Unggahan Ke Storage Gagal",
          message:
            "File gagal dikirim ke ruang penyimpanan privat. Silakan coba lagi.",
        });
        return;
      }

      const confirmRes = await fetch("/api/watermarks/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storage_key: presignData.storage_key,
          name: trimmedName,
          mime_type: resolvedMime,
          file_size_bytes: addFile.size,
          width: dims.width,
          height: dims.height,
          set_as_default: addDefault,
        }),
      });

      if (!confirmRes.ok) {
        const msg = await readApiErrorMessage(
          confirmRes,
          "Gagal mengonfirmasi penyimpanan preset.",
        );
        setErrorBanner({
          title: "Gagal Menyimpan Preset",
          message: msg,
        });
        return;
      }

      const { item } = (await confirmRes.json()) as {
        item: WatermarkPresetItem;
      };
      setItems((prev) => {
        const nextList = item.is_default
          ? prev.map((row) => ({ ...row, is_default: false }))
          : prev;
        return [item, ...nextList];
      });
      setUsage((prev) => ({
        ...prev,
        preset_count: prev.preset_count + 1,
        used_bytes: prev.used_bytes + item.file_size_bytes,
      }));
      setAddOpen(false);
      setSuccessBanner({
        title: "Preset Watermark Berhasil Disimpan",
        message: `Preset "${item.name}" siap dipakai sekali klik di editor gambar maupun video.`,
      });
    } catch (err) {
      setErrorBanner({
        title: "Terjadi Kesalahan",
        message:
          err instanceof Error
            ? err.message
            : "Gagal membaca atau mengunggah preset watermark.",
      });
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleSetDefault = async (item: WatermarkPresetItem) => {
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }
    setBusyId(item.id);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const response = await fetch(`/api/watermarks/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_default: true }),
      });
      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Gagal menetapkan preset default.",
        );
        setErrorBanner({
          title: "Gagal Mengubah Preset Default",
          message: msg,
        });
        return;
      }
      const { item: updated } = (await response.json()) as {
        item: WatermarkPresetItem;
      };
      setItems((prev) =>
        prev.map((row) =>
          row.id === updated.id
            ? updated
            : { ...row, is_default: false },
        ),
      );
      setSuccessBanner({
        title: "Preset Default Berhasil Diperbarui",
        message: `Preset "${updated.name}" kini otomatis terpasang setiap kali editor dibuka.`,
      });
    } catch {
      setErrorBanner({
        title: "Koneksi Gagal",
        message: "Gagal menghubungi server saat mengubah Preset Default.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEdit = (item: WatermarkPresetItem) => {
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }
    setEditTarget(item);
    setEditName(item.name);
    setEditDefault(item.is_default);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !isAuthenticated) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setErrorBanner({
        title: "Nama Preset Tidak Boleh Kosong",
        message: "Isi nama preset watermark terlebih dahulu.",
      });
      return;
    }

    setEditSubmitting(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const response = await fetch(`/api/watermarks/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          is_default: editDefault,
        }),
      });
      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Gagal memperbarui detail preset watermark.",
        );
        setErrorBanner({
          title: "Gagal Memperbarui Preset",
          message: msg,
        });
        return;
      }
      const { item: updated } = (await response.json()) as {
        item: WatermarkPresetItem;
      };
      setItems((prev) =>
        prev.map((row) => {
          if (row.id === updated.id) return updated;
          return updated.is_default ? { ...row, is_default: false } : row;
        }),
      );
      setEditTarget(null);
      setSuccessBanner({
        title: "Detail Preset Diperbarui",
        message: `Perubahan pada preset "${updated.name}" berhasil disimpan.`,
      });
    } catch {
      setErrorBanner({
        title: "Koneksi Gagal",
        message: "Gagal menghubungi server saat memperbarui detail preset.",
      });
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isAuthenticated) return;
    setDeleteSubmitting(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const response = await fetch(`/api/watermarks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Gagal menghapus preset watermark.",
        );
        setErrorBanner({
          title: "Gagal Menghapus Preset",
          message: msg,
        });
        return;
      }
      const result = (await response.json()) as {
        deleted_id: string;
        usage: QuotaUsage;
      };
      const deletedName = deleteTarget.name;
      setItems((prev) => prev.filter((row) => row.id !== result.deleted_id));
      setUsage(result.usage);
      setDeleteTarget(null);
      setSuccessBanner({
        title: "Preset Watermark Dihapus",
        message: `Preset "${deletedName}" telah dihapus dari akun dan storage privat.`,
      });
    } catch {
      setErrorBanner({
        title: "Koneksi Gagal",
        message: "Gagal menghubungi server saat menghapus preset.",
      });
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Editor", href: "/editor" },
        { label: "Preset Saya", href: "/presets", active: true, tone: "purple" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings" },
      ]}
      actions={<EditorTopbarActions isAuthenticated={isAuthenticated} />}
      footerText="Custom Watermark · Maks 20 Preset Privat Per Akun"
      footerLinks={[
        { label: "Editor Gambar", href: "/editor" },
        { label: "Editor Video", href: "/editor/video" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Preset Watermark Saya</h1>
          <p>
            Simpan file Watermark Custom privat (PNG transparan disarankan, JPG,
            atau WebP) untuk dipasang sekali klik di editor gambar maupun video.
          </p>
        </div>
        <NbButton type="button" variant="primary" onClick={handleOpenAdd}>
          Unggah Preset Baru
        </NbButton>
      </div>

      {/* Quota Summary */}
      <section
        className="nb-card cw-quota-card"
        aria-labelledby="judul-kuota-preset"
        style={{ marginBottom: 24 }}
      >
        <div className="cw-quota-meter">
          <div className="cw-quota-meter__head">
            <div className="nb-row" style={{ gap: 8 }}>
              <strong id="judul-kuota-preset" className="nb-display">
                Kuota Preset Watermark Akun
              </strong>
              {!isAuthenticated ? (
                <NbBadge variant="purple">Mode Tamu · Contoh</NbBadge>
              ) : null}
            </div>
            <span className="cw-tabular">
              <strong>
                {usage.preset_count} / {usage.max_presets} preset terpakai
              </strong>{" "}
              · Maks {Math.round(MAX_WATERMARK_PRESET_BYTES / (1024 * 1024))} MB per preset
            </span>
          </div>
          <div
            className="nb-progress nb-progress--purple"
            role="progressbar"
            aria-valuenow={quotaPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Pemakaian kuota ${usage.preset_count} dari ${usage.max_presets} preset`}
          >
            <span style={{ width: `${quotaPercent}%` }} />
          </div>
          <span style={{ fontSize: "var(--vk-text-xs)", color: "var(--vk-color-muted)" }}>
            {isAuthenticated
              ? "Berkas disimpan di bucket privat akun dan diakses memakai signed URL berumur pendek."
              : "Anda melihat contoh galeri dalam Mode Tamu. Masuk akun untuk menyimpan hingga 20 preset privat."}
          </span>
        </div>
      </section>

      {/* Active Status Boxes */}
      {loading ? (
        <div
          className="cw-state-box"
          data-state="loading"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 24 }}
        >
          <strong>Memuat Galeri Preset Privat</strong>
          <span>
            Menyiapkan signed URL berumur pendek untuk pratinjau Preset Watermark
            milik akun Anda.
          </span>
        </div>
      ) : null}

      {errorBanner ? (
        <div
          className="cw-state-box"
          data-state="error"
          role="alert"
          style={{ marginBottom: 24 }}
        >
          <strong style={{ color: "var(--vk-color-danger)" }}>
            {errorBanner.title}
          </strong>
          <span>{errorBanner.message}</span>
        </div>
      ) : null}

      {successBanner ? (
        <div
          className="cw-state-box"
          data-state="success"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 24 }}
        >
          <strong style={{ color: "var(--vk-color-success)" }}>
            {successBanner.title}
          </strong>
          <span>{successBanner.message}</span>
        </div>
      ) : null}

      {/* Gallery Grid or Empty State */}
      <section aria-labelledby="judul-galeri-preset">
        <div
          className="nb-row"
          style={{ justifyContent: "space-between", marginBottom: 16 }}
        >
          <h2
            id="judul-galeri-preset"
            style={{ fontSize: "var(--vk-text-xl)", margin: 0 }}
          >
            Daftar Preset Tersimpan
          </h2>
          {!isAuthenticated ? (
            <NbBadge variant="blue">Contoh Pratinjau</NbBadge>
          ) : (
            <span className="cw-tabular" style={{ fontSize: "var(--vk-text-sm)", color: "var(--vk-color-muted)" }}>
              {items.length} item ditampilkan
            </span>
          )}
        </div>

        {!loading && items.length === 0 ? (
          <div className="cw-state-box" data-state="empty">
            <strong>Belum Ada Preset Watermark</strong>
            <span>
              Unggah file PNG transparan, JPG, atau WebP agar dapat dipasang sekali
              klik di editor.
            </span>
            <div>
              <NbButton type="button" size="sm" onClick={handleOpenAdd}>
                Unggah Preset Pertama
              </NbButton>
            </div>
          </div>
        ) : (
          <div className="cw-card-grid">
            {items.map((item, idx) => {
              const headTone = CARD_HEAD_TONES[idx % CARD_HEAD_TONES.length];
              const isBusy = busyId === item.id;
              return (
                <article key={item.id} className="nb-card">
                  <div
                    className={`nb-card__head ${headTone}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <strong className="nb-display">{item.name}</strong>
                    {item.is_default ? (
                      <NbBadge>Preset Default</NbBadge>
                    ) : !isAuthenticated ? (
                      <NbBadge variant="purple">Contoh</NbBadge>
                    ) : null}
                  </div>

                  <div className="cw-checker cw-preset-preview nb-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.preview_url}
                      alt={`Pratinjau Preset Watermark ${item.name} di atas latar transparansi.`}
                    />
                  </div>

                  <div className="cw-preset-meta cw-tabular">
                    <span>{formatMimeLabel(item.mime_type)}</span>
                    <span>· {item.width} x {item.height} px</span>
                    <span>· {formatBytes(item.file_size_bytes)}</span>
                  </div>

                  <div className="cw-preset-actions">
                    <Link
                      href={`/editor?preset=${encodeURIComponent(item.id)}`}
                      className="nb-btn nb-btn--blue nb-btn--sm"
                    >
                      Pakai di Editor
                    </Link>
                    {item.is_default ? (
                      <NbButton
                        type="button"
                        variant="white"
                        size="sm"
                        disabled
                      >
                        Sudah Default
                      </NbButton>
                    ) : (
                      <NbButton
                        type="button"
                        variant="green"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleSetDefault(item)}
                      >
                        {isBusy ? "Menyimpan..." : "Jadikan Default"}
                      </NbButton>
                    )}
                    <NbButton
                      type="button"
                      variant="purple"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleOpenEdit(item)}
                    >
                      Ubah
                    </NbButton>
                    <NbButton
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        if (!isAuthenticated) {
                          setGuestModalOpen(true);
                          return;
                        }
                        setDeleteTarget(item);
                      }}
                    >
                      Hapus
                    </NbButton>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Tambah Preset */}
      <NbModal
        open={addOpen}
        onClose={() => !addSubmitting && setAddOpen(false)}
        title="Unggah Preset Watermark Baru"
      >
        <form onSubmit={handleCreatePreset} className="vk-form-grid">
          <div className="nb-field">
            <label htmlFor="f-tambah-nama-preset" className="nb-label">
              Nama Preset
            </label>
            <NbInput
              id="f-tambah-nama-preset"
              type="text"
              placeholder="Masukkan nama preset baru"
              value={addName}
              maxLength={80}
              required
              onChange={(e) => setAddName(e.target.value)}
            />
          </div>

          <div className="nb-field">
            <label htmlFor="f-tambah-file-preset" className="nb-label">
              File Watermark Custom (PNG/JPG/WebP, maks 10 MB)
            </label>
            <input
              id="f-tambah-file-preset"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="nb-input"
              style={{ padding: 6 }}
              required
              onChange={(e) => setAddFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <label className="nb-check">
            <input
              type="checkbox"
              className="nb-check"
              checked={addDefault}
              onChange={(e) => setAddDefault(e.target.checked)}
            />
            <span>Tetapkan sebagai Preset Default</span>
          </label>

          <div className="vk-modal-foot" style={{ padding: 0, borderTop: 0, marginTop: 8 }}>
            <NbButton
              type="button"
              variant="white"
              disabled={addSubmitting}
              onClick={() => setAddOpen(false)}
            >
              Batal
            </NbButton>
            <NbButton type="submit" variant="green" disabled={addSubmitting}>
              {addSubmitting ? "Mengunggah..." : "Simpan Preset Baru"}
            </NbButton>
          </div>
        </form>
      </NbModal>

      {/* Modal Ubah Preset */}
      <NbModal
        open={Boolean(editTarget)}
        onClose={() => !editSubmitting && setEditTarget(null)}
        title="Ubah Detail Preset Watermark"
      >
        <form onSubmit={handleSaveEdit} className="vk-form-grid">
          <div className="nb-field">
            <label htmlFor="f-ubah-nama-preset" className="nb-label">
              Nama Preset
            </label>
            <NbInput
              id="f-ubah-nama-preset"
              type="text"
              value={editName}
              maxLength={80}
              required
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>

          <label className="nb-check">
            <input
              type="checkbox"
              className="nb-check"
              checked={editDefault}
              onChange={(e) => setEditDefault(e.target.checked)}
            />
            <span>Jadikan Preset Default saat membuka editor</span>
          </label>

          <div className="vk-modal-foot" style={{ padding: 0, borderTop: 0, marginTop: 8 }}>
            <NbButton
              type="button"
              variant="white"
              disabled={editSubmitting}
              onClick={() => setEditTarget(null)}
            >
              Batal
            </NbButton>
            <NbButton type="submit" variant="blue" disabled={editSubmitting}>
              {editSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
            </NbButton>
          </div>
        </form>
      </NbModal>

      {/* Modal Konfirmasi Hapus (.vk-confirm) */}
      <NbModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleteSubmitting && setDeleteTarget(null)}
        title={
          deleteTarget
            ? `Hapus Preset "${deleteTarget.name}"?`
            : "Hapus Preset Watermark?"
        }
        variant="confirm"
        footer={
          <>
            <NbButton
              type="button"
              variant="white"
              disabled={deleteSubmitting}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </NbButton>
            <NbButton
              type="button"
              variant="danger"
              disabled={deleteSubmitting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleteSubmitting ? "Menghapus..." : "Hapus Preset"}
            </NbButton>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Menghapus preset <strong>{deleteTarget?.name}</strong> akan menghapus
          file gambar watermark dari ruang penyimpanan privat dan daftar Preset
          Saya. Hasil Watermark yang sudah diekspor sebelumnya tidak ikut terhapus.
        </p>
      </NbModal>

      <GuestUpgradeModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        reason="preset"
        nextPath="/presets"
      />
    </AppShell>
  );
}
