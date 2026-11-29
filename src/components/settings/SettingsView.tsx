"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  ImageExportFormat,
  PositionPreset,
  Profile,
  QuotaUsage,
  ThemePreferenceValue,
  UserSettings,
  WatermarkMode,
} from "@/core/domain";
import { AppShell } from "@/components/layout/AppShell";
import { EditorTopbarActions } from "@/components/editor/EditorTopbarActions";
import { GuestUpgradeModal } from "@/components/auth/GuestUpgradeModal";
import {
  NbBadge,
  NbButton,
  NbCard,
  NbCardHead,
  NbInput,
  NbLinkButton,
  NbModal,
} from "@/components/ui";
import { useTheme } from "@/components/ui/ThemeProvider";
import { logoutWithApi, readApiErrorMessage } from "@/lib/auth-client";
import { usePwaInstallPrompt } from "@/lib/pwa-install";
import {
  clearFfmpegCache,
  inspectFfmpegCacheStatus,
  warmFfmpegCache,
} from "@/lib/sw-cache-policy";

export interface SettingsViewProps {
  isAuthenticated: boolean;
  initialProfile?: Profile;
  initialSettings?: UserSettings;
  initialUsage?: QuotaUsage;
}

const SAMPLE_PROFILE: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "akun@domain.com",
  display_name: "Pengguna Contoh",
  avatar_url: null,
  storage_quota_bytes: 250 * 1024 * 1024,
  max_presets: 20,
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-01T00:00:00.000Z",
};

const SAMPLE_SETTINGS: UserSettings = {
  user_id: "00000000-0000-4000-8000-000000000001",
  theme: "light",
  auto_save_results: true,
  default_watermark_id: null,
  default_mode: "single",
  default_position_preset: "bottom-right",
  default_x_ratio: 0.85,
  default_y_ratio: 0.85,
  default_scale_percent: 28,
  default_opacity: 85,
  default_margin_percent: 4,
  default_rotation_deg: 0,
  default_tile_spacing_percent: 25,
  default_image_format: "jpg",
  updated_at: "2026-11-01T00:00:00.000Z",
};

const SAMPLE_USAGE: QuotaUsage = {
  used_bytes: 68 * 1024 * 1024,
  storage_quota_bytes: 250 * 1024 * 1024,
  preset_count: 3,
  max_presets: 20,
};

function getInitials(name: string | null, email: string): string {
  const source = (name || email || "CW").trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && words[0] && words[1]) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

export function SettingsView({
  isAuthenticated,
  initialProfile,
  initialSettings,
  initialUsage,
}: SettingsViewProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const profile = initialProfile ?? SAMPLE_PROFILE;
  const settings = initialSettings ?? SAMPLE_SETTINGS;
  const usage = initialUsage ?? SAMPLE_USAGE;

  const [displayName, setDisplayName] = useState(
    profile.display_name ?? "Pengguna",
  );
  const [themePref, setThemePref] = useState<ThemePreferenceValue>(
    initialSettings?.theme ?? theme,
  );
  const [defaultMode, setDefaultMode] = useState<WatermarkMode>(
    settings.default_mode,
  );
  const [defaultPos, setDefaultPos] = useState<PositionPreset>(
    settings.default_position_preset === "custom"
      ? "bottom-right"
      : settings.default_position_preset,
  );
  const [defaultScale, setDefaultScale] = useState(
    settings.default_scale_percent,
  );
  const [defaultOpacity, setDefaultOpacity] = useState(
    settings.default_opacity,
  );
  const [defaultMargin, setDefaultMargin] = useState(
    settings.default_margin_percent,
  );
  const [defaultRotation, setDefaultRotation] = useState(
    settings.default_rotation_deg,
  );
  const [defaultTileSpacing, setDefaultTileSpacing] = useState(
    settings.default_tile_spacing_percent,
  );
  const [defaultFormat, setDefaultFormat] = useState<ImageExportFormat>(
    settings.default_image_format,
  );
  const [autoSave, setAutoSave] = useState(settings.auto_save_results);

  const [saveState, setSaveState] = useState<
    "idle" | "loading" | "error" | "success"
  >("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [pwaStatusMessage, setPwaStatusMessage] = useState(
    "Siap dipasang ke layar utama perangkat Android maupun desktop.",
  );
  const [ffmpegCacheMessage, setFfmpegCacheMessage] = useState(
    "Service Worker menyimpan aset WASM lokal agar export MP4 berikutnya tidak mengunduh ulang.",
  );
  const [ffmpegCacheBadge, setFfmpegCacheBadge] = useState<string>(
    "Siap Dicek",
  );
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);

  const { isInstalled, installing, promptInstall } = usePwaInstallPrompt();

  useEffect(() => {
    let cancelled = false;
    inspectFfmpegCacheStatus()
      .then((info) => {
        if (cancelled) return;
        if (!info.supported) {
          setFfmpegCacheBadge("Cache API Nonaktif");
          return;
        }
        setFfmpegCacheBadge(
          info.cachedCount === info.totalCount
            ? `Siap Offline (${info.cachedCount}/${info.totalCount} berkas)`
            : info.cachedCount > 0
              ? `Sebagian (${info.cachedCount}/${info.totalCount} berkas)`
              : `Belum Di-cache (0/${info.totalCount} berkas)`,
        );
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const storagePercent = useMemo(() => {
    if (usage.storage_quota_bytes <= 0) return 0;
    return Math.min(
      100,
      Math.round((usage.used_bytes / usage.storage_quota_bytes) * 100),
    );
  }, [usage.used_bytes, usage.storage_quota_bytes]);

  const presetPercent = useMemo(() => {
    if (usage.max_presets <= 0) return 0;
    return Math.min(
      100,
      Math.round((usage.preset_count / usage.max_presets) * 100),
    );
  }, [usage.preset_count, usage.max_presets]);

  const handleThemeChange = (nextTheme: ThemePreferenceValue) => {
    setThemePref(nextTheme);
    setTheme(nextTheme);
  };

  const handleRefreshFfmpegCache = async () => {
    setFfmpegCacheMessage("Memuat ulang aset FFmpeg.wasm lokal ke cache...");
    try {
      const stored = await warmFfmpegCache();
      setFfmpegCacheBadge(`Siap Offline (${stored}/4 berkas)`);
      setFfmpegCacheMessage(
        `${stored} berkas engine /vendor/ffmpeg/* terverifikasi tersimpan di cache browser.`,
      );
    } catch {
      setFfmpegCacheMessage(
        "Gagal memperbarui cache FFmpeg lokal. Coba muat ulang halaman.",
      );
    }
  };

  const handleClearFfmpegCache = async () => {
    try {
      await clearFfmpegCache();
      setFfmpegCacheBadge("Belum Di-cache (0/4 berkas)");
      setFfmpegCacheMessage(
        "Cache lokal FFmpeg.wasm dibersihkan. Aset akan diunduh ulang saat Anda membuka Editor Video.",
      );
    } catch {
      setFfmpegCacheMessage("Gagal membersihkan cache FFmpeg lokal.");
    }
  };

  const handlePwaPrompt = async () => {
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      setPwaStatusMessage(
        "Custom Watermark berhasil dipasang sebagai aplikasi PWA di perangkat Anda.",
      );
      return;
    }
    if (outcome === "dismissed") {
      setPwaStatusMessage(
        "Permintaan pemasangan dibatalkan. Anda dapat memasang kapan saja dari tombol ini atau menu browser.",
      );
      return;
    }
    setPwaStatusMessage(
      "Browser Anda tidak memicu dialog otomatis. Di Chrome Android pilih menu tiga titik -> Tambahkan ke Layar Utama; di iOS Safari pilih Bagikan -> Tambah ke Layar Utama.",
    );
  };

  const handleSubmitDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setGuestModalOpen(true);
      return;
    }

    setSaveState("loading");
    setSaveMessage(
      "Menyelaraskan Konfigurasi Watermark default dan preferensi tema ke profil akun Anda.",
    );

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim() || undefined,
          theme: themePref,
          auto_save_results: autoSave,
          default_mode: defaultMode,
          default_position_preset: defaultPos,
          default_scale_percent: defaultScale,
          default_opacity: defaultOpacity,
          default_margin_percent: defaultMargin,
          default_rotation_deg: defaultRotation,
          default_tile_spacing_percent: defaultTileSpacing,
          default_image_format: defaultFormat,
        }),
      });

      if (!response.ok) {
        const msg = await readApiErrorMessage(
          response,
          "Periksa koneksi internet Anda lalu kirim ulang formulir pengaturan default.",
        );
        setSaveState("error");
        setSaveMessage(msg);
        return;
      }

      setSaveState("success");
      setSaveMessage(
        "Perubahan langsung berlaku saat Anda membuka halaman Editor Gambar atau Editor Video.",
      );
    } catch {
      setSaveState("error");
      setSaveMessage(
        "Periksa koneksi internet Anda lalu kirim ulang formulir pengaturan default.",
      );
    }
  };

  const handleLogout = async (scope: "local" | "global") => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    setLogoutBusy(true);
    try {
      await logoutWithApi(scope);
      setLogoutAllOpen(false);
      router.push("/login");
      router.refresh();
    } catch {
      setLogoutAllOpen(false);
      setSaveState("error");
      setSaveMessage("Gagal mencabut session saat ini. Coba lagi.");
    } finally {
      setLogoutBusy(false);
    }
  };

  return (
    <AppShell
      navItems={[
        { label: "Editor", href: "/editor" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history" },
        { label: "Pengaturan", href: "/settings", active: true, tone: "green" },
      ]}
      actions={
        <>
          <NbLinkButton href="/editor" variant="blue" size="sm">
            Kembali ke Editor
          </NbLinkButton>
          <EditorTopbarActions isAuthenticated={isAuthenticated} />
        </>
      }
      footerText="Custom Watermark · Pengaturan Akun, Tema & PWA"
      footerLinks={[
        { label: "Editor Gambar", href: "/editor" },
        { label: "Editor Video", href: "/editor/video" },
        { label: "Preset Saya", href: "/presets" },
        { label: "Riwayat", href: "/history" },
      ]}
    >
      <div className="cw-page-head">
        <div className="cw-page-head__copy">
          <h1>Pengaturan Akun &amp; Default</h1>
          <p>
            Atur Konfigurasi Watermark default untuk editor, preferensi Tema
            Terang/Gelap, cache engine video PWA, serta keamanan session perangkat
            Anda.
          </p>
        </div>
        <NbLinkButton href="/editor" variant="blue">
          Buka Editor
        </NbLinkButton>
      </div>

      {saveState !== "idle" ? (
        <div
          className="cw-state-box"
          data-state={saveState}
          role={saveState === "error" ? "alert" : "status"}
          aria-live="polite"
          style={{ marginBottom: 24 }}
        >
          <strong
            style={{
              color:
                saveState === "error"
                  ? "var(--vk-color-danger)"
                  : saveState === "success"
                    ? "var(--vk-color-success)"
                    : undefined,
            }}
          >
            {saveState === "loading"
              ? "Menyimpan Pengaturan Akun"
              : saveState === "error"
                ? "Gagal Menyimpan Pengaturan"
                : "Pengaturan Default Tersimpan"}
          </strong>
          <span>{saveMessage}</span>
        </div>
      ) : null}

      <div className="cw-settings-grid">
        <div className="cw-stack-col">
          {/* Card 1: Profil Akun & Kuota */}
          <NbCard aria-labelledby="judul-profil-akun">
            <NbCardHead tone="blue" id="judul-profil-akun">
              Profil Akun &amp; Kuota
            </NbCardHead>

            <div className="cw-profile-row">
              <div
                className="nb-avatar"
                aria-hidden="true"
                style={{ background: "var(--nb-blue)" }}
              >
                {getInitials(displayName, profile.email)}
              </div>
              <div>
                <div className="nb-row" style={{ gap: 8, marginBottom: 4 }}>
                  <strong className="nb-display">{displayName}</strong>
                  {!isAuthenticated ? (
                    <NbBadge variant="blue">Mode Tamu · Contoh</NbBadge>
                  ) : null}
                </div>
                <span
                  className="cw-tabular"
                  style={{
                    fontSize: "var(--vk-text-sm)",
                    color: "var(--vk-color-muted)",
                  }}
                >
                  {profile.email}
                </span>
              </div>
            </div>

            <div className="cw-quota-meter" style={{ marginBottom: 16 }}>
              <div className="cw-quota-meter__head">
                <strong>Kuota Penyimpanan Hasil</strong>
                <span className="cw-tabular">
                  {formatMb(usage.used_bytes)} /{" "}
                  {formatMb(usage.storage_quota_bytes)}
                </span>
              </div>
              <div
                className="nb-progress nb-progress--blue"
                role="progressbar"
                aria-valuenow={storagePercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Kuota penyimpanan ${formatMb(usage.used_bytes)} dari ${formatMb(usage.storage_quota_bytes)}`}
              >
                <span style={{ width: `${storagePercent}%` }} />
              </div>
            </div>

            <div className="cw-quota-meter" style={{ marginBottom: 20 }}>
              <div className="cw-quota-meter__head">
                <strong>Jumlah Preset Watermark</strong>
                <span className="cw-tabular">
                  {usage.preset_count} / {usage.max_presets} preset
                </span>
              </div>
              <div
                className="nb-progress nb-progress--purple"
                role="progressbar"
                aria-valuenow={presetPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Jumlah preset ${usage.preset_count} dari ${usage.max_presets}`}
              >
                <span style={{ width: `${presetPercent}%` }} />
              </div>
            </div>

            <div className="nb-row">
              <Link href="/presets" className="nb-btn nb-btn--purple nb-btn--sm">
                Kelola Preset
              </Link>
              <Link href="/history" className="nb-btn nb-btn--pink nb-btn--sm">
                Lihat Riwayat 30 Hari
              </Link>
            </div>
          </NbCard>

          {/* Card 2: Tema Tampilan, PWA & Cache FFmpeg */}
          <NbCard aria-labelledby="judul-tema-pwa">
            <NbCardHead tone="purple" id="judul-tema-pwa">
              Tema Tampilan, PWA &amp; Cache FFmpeg
            </NbCardHead>

            <fieldset style={{ border: 0, margin: "0 0 16px", padding: 0 }}>
              <legend className="nb-label" style={{ marginBottom: 8 }}>
                Mode Tema Aplikasi
              </legend>
              <div className="cw-choice-row">
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="app-theme"
                    value="light"
                    className="nb-radio"
                    checked={themePref === "light"}
                    onChange={() => handleThemeChange("light")}
                  />
                  <span>Terang</span>
                </label>
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="app-theme"
                    value="dark"
                    className="nb-radio"
                    checked={themePref === "dark"}
                    onChange={() => handleThemeChange("dark")}
                  />
                  <span>Gelap</span>
                </label>
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="app-theme"
                    value="system"
                    className="nb-radio"
                    checked={themePref === "system"}
                    onChange={() => handleThemeChange("system")}
                  />
                  <span>Ikuti Sistem</span>
                </label>
              </div>
            </fieldset>

            <div className="cw-control-group">
              <strong
                className="nb-display"
                style={{ fontSize: "var(--vk-text-sm)" }}
              >
                Aplikasi Terpasang (PWA)
              </strong>
              <p
                style={{
                  fontSize: "var(--vk-text-sm)",
                  color: "var(--vk-color-muted)",
                  marginBottom: 8,
                }}
              >
                {pwaStatusMessage}
              </p>
              <div>
                <NbButton
                  type="button"
                  variant="blue"
                  size="sm"
                  disabled={installing || isInstalled}
                  onClick={() => void handlePwaPrompt()}
                >
                  {isInstalled
                    ? "Aplikasi Sudah Terpasang"
                    : installing
                      ? "Membuka Dialog Install..."
                      : "Install Aplikasi PWA"}
                </NbButton>
              </div>
            </div>

            <div className="cw-control-group">
              <div className="nb-row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
                <strong
                  className="nb-display"
                  style={{ fontSize: "var(--vk-text-sm)" }}
                >
                  Status Cache Engine Video (/vendor/ffmpeg/)
                </strong>
                <NbBadge variant="purple">{ffmpegCacheBadge}</NbBadge>
              </div>
              <p
                className="cw-tabular"
                style={{
                  fontSize: "var(--vk-text-xs)",
                  color: "var(--vk-color-muted)",
                  marginBottom: 8,
                }}
              >
                {ffmpegCacheMessage}
              </p>
              <div className="nb-row">
                <NbButton
                  type="button"
                  variant="purple"
                  size="sm"
                  onClick={() => void handleRefreshFfmpegCache()}
                >
                  Segarkan Cache Engine
                </NbButton>
                <NbButton
                  type="button"
                  variant="white"
                  size="sm"
                  onClick={() => void handleClearFfmpegCache()}
                >
                  Bersihkan Cache Lokal
                </NbButton>
              </div>
            </div>
          </NbCard>

          {/* Card 3: Keamanan Session */}
          <NbCard aria-labelledby="judul-keamanan-session">
            <NbCardHead tone="pink" id="judul-keamanan-session">
              Keamanan Session
            </NbCardHead>
            <p
              style={{
                fontSize: "var(--vk-text-sm)",
                color: "var(--vk-color-muted)",
              }}
            >
              Kelola token session aktif pada browser ini atau cabut seluruh session
              dari semua perangkat.
            </p>
            <div className="nb-row">
              <NbButton
                type="button"
                variant="orange"
                disabled={logoutBusy}
                onClick={() => void handleLogout("local")}
              >
                Logout Perangkat Ini
              </NbButton>
              <NbButton
                type="button"
                variant="danger"
                disabled={logoutBusy}
                onClick={() => setLogoutAllOpen(true)}
              >
                Logout Semua Perangkat
              </NbButton>
            </div>
          </NbCard>
        </div>

        {/* Right Column: Form Pengaturan Default Watermark */}
        <NbCard aria-labelledby="judul-default-wm">
          <NbCardHead tone="green" id="judul-default-wm">
            Pengaturan Default Watermark
          </NbCardHead>

          <form
            onSubmit={handleSubmitDefaults}
            style={{ display: "flex", flexDirection: "column", gap: 16 }}
          >
            <p
              style={{
                fontSize: "var(--vk-text-sm)",
                color: "var(--vk-color-muted)",
                marginBottom: 0,
              }}
            >
              Nilai berikut dimuat otomatis saat akun Anda membuka Editor Watermark
              Gambar maupun Video.
            </p>

            <div className="nb-field">
              <label htmlFor="def-display-name" className="nb-label">
                Nama Tampilan Akun
              </label>
              <NbInput
                id="def-display-name"
                type="text"
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="nb-label" style={{ marginBottom: 8 }}>
                Mode Penempatan Default
              </legend>
              <div className="cw-choice-row">
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="def-mode"
                    value="single"
                    className="nb-radio"
                    checked={defaultMode === "single"}
                    onChange={() => setDefaultMode("single")}
                  />
                  <span>Mode Single</span>
                </label>
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="def-mode"
                    value="tiling"
                    className="nb-radio"
                    checked={defaultMode === "tiling"}
                    onChange={() => setDefaultMode("tiling")}
                  />
                  <span>Mode Tiling</span>
                </label>
              </div>
            </fieldset>

            <div className="nb-field">
              <label htmlFor="def-posisi" className="nb-label">
                Preset Posisi Default
              </label>
              <select
                id="def-posisi"
                className="nb-select"
                style={{ minHeight: 44 }}
                value={defaultPos}
                onChange={(e) => setDefaultPos(e.target.value as PositionPreset)}
              >
                <option value="bottom-right">Kanan Bawah</option>
                <option value="bottom-left">Kiri Bawah</option>
                <option value="center">Tengah</option>
                <option value="top-right">Kanan Atas</option>
                <option value="top-left">Kiri Atas</option>
              </select>
            </div>

            <div className="cw-range-row">
              <div className="cw-range-row__head">
                <label htmlFor="def-ukuran" className="nb-label">
                  Ukuran Default (% Lebar Media)
                </label>
                <span className="cw-tabular" style={{ fontSize: "var(--vk-text-xs)" }}>
                  {defaultScale}%
                </span>
              </div>
              <input
                id="def-ukuran"
                type="range"
                min={5}
                max={100}
                value={defaultScale}
                onChange={(e) => setDefaultScale(Number(e.target.value))}
                className="nb-input cw-range-input"
              />
            </div>

            <div className="cw-range-row">
              <div className="cw-range-row__head">
                <label htmlFor="def-opacity" className="nb-label">
                  Opacity Default
                </label>
                <span className="cw-tabular" style={{ fontSize: "var(--vk-text-xs)" }}>
                  {defaultOpacity}%
                </span>
              </div>
              <input
                id="def-opacity"
                type="range"
                min={0}
                max={100}
                value={defaultOpacity}
                onChange={(e) => setDefaultOpacity(Number(e.target.value))}
                className="nb-input cw-range-input"
              />
            </div>

            <div className="cw-range-row">
              <div className="cw-range-row__head">
                <label htmlFor="def-margin" className="nb-label">
                  Margin Tepi Default
                </label>
                <span className="cw-tabular" style={{ fontSize: "var(--vk-text-xs)" }}>
                  {defaultMargin}%
                </span>
              </div>
              <input
                id="def-margin"
                type="range"
                min={0}
                max={20}
                value={defaultMargin}
                onChange={(e) => setDefaultMargin(Number(e.target.value))}
                className="nb-input cw-range-input"
              />
            </div>

            <div className="cw-range-row">
              <div className="cw-range-row__head">
                <label htmlFor="def-rotasi" className="nb-label">
                  Rotasi Default
                </label>
                <span className="cw-tabular" style={{ fontSize: "var(--vk-text-xs)" }}>
                  {defaultRotation} deg
                </span>
              </div>
              <input
                id="def-rotasi"
                type="range"
                min={-180}
                max={180}
                value={defaultRotation}
                onChange={(e) => setDefaultRotation(Number(e.target.value))}
                className="nb-input cw-range-input"
              />
            </div>

            <div className="cw-range-row">
              <div className="cw-range-row__head">
                <label htmlFor="def-jarak" className="nb-label">
                  Jarak Ubin Tiling Default
                </label>
                <span className="cw-tabular" style={{ fontSize: "var(--vk-text-xs)" }}>
                  {defaultTileSpacing}%
                </span>
              </div>
              <input
                id="def-jarak"
                type="range"
                min={5}
                max={100}
                value={defaultTileSpacing}
                onChange={(e) => setDefaultTileSpacing(Number(e.target.value))}
                className="nb-input cw-range-input"
              />
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="nb-label" style={{ marginBottom: 8 }}>
                Format Export Gambar Default
              </legend>
              <div className="cw-choice-row">
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="def-format"
                    value="jpg"
                    className="nb-radio"
                    checked={defaultFormat === "jpg"}
                    onChange={() => setDefaultFormat("jpg")}
                  />
                  <span>JPG</span>
                </label>
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="def-format"
                    value="png"
                    className="nb-radio"
                    checked={defaultFormat === "png"}
                    onChange={() => setDefaultFormat("png")}
                  />
                  <span>PNG</span>
                </label>
                <label className="cw-choice-label nb-check">
                  <input
                    type="radio"
                    name="def-format"
                    value="webp"
                    className="nb-radio"
                    checked={defaultFormat === "webp"}
                    onChange={() => setDefaultFormat("webp")}
                  />
                  <span>WebP</span>
                </label>
              </div>
            </fieldset>

            <label
              className="nb-check"
              style={{
                paddingTop: 8,
                borderTop: "2px solid var(--vk-color-border)",
                minHeight: 44,
              }}
            >
              <input
                type="checkbox"
                className="nb-switch"
                checked={autoSave}
                onChange={(e) => setAutoSave(e.target.checked)}
              />
              <span>
                Simpan Hasil Watermark ke akun secara otomatis setelah export (bila
                kuota 250 MB mencukupi)
              </span>
            </label>

            <div className="nb-row" style={{ justifyContent: "flex-end" }}>
              <NbButton
                type="submit"
                variant="primary"
                disabled={saveState === "loading"}
              >
                {saveState === "loading"
                  ? "Menyimpan..."
                  : "Simpan Pengaturan Default"}
              </NbButton>
            </div>
          </form>
        </NbCard>
      </div>

      {/* Modal Konfirmasi Logout Semua Perangkat (.vk-confirm) */}
      <NbModal
        open={logoutAllOpen}
        onClose={() => !logoutBusy && setLogoutAllOpen(false)}
        title="Logout dari Semua Perangkat?"
        variant="confirm"
        footer={
          <>
            <NbButton
              type="button"
              variant="white"
              disabled={logoutBusy}
              onClick={() => setLogoutAllOpen(false)}
            >
              Batal
            </NbButton>
            <NbButton
              type="button"
              variant="danger"
              disabled={logoutBusy}
              onClick={() => void handleLogout("global")}
            >
              {logoutBusy ? "Mencabut Session..." : "Logout Semua Perangkat"}
            </NbButton>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Tindakan ini akan mencabut seluruh refresh token dan session aktif di semua
          browser PC maupun HP Android yang pernah login dengan akun Anda. Preset dan
          Riwayat tersimpan tetap aman.
        </p>
      </NbModal>

      <GuestUpgradeModal
        open={guestModalOpen}
        onClose={() => setGuestModalOpen(false)}
        reason="settings"
        nextPath="/settings"
      />
    </AppShell>
  );
}
