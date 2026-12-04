"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { StudioTopbar } from "@/components/layout/StudioTopbar";
import { CelMotionCard } from "@/components/motion/CelMotionCard";
import { ScrollWordHeading } from "@/components/motion/ScrollWordHeading";
import {
  SakugaButton,
  type SakugaButtonHandle,
} from "@/components/sakuga/SakugaButton";
import { SakugaThemeToggle } from "@/components/sakuga/SakugaToggle";
import {
  RESULT_RETENTION_DAYS,
  WATERMARK_MARGIN_MAX,
  WATERMARK_MARGIN_MIN,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  WATERMARK_ROTATION_MAX,
  WATERMARK_ROTATION_MIN,
  WATERMARK_SCALE_MAX,
  WATERMARK_SCALE_MIN,
  WATERMARK_TILE_SPACING_MAX,
  WATERMARK_TILE_SPACING_MIN,
} from "@/core/constants";
import {
  DEFAULT_CLIENT_SETTINGS,
  DEFAULT_CLIENT_USAGE,
  type ClientProfilePayload,
  type ClientSettingsPayload,
  type ClientSettingsSnapshot,
  type ClientSettingsUsage,
  type ThemePreference,
} from "@/core/domain/settings-mapper";
import {
  type ExportImageFormat,
  type WatermarkMode,
  type WatermarkPositionPreset,
} from "@/core/domain/watermark-config";
import { usePwaInstallPrompt } from "@/lib/pwa";
import {
  fetchSettingsClient,
  logoutClient,
  patchSettingsClient,
} from "@/lib/settings-client";
import { useStudioTheme } from "@/lib/theme";

export interface SettingsWorkspaceProps {
  initialSnapshot?: ClientSettingsSnapshot | null;
}

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)}`;
}

/**
 * Interactive Account & Default Watermark Settings page rendered at `/settings`.
 */
type NumericSettingKey =
  | "default_scale_percent"
  | "default_opacity"
  | "default_margin_percent"
  | "default_rotation_deg"
  | "default_tile_spacing_percent";

export function SettingsWorkspace({
  initialSnapshot = null,
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const { theme, setTheme, toggleLightDark } = useStudioTheme(
    initialSnapshot?.settings.theme,
  );
  const saveBtnRef = useRef<SakugaButtonHandle | null>(null);
  const mountedRef = useRef(true);

  const [profile, setProfile] = useState<ClientProfilePayload>(
    initialSnapshot?.profile ?? {
      id: "",
      email: "memuat@akun.local",
      display_name: "Pengguna Studio",
      avatar_url: null,
    },
  );
  const [usage, setUsage] = useState<ClientSettingsUsage>(
    initialSnapshot?.usage ?? DEFAULT_CLIENT_USAGE,
  );
  const [formState, setFormState] = useState<ClientSettingsPayload>(
    initialSnapshot?.settings ?? DEFAULT_CLIENT_SETTINGS,
  );
  const [numberDrafts, setNumberDrafts] = useState<
    Partial<Record<NumericSettingKey, string>>
  >({});
  const [displayNameInput, setDisplayNameInput] = useState(
    initialSnapshot?.profile.display_name ?? "",
  );
  const [loading, setLoading] = useState(!initialSnapshot);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState<"local" | "global" | null>(null);
  const { isInstalled, promptInstall } = usePwaInstallPrompt();
  const [pwaNotice, setPwaNotice] = useState<string | null>(null);

  const [statusState, setStatusState] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [statusMessage, setStatusMessage] = useState<string>("");

  useEffect(() => {
    mountedRef.current = true;

    if (!initialSnapshot) {
      fetchSettingsClient()
        .then((snapshot) => {
          if (!mountedRef.current) return;
          setProfile(snapshot.profile);
          setUsage(snapshot.usage);
          setFormState(snapshot.settings);
          setDisplayNameInput(snapshot.profile.display_name ?? "");
          setTheme(snapshot.settings.theme, { syncServer: false });
        })
        .catch((error: unknown) => {
          if (!mountedRef.current) return;
          setStatusState("error");
          setStatusMessage(
            error instanceof Error
              ? error.message
              : "Gagal mengambil pengaturan akun dari server.",
          );
        })
        .finally(() => {
          if (mountedRef.current) setLoading(false);
        });
    }

    return () => {
      mountedRef.current = false;
    };
  }, [initialSnapshot, setTheme]);

  const handleSaveDefaults = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = displayNameInput.trim();
    if (trimmedName.length < 2) {
      setStatusState("error");
      setStatusMessage("Nama tampilan akun minimal 2 karakter.");
      return;
    }

    setSaving(true);
    setStatusState("loading");
    setStatusMessage(
      "Menyinkronkan pengaturan default watermark dan profil ke database...",
    );

    try {
      const updated = await patchSettingsClient({
        display_name: trimmedName,
        default_mode: formState.default_mode,
        default_position_preset: formState.default_position_preset,
        default_x_ratio: formState.default_x_ratio,
        default_y_ratio: formState.default_y_ratio,
        default_scale_percent: formState.default_scale_percent,
        default_opacity: formState.default_opacity,
        default_margin_percent: formState.default_margin_percent,
        default_rotation_deg: formState.default_rotation_deg,
        default_tile_spacing_percent: formState.default_tile_spacing_percent,
        default_image_format: formState.default_image_format,
        auto_save_results: formState.auto_save_results,
        theme,
      });

      setProfile(updated.profile);
      setUsage(updated.usage);
      setFormState(updated.settings);
      setNumberDrafts({});
      setDisplayNameInput(updated.profile.display_name ?? "");
      saveBtnRef.current?.done(1.8);
      setStatusState("success");
      setStatusMessage(
        "Pengaturan default watermark dan tema akun berhasil disimpan. Editor akan memuat nilai ini otomatis.",
      );
    } catch (error) {
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pengaturan akun. Periksa rentang angka lalu coba ulang.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSelectTheme = async (nextTheme: ThemePreference) => {
    setTheme(nextTheme, { syncServer: false });
    setFormState((prev) => ({ ...prev, theme: nextTheme }));
    try {
      await patchSettingsClient({ theme: nextTheme });
      setStatusState("success");
      setStatusMessage(
        `Tema tampilan diperbarui ke mode ${nextTheme === "light" ? "Terang" : nextTheme === "dark" ? "Gelap" : "Ikuti Sistem"}.`,
      );
    } catch {
      // Keep local theme active even if offline or network retry needed later.
    }
  };

  const handleInstallPwa = async () => {
    if (isInstalled) {
      setPwaNotice("Watermark Studio sudah terpasang sebagai aplikasi PWA.");
      return;
    }

    const result = await promptInstall();
    if (result.supported) {
      setPwaNotice(
        result.outcome === "accepted"
          ? "Instalasi PWA Watermark Studio diterima."
          : "Instalasi PWA ditunda. Anda dapat memasangnya kembali kapan saja.",
      );
      return;
    }

    setPwaNotice(
      "Buka menu browser (Add to Home Screen atau ikon Install di address bar) untuk memasang Watermark Studio sebagai aplikasi PWA.",
    );
  };

  const handleLogout = async (scope: "local" | "global") => {
    setLoggingOut(scope);
    setStatusState("loading");
    setStatusMessage(
      scope === "global"
        ? "Mencabut seluruh sesi aktif akun di semua perangkat..."
        : "Mengakhiri sesi akun di perangkat ini...",
    );

    try {
      await logoutClient(scope);
      router.push("/login");
      router.refresh();
    } catch (error) {
      setStatusState("error");
      setStatusMessage(
        error instanceof Error
          ? error.message
          : "Gagal mengakhiri sesi. Silakan coba lagi.",
      );
      setLoggingOut(null);
    }
  };

  const handleTopbarToggle = () => {
    const next = toggleLightDark();
    setFormState((prev) => ({ ...prev, theme: next }));
  };

  const quotaTotalMb = Math.round(
    usage.storage_quota_bytes / (1024 * 1024),
  );

  return (
    <div className="flex min-h-screen flex-col">
      <StudioTopbar theme={theme} onToggleTheme={handleTopbarToggle} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <ScrollWordHeading
              as="h1"
              className="text-2xl font-extrabold sm:text-3xl"
              style={{ fontFamily: "var(--vk-font-display)" }}
            >
              Pengaturan Akun &amp; Default
            </ScrollWordHeading>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--vk-color-muted)]">
              Atur parameter watermark bawaan, tema studio, instalasi PWA, serta
              kelola sesi keamanan akun Anda.
            </p>
          </div>

          <Link
            href="/presets"
            className="inline-flex min-h-11 items-center rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] no-underline shadow-[3px_3px_0_var(--sk-soft)]"
          >
            Kelola Preset Watermark
          </Link>
        </div>

        {loading ? (
          <CelMotionCard
            immediate
            hoverStyle="none"
            className="mb-5 flex items-center gap-3 p-5 text-sm"
          >
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <div data-state="loading" role="status">
              <strong>Menyinkronkan pengaturan:</strong> Memuat profil akun,
              kuota penyimpanan, dan preferensi watermark default.
            </div>
          </CelMotionCard>
        ) : null}

        {statusState !== "idle" ? (
          <div
            data-state={statusState}
            role={statusState === "error" ? "alert" : "status"}
            className={`mb-5 flex items-start gap-2.5 rounded-xl border-2 p-3.5 text-sm ${statusState === "error"
                ? "border-[var(--vk-color-danger)] bg-[var(--vk-color-danger)]/10 text-[var(--vk-color-danger)]"
                : statusState === "loading"
                  ? "border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)]"
                  : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)]"
              }`}
          >
            {statusState === "error" ? (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            ) : statusState === "loading" ? (
              <Loader2
                className="mt-0.5 h-4 w-4 shrink-0 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--vk-color-success)]"
                aria-hidden="true"
              />
            )}
            <span>{statusMessage}</span>
          </div>
        ) : null}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid gap-5">
            <CelMotionCard
              as="section"
              immediate
              ariaLabel="Profil dan kuota akun"
              className="grid gap-4 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className="text-lg font-extrabold"
                    style={{ fontFamily: "var(--vk-font-display)" }}
                  >
                    {profile.display_name || "Akun Watermark Studio"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--vk-color-muted)]">
                    {profile.email} · Akun Terisolasi
                  </p>
                </div>
                <span className="cel-badge">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Terautentikasi</span>
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3">
                  <span className="text-xs font-semibold text-[var(--vk-color-muted)]">
                    Kuota File R2/B2
                  </span>
                  <p className="cel-mono mt-1 text-sm font-extrabold">
                    {formatBytesMb(usage.used_bytes)} / {quotaTotalMb} MB
                  </p>
                </div>
                <div className="rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3">
                  <span className="text-xs font-semibold text-[var(--vk-color-muted)]">
                    Preset Tersimpan
                  </span>
                  <p className="cel-mono mt-1 text-sm font-extrabold">
                    {usage.preset_count} / {usage.max_presets} preset
                  </p>
                </div>
                <div className="rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-3">
                  <span className="text-xs font-semibold text-[var(--vk-color-muted)]">
                    Masa Retensi
                  </span>
                  <p className="cel-mono mt-1 text-sm font-extrabold">
                    {RESULT_RETENTION_DAYS} hari
                  </p>
                </div>
              </div>
            </CelMotionCard>

            <CelMotionCard
              as="section"
              delay={0.05}
              hoverStyle="glow"
              ariaLabel="Pengaturan default watermark"
              className="p-5"
            >
              <ScrollWordHeading as="h2" className="text-lg font-extrabold">
                Pengaturan Default Watermark
              </ScrollWordHeading>
              <p className="mt-1 mb-4 text-xs text-[var(--vk-color-muted)]">
                Nilai di bawah otomatis dimuat saat Anda membuka Editor Gambar
                atau Editor Video.
              </p>

              <form onSubmit={handleSaveDefaults} className="grid gap-4">
                <div className="grid gap-1.5">
                  <label htmlFor="profile-display-name" className="text-xs font-bold">
                    Nama Tampilan Akun
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    minLength={2}
                    maxLength={80}
                    value={displayNameInput}
                    onChange={(event) => setDisplayNameInput(event.target.value)}
                    placeholder="Nama studio atau kreator"
                    className="cel-input"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label htmlFor="def-mode" className="text-xs font-bold">
                      Mode Penempatan Default
                    </label>
                    <select
                      id="def-mode"
                      className="cel-select"
                      value={formState.default_mode}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          default_mode: event.target.value as WatermarkMode,
                        }))
                      }
                    >
                      <option value="single">Mode Single (1 watermark)</option>
                      <option value="tiling">Mode Tiling (pola diagonal)</option>
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-pos" className="text-xs font-bold">
                      Posisi Preset Default
                    </label>
                    <select
                      id="def-pos"
                      className="cel-select"
                      value={formState.default_position_preset}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          default_position_preset: event.target
                            .value as WatermarkPositionPreset,
                        }))
                      }
                    >
                      <option value="bottom-right">Kanan Bawah</option>
                      <option value="bottom-left">Kiri Bawah</option>
                      <option value="bottom-center">Tengah Bawah</option>
                      <option value="middle-left">Tengah Kiri</option>
                      <option value="center">Tengah Kanvas</option>
                      <option value="middle-right">Tengah Kanan</option>
                      <option value="top-left">Kiri Atas</option>
                      <option value="top-center">Tengah Atas</option>
                      <option value="top-right">Kanan Atas</option>
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-scale" className="text-xs font-bold">
                      Ukuran Default (% lebar)
                    </label>
                    <input
                      id="def-scale"
                      type="number"
                      min={WATERMARK_SCALE_MIN}
                      max={WATERMARK_SCALE_MAX}
                      className="cel-input"
                      value={
                        numberDrafts.default_scale_percent ??
                        String(formState.default_scale_percent)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        setNumberDrafts((prev) => ({
                          ...prev,
                          default_scale_percent: raw,
                        }));
                        const parsed = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(parsed)) {
                          setFormState((prev) => ({
                            ...prev,
                            default_scale_percent: parsed,
                          }));
                        }
                      }}
                      onBlur={() =>
                        setNumberDrafts((prev) => {
                          const next = { ...prev };
                          delete next.default_scale_percent;
                          return next;
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-opacity" className="text-xs font-bold">
                      Opacity Default (0-100%)
                    </label>
                    <input
                      id="def-opacity"
                      type="number"
                      min={WATERMARK_OPACITY_MIN}
                      max={WATERMARK_OPACITY_MAX}
                      className="cel-input"
                      value={
                        numberDrafts.default_opacity ??
                        String(formState.default_opacity)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        setNumberDrafts((prev) => ({
                          ...prev,
                          default_opacity: raw,
                        }));
                        const parsed = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(parsed)) {
                          setFormState((prev) => ({
                            ...prev,
                            default_opacity: parsed,
                          }));
                        }
                      }}
                      onBlur={() =>
                        setNumberDrafts((prev) => {
                          const next = { ...prev };
                          delete next.default_opacity;
                          return next;
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-margin" className="text-xs font-bold">
                      Margin dari Tepi (%)
                    </label>
                    <input
                      id="def-margin"
                      type="number"
                      min={WATERMARK_MARGIN_MIN}
                      max={WATERMARK_MARGIN_MAX}
                      className="cel-input"
                      value={
                        numberDrafts.default_margin_percent ??
                        String(formState.default_margin_percent)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        setNumberDrafts((prev) => ({
                          ...prev,
                          default_margin_percent: raw,
                        }));
                        const parsed = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(parsed)) {
                          setFormState((prev) => ({
                            ...prev,
                            default_margin_percent: parsed,
                          }));
                        }
                      }}
                      onBlur={() =>
                        setNumberDrafts((prev) => {
                          const next = { ...prev };
                          delete next.default_margin_percent;
                          return next;
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-rotation" className="text-xs font-bold">
                      Rotasi Default (derajat)
                    </label>
                    <input
                      id="def-rotation"
                      type="number"
                      min={WATERMARK_ROTATION_MIN}
                      max={WATERMARK_ROTATION_MAX}
                      className="cel-input"
                      value={
                        numberDrafts.default_rotation_deg ??
                        String(formState.default_rotation_deg)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        setNumberDrafts((prev) => ({
                          ...prev,
                          default_rotation_deg: raw,
                        }));
                        const parsed = Number(raw);
                        if (
                          raw.trim() !== "" &&
                          raw.trim() !== "-" &&
                          Number.isFinite(parsed)
                        ) {
                          setFormState((prev) => ({
                            ...prev,
                            default_rotation_deg: parsed,
                          }));
                        }
                      }}
                      onBlur={() =>
                        setNumberDrafts((prev) => {
                          const next = { ...prev };
                          delete next.default_rotation_deg;
                          return next;
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-tile-gap" className="text-xs font-bold">
                      Jarak Tile Default (%)
                    </label>
                    <input
                      id="def-tile-gap"
                      type="number"
                      min={WATERMARK_TILE_SPACING_MIN}
                      max={WATERMARK_TILE_SPACING_MAX}
                      className="cel-input"
                      value={
                        numberDrafts.default_tile_spacing_percent ??
                        String(formState.default_tile_spacing_percent)
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        setNumberDrafts((prev) => ({
                          ...prev,
                          default_tile_spacing_percent: raw,
                        }));
                        const parsed = Number(raw);
                        if (raw.trim() !== "" && Number.isFinite(parsed)) {
                          setFormState((prev) => ({
                            ...prev,
                            default_tile_spacing_percent: parsed,
                          }));
                        }
                      }}
                      onBlur={() =>
                        setNumberDrafts((prev) => {
                          const next = { ...prev };
                          delete next.default_tile_spacing_percent;
                          return next;
                        })
                      }
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="def-format" className="text-xs font-bold">
                      Format Output Gambar Default
                    </label>
                    <select
                      id="def-format"
                      className="cel-select"
                      value={formState.default_image_format}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          default_image_format: event.target
                            .value as ExportImageFormat,
                        }))
                      }
                    >
                      <option value="png">PNG (Lossless &amp; Tajam)</option>
                      <option value="jpg">JPG (Ukuran Ringan)</option>
                      <option value="webp">WebP (Modern &amp; Hemat)</option>
                    </select>
                  </div>
                </div>

                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-semibold">
                  <input
                    id="def-autosave"
                    type="checkbox"
                    checked={formState.auto_save_results}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        auto_save_results: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[var(--sk-acc)]"
                  />
                  <span>
                    Otomatis simpan ke Akun (Riwayat 30 hari) setiap export
                    selesai
                  </span>
                </label>

                <div className="flex justify-stretch pt-1 sm:justify-end">
                  <SakugaButton
                    ref={saveBtnRef}
                    type="submit"
                    variant="primary"
                    className="w-full sm:w-auto"
                    disabled={saving || loading}
                  >
                    {saving
                      ? "Menyimpan Pengaturan..."
                      : "Simpan Pengaturan Default"}
                  </SakugaButton>
                </div>
              </form>
            </CelMotionCard>
          </div>

          <div className="grid gap-5">
            <CelMotionCard
              as="section"
              immediate
              delay={0.06}
              ariaLabel="Tema tampilan studio"
              className="grid gap-3 p-5"
            >
              <div>
                <ScrollWordHeading as="h2" className="text-lg font-extrabold">
                  Tema Tampilan
                </ScrollWordHeading>
                <p className="mt-1 text-xs text-[var(--vk-color-muted)]">
                  Pilih mode kontras untuk memeriksa watermark terang maupun
                  gelap di kanvas.
                </p>
              </div>
              <SakugaThemeToggle
                size="full"
                themeOverride={theme}
                onThemeSelected={(nextMode) => void handleSelectTheme(nextMode)}
              />

              <button
                type="button"
                aria-pressed={theme === "system"}
                onClick={() => void handleSelectTheme("system")}
                className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border-2 px-3 text-xs font-extrabold transition-transform ${
                  theme === "system"
                    ? "border-[var(--vk-color-border)] bg-[var(--vk-color-primary)] text-[#1D1A4A] shadow-[3px_3px_0_var(--sk-ink)]"
                    : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
                }`}
              >
                Ikuti Sistem Otomatis
              </button>
            </CelMotionCard>

            <CelMotionCard
              as="section"
              delay={0.08}
              ariaLabel="Aplikasi web progresif"
              className="grid gap-3 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <ScrollWordHeading as="h2" className="text-lg font-extrabold">
                  Aplikasi Web &amp; PWA
                </ScrollWordHeading>
                <span className="cel-badge">Siap Offline Shell</span>
              </div>
              <p className="text-xs text-[var(--vk-color-muted)]">
                Pasang Watermark Studio di desktop atau Android agar terbuka
                langsung seperti aplikasi lokal tanpa internet untuk engine
                FFmpeg.
              </p>
              <SakugaButton
                variant="secondary"
                fullWidth
                onClick={() => void handleInstallPwa()}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Install Aplikasi sebagai PWA</span>
                </span>
              </SakugaButton>
              {pwaNotice ? (
                <p className="rounded-lg border border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] p-2.5 text-xs">
                  {pwaNotice}
                </p>
              ) : null}
            </CelMotionCard>

            <CelMotionCard
              as="section"
              delay={0.1}
              ariaLabel="Keamanan sesi login"
              className="grid gap-3 p-5"
            >
              <div>
                <ScrollWordHeading as="h2" className="text-lg font-extrabold">
                  Keamanan Session
                </ScrollWordHeading>
                <p className="mt-1 text-xs text-[var(--vk-color-muted)]">
                  Kelola cookie sesi HTTP-only aktif untuk akun Anda di browser
                  ini atau seluruh perangkat.
                </p>
              </div>
              <div className="grid gap-2.5">
                <button
                  type="button"
                  disabled={loggingOut !== null}
                  onClick={() => void handleLogout("local")}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-4 text-xs font-extrabold text-[var(--vk-color-text)] disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {loggingOut === "local"
                      ? "Keluar dari perangkat ini..."
                      : "Logout Perangkat Ini"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={loggingOut !== null}
                  onClick={() => void handleLogout("global")}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--vk-color-border)] bg-[var(--vk-color-danger-bg)] px-4 text-xs font-extrabold text-[var(--vk-color-danger-contrast)] disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {loggingOut === "global"
                      ? "Mencabut semua session..."
                      : "Logout Semua Perangkat"}
                  </span>
                </button>
              </div>
            </CelMotionCard>
          </div>
        </div>
      </main>
    </div>
  );
}
