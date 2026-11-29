"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in window.navigator) ||
      process.env.NODE_ENV === "test"
    ) {
      return;
    }

    window.navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  return null;
}

