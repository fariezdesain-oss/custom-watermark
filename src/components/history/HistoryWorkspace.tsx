"use client";

import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Film,
  Image as ImageIcon,
  Loader2,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ForensicVerifyModal } from "@/components/editor/ForensicVerifyModal";
import { CelModal } from "@/components/layout/CelModal";
import { StudioTopbar } from "@/components/layout/StudioTopbar";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import { SakugaButton } from "@/components/sakuga/SakugaButton";
import { USER_STORAGE_QUOTA_BYTES } from "@/core/constants";
import type { ClientQuotaUsage } from "@/lib/preset-client";
import {
  deleteResultClient,
  encodeWatermarkConfigParam,
  fetchUserResultsClient,
  getResultDownloadUrlClient,
  type ClientResultItem,
} from "@/lib/results-client";
import { useStudioTheme } from "@/lib/theme";

type MediaTabFilter = "all" | "image" | "video";

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return "MP4";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getConfigModeLabel(snapshot: unknown): string {
  if (
    snapshot &&
    typeof snapshot === "object" &&
    "mode" in snapshot &&
    (snapshot as { mode?: unknown }).mode === "tiling"
  ) {
    return "Tiling";
  }
  return "Single";
}

function buildReuseHref(item: ClientResultItem): string {
  const basePath = item.media_type === "video" ? "/editor/video" : "/editor";
  const encoded = encodeWatermarkConfigParam(item.config_snapshot);
  const queryParts: string[] = [];
  if (encoded) queryParts.push(`config=${encoded}`);
  if (item.watermark_id) {
    queryParts.push(`preset=${encodeURIComponent(item.watermark_id)}`);
  }
  return queryParts.length > 0 ? `${basePath}?${queryParts.join("&")}` : basePath;
}

const HISTORY_PAGE_SIZE = 24;

/**
 * Interactive Account History Workspace rendered at `/history`.
 */
export function HistoryWorkspace() {
  const { theme, toggleLightDark } = useStudioTheme();
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [items, setItems] = useState<ClientResultItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [usage, setUsage] = useState<ClientQuotaUsage>({
    used_bytes: 0,
    storage_quota_bytes: USER_STORAGE_QUOTA_BYTES,
    preset_count: 0,
    max_presets: 20,
  });
  const [mediaFilter, setMediaFilter] = useState<MediaTabFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClientResultItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const mountedRef = useRef(true);
  const serverPaginatedRef = useRef(false);
  const skipNextQueryEffectRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    fetchUserResultsClient({ limit: HISTORY_PAGE_SIZE, offset: 0 })
      .then((data) => {
        if (!mountedRef.current) return;
        serverPaginatedRef.current = data.total > data.items.length;
        skipNextQueryEffectRef.current = true;
        setItems(data.items);
        setTotalItems(data.total);
        setUsage(data.usage);
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return;
        setFeedback({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "Gagal memuat riwayat hasil tersimpan.",
        });
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false);
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!serverPaginatedRef.current) return;
    if (skipNextQueryEffectRef.current) {
      skipNextQueryEffectRef.current = false;
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoadingMore(true);
      fetchUserResultsClient({
        mediaType: mediaFilter === "all" ? undefined : mediaFilter,
        q: searchQuery.trim() || undefined,
        limit: HISTORY_PAGE_SIZE,
        offset: 0,
      })
        .then((data) => {
          if (cancelled || !mountedRef.current) return;
          setItems(data.items);
          setTotalItems(data.total);
          setUsage(data.usage);
        })
        .catch(() => {
          // Keep current visible items on transient search/filter fetch failures.
        })
        .finally(() => {
          if (!cancelled && mountedRef.current) setLoadingMore(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mediaFilter, searchQuery]);

  const handleLoadMore = async () => {
    if (loadingMore || items.length >= totalItems) return;
    setLoadingMore(true);
    setFeedback(null);
    try {
      const data = await fetchUserResultsClient({
        mediaType: mediaFilter === "all" ? undefined : mediaFilter,
        q: searchQuery.trim() || undefined,
        limit: HISTORY_PAGE_SIZE,
        offset: items.length,
      });
      if (!mountedRef.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((row) => row.id));
        const next = data.items.filter((row) => !seen.has(row.id));
        return [...prev, ...next];
      });
      setTotalItems(data.total);
      setUsage(data.usage);
    } catch (error) {
      if (!mountedRef.current) return;
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Gagal memuat halaman riwayat berikutnya.",
      });
    } finally {
      if (mountedRef.current) setLoadingMore(false);
    }
  };

  const counts = useMemo(() => {
    let image = 0;
    let video = 0;
    for (const item of items) {
      if (item.media_type === "video") video += 1;
      else image += 1;
    }
    return { all: items.length, image, video };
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

  const usedPercent = Math.min(
    100,
    Math.round(
      (usage.used_bytes / Math.max(1, usage.storage_quota_bytes)) * 100,
    ),
  );

  const handleRedownload = async (item: ClientResultItem) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const signed = await getResultDownloadUrlClient(item.id);
      const anchor = document.createElement("a");
      anchor.href = signed.download_url;
      anchor.download = signed.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setFeedback({
        type: "success",
        message: `Unduhan "${signed.filename}" dimulai memakai signed URL privat.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Gagal mengunduh ulang file riwayat.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setFeedback(null);
    try {
      const res = await deleteResultClient(deleteTarget.id);
      setItems((prev) => prev.filter((row) => row.id !== res.deleted_id));
      setTotalItems((prev) => Math.max(0, prev - 1));
      setUsage(res.usage);
      setFeedback({
        type: "success",
        message: `File "${deleteTarget.original_filename}" dihapus. Kuota akun diperbarui menjadi ${formatBytesMb(res.usage.used_bytes)} dari ${Math.round(res.usage.storage_quota_bytes / (1024 * 1024))} MB.`,
      });
      setDeleteTarget(null);
    } catch (error) {
      setFeedback({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Gagal menghapus file riwayat.",
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <StudioTopbar
        theme={theme}
        onToggleTheme={toggleLightDark}
        rightSlot={
          <span className="cel-badge cel-mono">
            {formatBytesMb(usage.used_bytes)} /{" "}
            {Math.round(usage.storage_quota_bytes / (1024 * 1024))} MB
          </span>
        }
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <ScrollWordHeading
              as="h1"
              className="text-2xl font-extrabold sm:text-3xl"
              style={{ fontFamily: "var(--vk-font-display)" }}
            >
              Riwayat Hasil Tersimpan
            </ScrollWordHeading>
            <p className="mt-1.5 text-sm text-[var(--vk-color-muted)]">
              Hasil watermark yang disimpan ke akun tersedia selama 30 hari di
              storage privat untuk diunduh ulang atau dipakai ulang
              pengaturannya.
            </p>
          </div>

          <CelMotionCard
            as="section"
            immediate
            delay={0.05}
            ariaLabel="Kuota penyimpanan akun"
            className="w-full max-w-xs p-4"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
              <span>Kuota Penyimpanan Akun</span>
              <span className="cel-mono">
                {formatBytesMb(usage.used_bytes)} /{" "}
                {Math.round(usage.storage_quota_bytes / (1024 * 1024))} MB
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Penggunaan kuota ${formatBytesMb(usage.used_bytes)} dari 250 MB`}
              aria-valuenow={usedPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-2 h-3 overflow-hidden rounded-full border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)]"
            >
              <div
                className="h-full rounded-full bg-[var(--sk-acc)] transition-all duration-200"
                style={{ width: `${usedPercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[var(--vk-color-muted)]">
              Retensi otomatis 30 hari untuk file hasil &amp; thumbnail WebP.
            </p>
          </CelMotionCard>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter tipe media riwayat"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: "all", label: `Semua (${counts.all})` },
                { id: "image", label: `Gambar (${counts.image})` },
                { id: "video", label: `Video MP4 (${counts.video})` },
              ] as const
            ).map((tab) => {
              const active = mediaFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMediaFilter(tab.id)}
                  className={`inline-flex min-h-11 items-center rounded-xl border-2 px-4 text-xs font-extrabold transition-transform ${
                    active
                      ? "border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] text-[#1D1A4A] shadow-[3px_3px_0_var(--sk-ink)]"
                      : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => setVerifyModalOpen(true)}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-3.5 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] sm:w-auto"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Cek Forensik</span>
            </button>

            <div className="relative w-full sm:w-64">
              <label htmlFor="history-search" className="sr-only">
                Cari nama file riwayat
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--vk-color-muted)]"
                aria-hidden="true"
              />
              <input
                id="history-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari nama file..."
                className="cel-input pl-9"
              />
            </div>
          </div>
        </div>

        {feedback ? (
          <div
            data-state={feedback.type}
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mb-5 flex items-start gap-2.5 rounded-xl border-2 p-3.5 text-sm ${
              feedback.type === "error"
                ? "border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 text-[var(--vk-color-danger)]"
                : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]"
            }`}
          >
            {feedback.type === "error" ? (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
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
            immediate
            hoverStyle="none"
            className="flex items-center gap-3 p-6 text-sm"
          >
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <div data-state="loading" role="status">
              <strong>Memuat riwayat hasil:</strong> Mengambil daftar file,
              thumbnail WebP, dan kuota penyimpanan akun Anda.
            </div>
          </CelMotionCard>
        ) : filteredItems.length === 0 ? (
          <CelMotionCard
            immediate
            className="grid gap-3 p-6 text-center sm:p-8"
          >
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <ScrollWordHeading as="h2" className="text-base font-extrabold">
              {items.length === 0
                ? "Belum ada hasil watermark yang disimpan ke akun"
                : "Tidak ada file yang cocok dengan filter pencarian"}
            </ScrollWordHeading>
            <p
              data-state="empty"
              className="mx-auto max-w-md text-sm text-[var(--vk-color-muted)]"
            >
              {items.length === 0
                ? 'Saat mengekspor di Editor Gambar atau Video, klik tombol "Simpan ke Akun" agar hasilnya tersimpan selama 30 hari.'
                : "Coba ubah kata kunci pencarian atau pilih tab Semua untuk melihat seluruh riwayat."}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-3">
              <Link
                href="/editor"
                className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] px-4 text-xs font-extrabold text-[#1D1A4A] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
              >
                Buka Editor Gambar
              </Link>
              <Link
                href="/editor/video"
                className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] no-underline"
              >
                Buka Editor Video
              </Link>
            </div>
          </CelMotionCard>
        ) : (
          <section
            aria-label="Daftar file riwayat watermark"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredItems.map((item, idx) => {
              const modeLabel = getConfigModeLabel(item.config_snapshot);
              const metaDetail =
                item.media_type === "video"
                  ? `${item.width && item.height ? `${item.width}x${item.height}` : "MP4"} · ${formatDuration(item.duration_seconds)} · ${formatBytesMb(item.file_size_bytes)}`
                  : `${item.width ?? "-"}x${item.height ?? "-"} px · ${formatBytesMb(item.file_size_bytes)}`;

              return (
                <CelMotionCard
                  key={item.id}
                  as="article"
                  delay={Math.min(idx, 8) * 0.05}
                  className="flex flex-col justify-between gap-4 p-4"
                >
                  <div>
                    <div className="relative mb-3 aspect-video overflow-hidden rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)]">
                      {item.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.thumbnail_url}
                          alt={`Thumbnail ${item.original_filename}`}
                          width={400}
                          height={225}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--vk-color-muted)]">
                          {item.media_type === "video" ? (
                            <Film className="h-8 w-8" aria-hidden="true" />
                          ) : (
                            <ImageIcon className="h-8 w-8" aria-hidden="true" />
                          )}
                        </div>
                      )}

                      <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-1.5">
                        <span className="cel-badge bg-[var(--vk-color-surface)]/95">
                          {item.output_format.toUpperCase()} · {modeLabel}
                        </span>
                        <span className="cel-badge bg-[var(--vk-color-surface)]/95">
                          Sisa {item.days_remaining} hari
                        </span>
                      </div>
                    </div>

                    <ScrollWordHeading
                      as="h2"
                      className="truncate text-base font-extrabold"
                    >
                      {item.original_filename}
                    </ScrollWordHeading>
                    <p className="cel-mono mt-1 text-xs text-[var(--vk-color-muted)]">
                      {metaDetail}
                    </p>
                  </div>

                  <div className="grid gap-2">
                    <SakugaButton
                      variant="primary"
                      fullWidth
                      disabled={busyId === item.id}
                      onClick={() => void handleRedownload(item)}
                    >
                      {busyId === item.id ? "Menyiapkan..." : "Unduh Ulang"}
                    </SakugaButton>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href={buildReuseHref(item)}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[var(--vk-color-text)] no-underline"
                      >
                        <SlidersHorizontal
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Pakai Pengaturan</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--vk-color-danger)] bg-[var(--vk-color-surface)] px-3 py-1.5 text-center text-xs font-extrabold leading-tight text-[var(--vk-color-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </CelMotionCard>
              );
            })}
          </section>
        )}

        {!loading && items.length < totalItems ? (
          <div className="mt-6 flex flex-col items-center gap-2">
            <p className="cel-mono text-xs text-[var(--vk-color-muted)]">
              Menampilkan {items.length} dari {totalItems} hasil tersimpan
            </p>
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              className="cel-press-btn inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-5 text-xs font-extrabold text-[var(--vk-color-text)] shadow-[3px_3px_0_var(--sk-soft)] disabled:opacity-50"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Memuat Riwayat Lainnya...</span>
                </>
              ) : (
                <span>Muat Lebih Banyak ({totalItems - items.length} lagi)</span>
              )}
            </button>
          </div>
        ) : null}
      </main>

      <CelModal
        open={Boolean(deleteTarget)}
        title="Hapus File Riwayat Permanen?"
        onClose={() => !deleteBusy && setDeleteTarget(null)}
      >
        <div className="grid gap-4">
          <p className="text-sm">
            Anda akan menghapus file{" "}
            <strong>{deleteTarget?.original_filename}</strong> dari penyimpanan
            privat akun Anda.
          </p>
          <p className="text-xs text-[var(--vk-color-muted)]">
            Tindakan ini membebaskan ruang kuota sebesar{" "}
            <strong className="cel-mono">
              {deleteTarget ? formatBytesMb(deleteTarget.file_size_bytes) : "0 MB"}
            </strong>{" "}
            dan file tidak dapat diunduh ulang lagi.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => setDeleteTarget(null)}
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-xs font-bold"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-danger-bg)] px-4 text-xs font-extrabold text-[var(--vk-color-danger-contrast)]"
            >
              {deleteBusy ? "Menghapus..." : "Hapus Permanen"}
            </button>
          </div>
        </div>
      </CelModal>

      <ForensicVerifyModal
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
      />
    </div>
  );
}
