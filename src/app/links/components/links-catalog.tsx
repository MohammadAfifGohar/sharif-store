"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircleIcon } from "lucide-react";

import { loadMoreProducts } from "@/app/actions/load-more-products";
import { Button } from "@/components/ui/button";
import type { CatalogFeedSource } from "@/lib/catalog-feed";
import type { ProductCardItem } from "@/lib/product-variants";
import type { TrafficSource } from "@/lib/whatsapp-order";

import { CatalogItem } from "./catalog-item";

/** Start fetching the next batch this far before the shopper reaches the end. */
const PREFETCH_MARGIN = "600px 0px";

/**
 * The product list on /links. Loads the next batch as the shopper scrolls,
 * through the same server action as the shop's product grids.
 */
export function LinksCatalog({
  feed,
  initialItems,
  initialPage,
  totalPages,
  source,
}: {
  feed: CatalogFeedSource;
  initialItems: ProductCardItem[];
  initialPage: number;
  totalPages: number;
  source: TrafficSource | null;
}) {
  const [items, setItems] = useState(initialItems);
  const [page, setPage] = useState(initialPage);
  const [lastPage, setLastPage] = useState(totalPages);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const hasMore = page < lastPage;

  const loadNext = useCallback(async () => {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true;
    setStatus("loading");
    try {
      const result = await loadMoreProducts(feed, page + 1);
      if (!result) throw new Error("Could not load more products");
      setItems((current) => {
        const seen = new Set(current.map((item) => item.product.id));
        return [...current, ...result.items.filter((item) => !seen.has(item.product.id))];
      });
      setPage(result.page);
      setLastPage(result.totalPages);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      loadingRef.current = false;
    }
  }, [feed, hasMore, page]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || status === "error") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadNext();
      },
      { rootMargin: PREFETCH_MARGIN },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadNext, status]);

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
        No products here yet. Message us on WhatsApp and we&apos;ll help you find it.
      </p>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          <CatalogItem key={item.product.id} item={item} source={source} />
        ))}
      </ul>
      <div ref={sentinelRef} aria-hidden="true" />
      {status === "loading" ? (
        <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
          <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
          Loading more products…
        </p>
      ) : null}
      {status === "error" ? (
        <div className="flex justify-center py-4">
          <Button variant="outline" onClick={() => void loadNext()}>
            Load more products
          </Button>
        </div>
      ) : null}
    </>
  );
}
