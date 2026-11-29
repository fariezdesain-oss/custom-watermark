"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DEFAULT_WATERMARK_CONFIG,
  type PositionPreset,
  type QuotaUsage,
  type ResultHistoryItem,
  type WatermarkConfig,
} from "@/core/domain";
import { AppShell } from "@/components/layout/AppShell";
import { EditorTopbarActions } from "@/components/editor/EditorTopbarActions";
import { GuestUpgradeModal } from "@/components/auth/GuestUpgradeModal";
import { NbBadge, NbButton, NbInput, NbModal } from "@/components/ui";
import { readApiErrorMessage } from "@/lib/auth-client";

export interface HistoryViewProps {
  isAuthenticated: boolean;
  initialItems?: ResultHistoryItem[];
  initialUsage?: QuotaUsage;
  skipInitialFetch?: boolean;
}

const DEFAULT_USAGE: QuotaUsage = {
  used_bytes: 0,
  storage_quota_bytes: 262_144_000,
  preset_count: 0,
  max_presets: 20,
};

const SAMPLE_THUMBS = {
  jpg:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180"><rect width="320" height="180" fill="#EBF3FF"/><rect x="20" y="20" width="120" height="140" fill="#FFFFFF" stroke="#161616" stroke-width="2.5"/><rect x="34" y="34" width="92" height="72" fill="#6FA8FF" stroke="#161616" stroke-width="2"/><rect x="156" y="20" width="144" height="140" fill="#FFFFFF" stroke="#161616" stroke-width="2.5"/><circle cx="228" cy="70" r="24" fill="#FF7AB6" stroke="#161616" stroke-width="2"/><rect x="184" y="114" width="104" height="34" fill="#FFD93D" stroke="#161616" stroke-width="2"/><text x="236" y="135" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="11" font-weight="700" fill="#161616">TOKO UTAMA</text></svg>`,
    ),
  mp4:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180"><rect width="320" height="180" fill="#212832"/><rect x="26" y="20" width="268" height="140" fill="#FBF9F3" stroke="#FFFFFF" stroke-width="2"/><circle cx="160" cy="90" r="26" fill="#B69CFF" stroke="#161616" stroke-width="2.5"/><path d="M153 78 L173 90 L153 102 Z" fill="#161616"/><rect x="184" y="114" width="96" height="32" fill="#FFD93D" stroke="#161616" stroke-width="2"/><text x="232" y="134" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="10" font-weight="700" fill="#161616">WATERMARK</text></svg>`,
    ),
  webp:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180"><rect width="320" height="180" fill="#EAFBF2"/><rect x="24" y="24" width="272" height="132" fill="#FFFFFF" stroke="#161616" stroke-width="2.5"/><g transform="rotate(-18 160 90)"><rect x="52" y="46" width="84" height="22" fill="#FFD93D" stroke="#161616" stroke-width="2"/><rect x="176" y="46" width="84" height="22" fill="#6FA8FF" stroke="#161616" stroke-width="2"/><rect x="114" y="102" width="84" height="22" fill="#5EE0A0" stroke="#161616" stroke-width="2"/></g></svg>`,
    ),
};

const GUEST_SAMPLE_ITEMS: ResultHistoryItem[] = [
  {
    id: "00000000-0000-4000-8000-000000000201",
    media_type: "image",
    original_filename: "katalog-produk-wm.jpg",
    output_format: "jpg",
    file_size_bytes: Math.round(3.4 * 1024 * 1024),
    width: 2400,
    height: 1600,
    duration_seconds: null,
    config_snapshot: {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "bottom-right",
      scalePercent: 28,
      opacity: 85,
      rotationDeg: 0,
    },
    thumbnail_url: SAMPLE_THUMBS.jpg,
    created_at: "2026-11-27T09:00:00.000Z",
    expires_at: "2026-12-27T09:00:00.000Z",
    days_remaining: 28,
  },
  {
    id: "00000000-0000-4000-8000-000000000202",
    media_type: "video",
    original_filename: "reel-produk-wm.mp4",
    output_format: "mp4",
    file_size_bytes: Math.round(41.2 * 1024 * 1024),
    width: 1920,
    height: 1080,
    duration_seconds: 102,
    config_snapshot: {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "single",
      positionPreset: "bottom-right",
      scalePercent: 26,
      opacity: 90,
      rotationDeg: 0,
    },
    thumbnail_url: SAMPLE_THUMBS.mp4,
    created_at: "2026-11-18T09:00:00.000Z",
    expires_at: "2026-12-18T09:00:00.000Z",
    days_remaining: 19,
  },
  {
    id: "00000000-0000-4000-8000-000000000203",
    media_type: "image",
    original_filename: "banner-promo-wm.webp",
    output_format: "webp",
    file_size_bytes: Math.round(23.4 * 1024 * 1024),
    width: 1600,
    height: 900,
    duration_seconds: null,
    config_snapshot: {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: "tiling",
      tileSpacingPercent: 24,
      scalePercent: 18,
      opacity: 60,
      rotationDeg: -18,
    },
    thumbnail_url: SAMPLE_THUMBS.webp,
    created_at: "2026-11-02T09:00:00.000Z",
    expires_at: "2026-12-02T09:00:00.000Z",
    days_remaining: 3,
  },
];

const CARD_HEAD_TONES = [
  "nb-card__head--blue",
  "nb-card__head--purple",
  "nb-card__head--green",
] as const;

const SNAPSHOT_TONES = [
  "",
  "cw-snapshot-box--purple",
  "cw-snapshot-box--green",
] as const;

const POSITION_LABELS: Record<PositionPreset, string> = {
  "top-left": "Kiri Atas",
  "top-right": "Kanan Atas",
  "bottom-left": "Kiri Bawah",
  "bottom-right": "Kanan Bawah",
  center: "Tengah",
  custom: "Kustom",
};

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

function formatSizeDetailed(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatConfigSnapshot(cfg: WatermarkConfig): string {
  if (cfg.mode === "tiling") {
    return `Mode Tiling · Jarak ${cfg.tileSpacingPercent}% · Ukuran ${cfg.scalePercent}% · Opacity ${cfg.opacity}% · Rotasi ${cfg.rotationDeg} deg`;
  }
  return `Mode Single · ${POSITION_LABELS[cfg.positionPreset]} · Ukuran ${cfg.scalePercent}% · Opacity ${cfg.opacity}% · Rotasi ${cfg.rotationDeg} deg`;
}

export function HistoryView({
  isAuthenticated,
  initialItems,
  initialUsage,
  skipInitialFetch = false,
}: HistoryViewProps) {
  const router = useRouter();

  const [items, setItems] = useState<ResultHistoryItem[]>(
    () => initialItems ?? (isAuthenticated ? [] : GUEST_SAMPLE_ITEMS),
  );
  const [usage, setUsage] = useState<QuotaUsage>(() => {
    if (initialUsage) return initialUsage;
    if (!isAuthenticated) {
      const sampleBytes = GUEST_SAMPLE_ITEMS.reduce(
        (sum, item) => sum + item.file_size_bytes,
        0,
      );
      return {
        used_bytes: sampleBytes,
        storage_quota_bytes: 250 * 1024 * 1024,
        preset_count: 3,
        max_presets: 20,
      };
    }
    return DEFAULT_USAGE;
  });

  const [mediaFilter, setMediaFilter] = useState<"all" | "image" | "video">(
    "all",
  );
  const [searchQuery, setSearchQuery] = useState("");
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
  const [deleteTarget, setDeleteTarget] = useState<ResultHistoryItem | null>(
    null,
  );
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || initialItems || skipInitialFetch) return;
    let cancelled = false;

    fetch("/api/results", { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          const msg = await readApiErrorMessage(
            response,
            "Gagal memuat riwayat hasil tersimpan.",
          );
          if (!cancelled) {
            setErrorBanner({
              title: "Gagal Memuat Riwayat Hasil",
              message: msg,
            });
          }
          return;
        }
        const data = (await response.json()) as {
          items: ResultHistoryItem[];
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
            message: "Tidak dapat terhubung ke server untuk memuat Riwayat.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, initialItems, skipInitialFetch]);

  const counts = useMemo(() => {
    const imgCount = items.filter((i) => i.media_type === "image").length;
    const vidCount = items.filter((i) => i.media_type === "video").length;
    return { all: items.length, image: imgCount, video: vidCount };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (mediaFilter !== "all" && item.media_type !== mediaFilter) {
        return false;
      }
      if (q && !item.original_filename.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, mediaFilter, searchQuery]);

  const quotaPercent = useMemo(() => {
    if (usage.storage_quota_bytes <= 0) return 0;
    return Math.min(
      100,
      Math.round((usage.used_bytes / usage.storage_quota_bytes) * 100),
    );
  }, [usage.used_bytes, usage.storage_quota_bytes]);

  const handleDownloadResult = async (item: ResultHistoryItem) => {
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }

    setBusyId(item.id);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const response = await fetch(`/api/results/${item.id}/download`);
      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Signed URL unduhan gagal diterbitkan.",
        );
        setErrorBanner({
          title: "Tautan Unduhan Kedaluwarsa atau Gagal",
          message: msg,
        });
        return;
      }
      const data = (await response.json()) as {
        download_url: string;
        filename: string;
        expires_in_seconds: number;
      };

      const link = document.createElement("a");
      link.href = data.download_url;
      link.download = data.filename;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();

      setSuccessBanner({
        title: "Signed URL Unduhan Siap",
        message: `Unduhan "${data.filename}" dimulai (berlaku ${Math.round(data.expires_in_seconds / 60)} menit).`,
      });
    } catch {
      setErrorBanner({
        title: "Koneksi Gagal",
        message: "Gagal menghubungi server untuk menerbitkan signed URL.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReuseSettings = (item: ResultHistoryItem) => {
    try {
      window.sessionStorage.setItem(
        "cw-reuse-config",
        JSON.stringify(item.config_snapshot),
      );
    } catch {
      // Ignore storage quota errors
    }
    router.push(item.media_type === "video" ? "/editor/video?reuse=1" : "/editor?reuse=1");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isAuthenticated) return;
    setDeleteSubmitting(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const response = await fetch(`/api/results/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Gagal menghapus hasil watermark.",
        );
        setErrorBanner({
          title: "Gagal Menghapus Hasil",
          message: msg,
        });
        return;
      }
      const data = (await response.json()) as {
        deleted_id: string;
        usage: QuotaUsage;
      };
      const deletedName = deleteTarget.original_filename;
      setItems((prev) => prev.filter((row) => row.id !== data.deleted_id));
      setUsage(data.usage);
      setDeleteTarget(null);
      setSuccessBanner({
        title: "Hasil Watermark Dihapus",
        message: `File "${deletedName}" dihapus permanen dari storage privat dan kuota akun diperbarui.`,
      });
    } catch {
      setErrorBanner({
        title: "Koneksi Gagal",
        message: "Tidak dapat menghapus hasil karena gangguan jaringan.",
      });
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Editor", href: "/editor" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history", active: true, tone: "pink" },
        { label: "Pengaturan", href: "/settings" },
      ]}
      actions={<EditorTopbarActions isAuthenticated={isAuthenticated} />}
      footerText="Custom Watermark · Retensi Privat 30 Hari"
      footerLinks={[
        { label: "Editor Gambar", href: "/editor" },
        { label: "Editor Video", href: "/editor/video" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Pengaturan", href: "/settings" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Riwayat Hasil Tersimpan</h1>
          <p>
            Unduh ulang Hasil Watermark privat lewat signed URL berumur pendek atau
            muat ulang Konfigurasi Watermark ke editor. Masa simpan otomatis berlaku
            30 hari.
          </p>
        </div>
        <Link href="/editor" className="nb-btn">
          Buat Watermark Baru
        </Link>
      </div>

      {/* Storage Quota Bar */}
      <section
        className="nb-card cw-quota-card"
        aria-labelledby="judul-kuota-riwayat"
        style={{ marginBottom: 24 }}
      >
        <div className="cw-quota-meter">
          <div className="cw-quota-meter__head">
            <div className="nb-row" style={{ gap: 8 }}>
              <strong id="judul-kuota-riwayat" className="nb-display">
                Kuota Penyimpanan Privat Akun
              </strong>
              {!isAuthenticated ? (
                <NbBadge variant="blue">Mode Tamu · Contoh</NbBadge>
              ) : null}
            </div>
            <span className="cw-tabular">
              <strong>
                {formatMb(usage.used_bytes)} / {formatMb(usage.storage_quota_bytes)}{" "}
                terpakai
              </strong>{" "}
              · Retensi otomatis 30 hari
            </span>
          </div>
          <div
            className="nb-progress"
            role="progressbar"
            aria-valuenow={quotaPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Pemakaian kuota penyimpanan ${formatMb(usage.used_bytes)} dari ${formatMb(usage.storage_quota_bytes)}`}
          >
            <span style={{ width: `${quotaPercent}%` }} />
          </div>
          <span
            style={{
              fontSize: "var(--vk-text-xs)",
              color: "var(--vk-color-muted)",
            }}
          >
            Berkas disimpan di prefix user privat (results/&#123;user_id&#125;/) dan
            dibersihkan otomatis setelah melewati tanggal kedaluwarsa.
          </span>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section
        className="cw-filter-bar nb-card"
        aria-label="Filter riwayat hasil"
      >
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className="nb-label" style={{ marginBottom: 6 }}>
            Jenis Media
          </legend>
          <div className="cw-choice-row">
            <label className="cw-choice-label nb-check">
              <input
                type="radio"
                name="filter-media"
                value="all"
                className="nb-radio"
                checked={mediaFilter === "all"}
                onChange={() => setMediaFilter("all")}
              />
              <span>Semua ({counts.all})</span>
            </label>
            <label className="cw-choice-label nb-check">
              <input
                type="radio"
                name="filter-media"
                value="image"
                className="nb-radio"
                checked={mediaFilter === "image"}
                onChange={() => setMediaFilter("image")}
              />
              <span>Gambar ({counts.image})</span>
            </label>
            <label className="cw-choice-label nb-check">
              <input
                type="radio"
                name="filter-media"
                value="video"
                className="nb-radio"
                checked={mediaFilter === "video"}
                onChange={() => setMediaFilter("video")}
              />
              <span>Video MP4 ({counts.video})</span>
            </label>
          </div>
        </fieldset>

        <div
          className="nb-field"
          style={{ flex: 1, minWidth: 220, maxWidth: 340 }}
        >
          <label htmlFor="cari-riwayat" className="nb-label">
            Cari Nama File
          </label>
          <NbInput
            id="cari-riwayat"
            type="search"
            placeholder="Ketik nama file hasil..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </section>

      {/* Status Feedback Banners */}
      {loading ? (
        <div
          className="cw-state-box"
          data-state="loading"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 24 }}
        >
          <strong>Memuat Daftar Hasil &amp; Thumbnail</strong>
          <span>
            Menyiapkan thumbnail WebP dan signed URL unduhan khusus untuk akun
            terautentikasi Anda.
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

      {/* History Card Grid */}
      <section aria-labelledby="judul-daftar-hasil">
        <div
          className="nb-row"
          style={{ justifyContent: "space-between", marginBottom: 16 }}
        >
          <h2
            id="judul-daftar-hasil"
            style={{ fontSize: "var(--vk-text-xl)", margin: 0 }}
          >
            Hasil Watermark Privat
          </h2>
          {!isAuthenticated ? (
            <NbBadge variant="purple">Contoh Pratinjau</NbBadge>
          ) : (
            <span
              className="cw-tabular"
              style={{ fontSize: "var(--vk-text-sm)", color: "var(--vk-color-muted)" }}
            >
              {filteredItems.length} item ditampilkan
            </span>
          )}
        </div>

        {!loading && filteredItems.length === 0 ? (
          <div className="cw-state-box" data-state="empty">
            <strong>Belum Ada Hasil Watermark Tersimpan</strong>
            <span>
              {items.length === 0
                ? "Setelah mengekspor gambar atau video, klik Simpan ke Akun di editor untuk menyimpannya selama 30 hari."
                : "Tidak ada hasil yang cocok dengan filter atau pencarian saat ini."}
            </span>
            <div>
              <Link href="/editor" className="nb-btn nb-btn--sm">
                Buka Editor Sekarang
              </Link>
            </div>
          </div>
        ) : (
          <div className="cw-card-grid">
            {filteredItems.map((item, idx) => {
              const headTone = CARD_HEAD_TONES[idx % CARD_HEAD_TONES.length];
              const snapTone = SNAPSHOT_TONES[idx % SNAPSHOT_TONES.length];
              const isBusy = busyId === item.id;
              const thumbSrc =
                item.thumbnail_url ??
                (item.media_type === "video"
                  ? SAMPLE_THUMBS.mp4
                  : SAMPLE_THUMBS.jpg);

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
                    <NbBadge
                      variant={item.media_type === "video" ? "blue" : "green"}
                    >
                      {item.media_type === "video" ? "Video" : "Gambar"} ·{" "}
                      {item.output_format.toUpperCase()}
                    </NbBadge>
                    <NbBadge variant="orange">
                      Sisa {item.days_remaining} hari
                    </NbBadge>
                  </div>

                  <div
                    className="cw-history-thumb nb-card"
                    style={{
                      padding: 0,
                      background:
                        item.media_type === "video" ? "#212832" : undefined,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbSrc}
                      alt={`Thumbnail hasil watermark ${item.original_filename}`}
                    />
                  </div>

                  <h3 style={{ fontSize: "var(--vk-text-lg)", marginBottom: 6 }}>
                    {item.original_filename}
                  </h3>
                  <p
                    className="cw-tabular"
                    style={{
                      fontSize: "var(--vk-text-xs)",
                      color: "var(--vk-color-muted)",
                      marginBottom: 12,
                    }}
                  >
                    {item.width && item.height
                      ? `${item.width} x ${item.height} px · `
                      : ""}
                    {item.duration_seconds !== null
                      ? `Durasi ${formatDuration(item.duration_seconds)} · `
                      : ""}
                    {formatSizeDetailed(item.file_size_bytes)}
                  </p>

                  <div className={`cw-snapshot-box ${snapTone} cw-tabular`}>
                    <strong>Snapshot Konfigurasi:</strong>
                    <br />
                    {formatConfigSnapshot(item.config_snapshot)}
                  </div>

                  <div className="cw-history-actions">
                    <NbButton
                      type="button"
                      variant="blue"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleDownloadResult(item)}
                    >
                      {isBusy ? "Menyiapkan..." : "Unduh Ulang"}
                    </NbButton>
                    <NbButton
                      type="button"
                      variant="green"
                      size="sm"
                      onClick={() => handleReuseSettings(item)}
                    >
                      Pakai Pengaturan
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

      {/* Modal Konfirmasi Hapus (.vk-confirm) */}
      <NbModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleteSubmitting && setDeleteTarget(null)}
        title={
          deleteTarget
            ? `Hapus Hasil "${deleteTarget.original_filename}"?`
            : "Hapus Hasil Watermark?"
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
              {deleteSubmitting ? "Menghapus..." : "Hapus Hasil"}
            </NbButton>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Menghapus <strong>{deleteTarget?.original_filename}</strong> (
          {deleteTarget ? formatSizeDetailed(deleteTarget.file_size_bytes) : "0 KB"}
          ) akan menghapus file hasil dan thumbnail-nya secara permanen dari
          storage privat akun dan membebaskan Kuota Penyimpanan Anda.
        </p>
      </NbModal>

      <GuestUpgradeModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        reason="result"
        nextPath="/history"
      />
    </AppShell>
  );
}
