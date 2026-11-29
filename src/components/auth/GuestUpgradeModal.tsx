"use client";

import React from "react";
import { Lock } from "lucide-react";
import { NbButton, NbLinkButton, NbModal } from "@/components/ui";

export type GuestUpgradeReason = "preset" | "result" | "settings";

export interface GuestUpgradeModalProps {
  open: boolean;
  reason?: GuestUpgradeReason;
  nextPath?: string;
  onClose: () => void;
}

const REASON_COPY: Record<
  GuestUpgradeReason,
  { heading: string; description: string }
> = {
  preset: {
    heading: "Simpan Preset Watermark Memerlukan Akun",
    description:
      "Mode Tamu dapat memproses dan mengunduh media secara penuh, tetapi fitur Simpan Preset Watermark (maks 20 preset privat) hanya tersedia untuk pengguna yang login.",
  },
  result: {
    heading: "Simpan Hasil ke Riwayat 30 Hari Memerlukan Akun",
    description:
      "File hasil export Anda tetap dapat diunduh langsung ke perangkat sekarang. Untuk menyimpan Hasil Watermark ke ruang privat akun (kuota 250 MB, retensi 30 hari), silakan masuk atau daftar akun gratis.",
  },
  settings: {
    heading: "Simpan Pengaturan Default Memerlukan Akun",
    description:
      "Untuk menyimpan Konfigurasi Watermark default agar otomatis dimuat setiap kali editor dibuka, masuk atau daftar akun terlebih dahulu.",
  },
};

export function GuestUpgradeModal({
  open,
  reason = "result",
  nextPath = "/editor",
  onClose,
}: GuestUpgradeModalProps) {
  const copy = REASON_COPY[reason];
  const loginHref = `/login?next=${encodeURIComponent(nextPath)}`;

  return (
    <NbModal
      open={open}
      onClose={onClose}
      title={copy.heading}
      footer={
        <>
          <NbButton type="button" variant="white" onClick={onClose}>
            Tetap di Mode Tamu
          </NbButton>
          <NbLinkButton href="/register" variant="green">
            Daftar Akun Baru
          </NbLinkButton>
          <NbLinkButton href={loginHref} variant="primary">
            Masuk Akun
          </NbLinkButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="cw-state-box" data-state="empty">
          <div className="flex items-center gap-2">
            <Lock size={18} strokeWidth={2.5} aria-hidden="true" />
            <strong>Draf editor Anda tidak akan dihapus selama tab ini aktif</strong>
          </div>
          <span className="text-sm">
            Anda masih bisa mengekspor dan mengunduh langsung tanpa akun, atau masuk
            untuk menyimpan aset secara privat.
          </span>
        </div>
        <p className="m-0 text-sm text-[var(--vk-color-text)]">{copy.description}</p>
      </div>
    </NbModal>
  );
}

