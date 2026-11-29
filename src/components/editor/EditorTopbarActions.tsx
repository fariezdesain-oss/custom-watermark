"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { NbButton, NbLinkButton } from "@/components/ui";
import { logoutWithApi } from "@/lib/auth-client";

export interface EditorTopbarActionsProps {
  isAuthenticated: boolean;
  onOpenGuestInfo?: () => void;
}

export function EditorTopbarActions({
  isAuthenticated,
  onOpenGuestInfo,
}: EditorTopbarActionsProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutWithApi("local");
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <>
        {onOpenGuestInfo ? (
          <NbButton
            type="button"
            variant="pink"
            size="sm"
            onClick={onOpenGuestInfo}
          >
            Info Mode Tamu
          </NbButton>
        ) : null}
        <NbLinkButton href="/login" variant="white" size="sm">
          Masuk
        </NbLinkButton>
      </>
    );
  }

  return (
    <NbButton
      type="button"
      variant="white"
      size="sm"
      disabled={loggingOut}
      onClick={handleLogout}
    >
      {loggingOut ? "Keluar..." : "Keluar"}
    </NbButton>
  );
}

