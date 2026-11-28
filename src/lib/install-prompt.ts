"use client";

import { useSyncExternalStore } from "react";

/**
 * Tracks whether the store can be installed as an app on this device.
 *
 * Chrome, Edge and Samsung Internet fire `beforeinstallprompt` once the site
 * is installable; we keep that event so our own "Install app" button can open
 * the install dialog at any time instead of waiting for the browser's popup.
 * Safari (iPhone/iPad) has no such event, so there we show the manual steps.
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * - `prompt`: the browser's install dialog can be opened with one tap.
 * - `ios`: iPhone/iPad, install via Share → Add to Home Screen.
 * - `android-manual`: Android browser without the dialog (Firefox, in-app browsers…).
 * - `installed`: already running as the installed app.
 * - `none`: nothing to offer (e.g. desktop Safari/Firefox, or before hydration).
 */
export type InstallState = "prompt" | "ios" | "android-manual" | "installed" | "none";

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    notify();
  });
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function getSnapshot(): InstallState {
  if (installed || isStandalone()) return "installed";
  if (deferredPrompt) return "prompt";
  const ua = navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (isIos) return "ios";
  if (/Android/.test(ua)) return "android-manual";
  return "none";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
  };
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, getSnapshot, () => "none");
}

/** Opens the browser's install dialog. Returns true if the shopper installed. */
export async function promptInstall() {
  const event = deferredPrompt;
  if (!event) return false;
  deferredPrompt = null; // The event can be used only once.
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === "accepted";
}
