"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  NbButton,
  type NbButtonSize,
  type NbButtonVariant,
} from "@/components/ui";

export interface StartFlowButtonProps {
  initialAuthenticated?: boolean;
  variant?: NbButtonVariant;
  size?: NbButtonSize;
  className?: string;
  children: React.ReactNode;
}

export function StartFlowButton({
  initialAuthenticated = false,
  variant = "primary",
  size = "md",
  className,
  children,
}: StartFlowButtonProps) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  const handleClick = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const response = await fetch("/api/auth/session", {
        cache: "no-store",
      });
      if (response.ok) {
        const data = (await response.json()) as { authenticated?: boolean };
        router.push(data.authenticated ? "/editor" : "/login");
        return;
      }
      router.push(initialAuthenticated ? "/editor" : "/login");
    } catch {
      router.push(initialAuthenticated ? "/editor" : "/login");
    } finally {
      setChecking(false);
    }
  };

  return (
    <NbButton
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={checking}
      aria-busy={checking}
      onClick={handleClick}
    >
      {children}
    </NbButton>
  );
}

