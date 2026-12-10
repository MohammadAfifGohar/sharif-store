/**
 * Serving product and category photos straight from the sizes WordPress
 * already made on upload (300px, 600px, 768px, 1024px…).
 *
 * Going through Next's image optimizer, a phone that has never seen the site
 * waited ~2 s per photo: our server first downloads the original from
 * WordPress, then resizes it. The ready-made WordPress files load in ~0.1 s.
 *
 * Only JPEG and WebP files are served this way. WordPress's resized PNGs are
 * 150–570 KB at 600px (vs ~25 KB for a JPEG), so PNGs stay with the optimizer,
 * which turns them into small WebP files.
 */

export type WordpressImageSize = { url: string; width: number };

const LIGHT_FORMAT = /\.(jpe?g|webp)$/i;

/** True when the file is a format WordPress's own resized copies are light for. */
export function isLightWordpressFormat(src: string) {
  try {
    return LIGHT_FORMAT.test(new URL(src).pathname);
  } catch {
    return false;
  }
}

/**
 * Reads a WordPress `srcset` ("url 300w, url 600w, …") into sizes, smallest
 * first. Entries that are not `<url> <number>w` are skipped.
 */
export function parseWordpressSrcset(srcset: string | null | undefined) {
  if (!srcset) return [];

  const sizes = srcset.split(",").flatMap((entry): WordpressImageSize[] => {
    const [url, descriptor, ...rest] = entry.trim().split(/\s+/);
    const match = descriptor?.match(/^(\d+)w$/);
    if (!url || !match || rest.length > 0) return [];
    const width = Number(match[1]);
    return width > 0 ? [{ url, width }] : [];
  });

  return sizes.sort((a, b) => a.width - b.width);
}

/**
 * The smallest size at least `width` pixels wide, or the largest one when
 * none is that wide. `sizes` must be sorted smallest first.
 */
export function pickWordpressImage(sizes: WordpressImageSize[], width: number) {
  return (sizes.find((size) => size.width >= width) ?? sizes.at(-1))?.url;
}
