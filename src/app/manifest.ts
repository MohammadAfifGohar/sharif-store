import type { MetadataRoute } from "next";

import { SITE_NAME } from "@/lib/site-config";

/**
 * Web app manifest: lets shoppers install the store on their phone
 * ("Add to Home Screen") and is the base for the Play Store app (TWA).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NAME,
    short_name: "Sharif Store",
    description:
      "Shop beauty, gifting and everyday essentials from The Sharif Store in Deglur.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    // Matches the pink announcement bar at the top of every page.
    theme_color: "#e80071",
    lang: "en-IN",
    categories: ["shopping", "beauty", "lifestyle"],
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/app-icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
