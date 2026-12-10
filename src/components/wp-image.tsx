"use client";

import { useMemo } from "react";
import Image, { type ImageLoader, type ImageProps } from "next/image";

import {
  isLightWordpressFormat,
  parseWordpressSrcset,
  pickWordpressImage,
} from "@/lib/wordpress-image";

type WpImageProps = Omit<ImageProps, "loader" | "src"> & {
  src: string;
  /** The image's `srcset` from WordPress, listing the sizes it already made. */
  wpSrcset?: string | null;
};

/**
 * next/image for photos from our WordPress media library. JPEG and WebP
 * photos load the ready-made WordPress size that fits the screen, so a new
 * visitor never waits on our server to resize them. Anything else, or a photo
 * without a srcset, goes through Next's optimizer as before.
 * See src/lib/wordpress-image.ts.
 */
export function WpImage({ src, alt, wpSrcset, ...props }: WpImageProps) {
  const loader = useMemo<ImageLoader | undefined>(() => {
    if (!isLightWordpressFormat(src)) return undefined;
    const sizes = parseWordpressSrcset(wpSrcset);
    if (sizes.length === 0) return undefined;
    return ({ width }) => pickWordpressImage(sizes, width) ?? src;
  }, [src, wpSrcset]);

  return <Image src={src} alt={alt} loader={loader} {...props} />;
}
