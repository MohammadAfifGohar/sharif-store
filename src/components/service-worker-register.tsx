"use client";

import { useEffect } from "react";

/** Registers /sw.js so phones offer "Install app" and show an offline page. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // The site works the same without it; only install/offline extras are lost.
      });
  }, []);

  return null;
}
