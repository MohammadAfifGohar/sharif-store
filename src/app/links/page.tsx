import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { MapPinIcon } from "lucide-react";

import { CATALOG_PAGE_SIZE, type CatalogFeedSource } from "@/lib/catalog-feed";
import { listCouponOffers } from "@/lib/coupon-check";
import type { CouponOffer } from "@/lib/coupons";
import { expandProductsForGrid } from "@/lib/product-variants";
import { SELLER, SITE_NAME, STORE_MAPS_URL } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import { parseTrafficSource, type TrafficSource } from "@/lib/whatsapp-order";
import {
  getAllProductsListing,
  getCategoryListingData,
  getStoreCategories,
} from "@/lib/woocommerce";

import { LinkButtons } from "./components/link-buttons";
import { LinksCatalog } from "./components/links-catalog";
import { OfferList } from "./components/offer-list";

export const metadata: Metadata = {
  title: "Order on WhatsApp & Shop",
  description:
    "Order from The Sharif Store, Deglur, on WhatsApp in one tap. See today's offers and browse skin care, perfumes, toys, hair care and makeup.",
  alternates: { canonical: "/links" },
};

type LinksPageProps = {
  searchParams: Promise<{ c?: string | string[]; from?: string | string[] }>;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** /links, keeping the visitor's ?from= so WhatsApp messages still say where they came from. */
function linksHref(categorySlug: string | null, source: TrafficSource | null) {
  const params = new URLSearchParams();
  if (categorySlug) params.set("c", categorySlug);
  if (source) params.set("from", source);
  const query = params.toString();
  return `/links${query ? `?${query}` : ""}#catalog`;
}

/**
 * The page for the Instagram / Facebook bio and WhatsApp profile: a WhatsApp
 * order button, today's offers and contact links on top, then the whole
 * catalogue with a WhatsApp order button on every product.
 * ?c=<category> opens one category; ?from=insta|fb|wa tags the messages.
 */
export default async function LinksPage({ searchParams }: LinksPageProps) {
  const params = await searchParams;
  const source = parseTrafficSource(first(params.from));

  const allCategories = await getStoreCategories();
  const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
  const categories = allCategories.filter((category) => category.parent === 0).sort(byCount);
  // ?c= may name a main category (Skin Care) or one of its subcategories (Face Wash).
  const active = allCategories.find((category) => category.slug === first(params.c)) ?? null;
  let activeTop = active;
  for (let depth = 0; activeTop && activeTop.parent !== 0 && depth < 5; depth++) {
    const parentId: number = activeTop.parent;
    activeTop = allCategories.find((category) => category.id === parentId) ?? null;
  }
  const subcategories = activeTop
    ? allCategories
        .filter((category) => category.parent === activeTop.id && category.count > 0)
        .sort(byCount)
    : [];

  const [listing, offers] = await Promise.all([
    active
      ? getCategoryListingData(active.slug, 1, CATALOG_PAGE_SIZE)
      : getAllProductsListing(1, CATALOG_PAGE_SIZE),
    listCouponOffers().catch((): CouponOffer[] => []),
  ]);
  const products = (listing?.products ?? []).filter(
    (product) => product.categories.length > 0,
  );
  const items = await expandProductsForGrid(products);
  const feed: CatalogFeedSource = active
    ? { kind: "category", slug: active.slug, options: {} }
    : { kind: "all", options: {} };

  return (
    <main className="flex-1 bg-[#fffdfb]">
      <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-8">
        <header className="flex flex-col items-center text-center">
          <Image
            src="/sharif-store-logo-transparent.png"
            alt={SITE_NAME}
            width={88}
            height={88}
            priority
            className="size-22 rounded-full bg-background object-contain p-2 shadow-sm ring-1 ring-border"
          />
          <h1 className="mt-3 font-heading text-2xl font-semibold">{SITE_NAME}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Original skin care, perfumes, toys, hair care &amp; makeup · Deglur
          </p>
        </header>

        <LinkButtons source={source} />

        <OfferList offers={offers} />

        <section id="catalog" aria-labelledby="catalog-heading" className="flex scroll-mt-36 flex-col gap-3">
          <h2 id="catalog-heading" className="font-heading text-lg font-semibold">
            Shop our products
          </h2>
          <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {[{ slug: null, name: "All" }, ...categories].map((category) => {
              const selected = (activeTop?.slug ?? null) === category.slug;
              return (
                <Link
                  key={category.slug ?? "all"}
                  href={linksHref(category.slug, source)}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:border-foreground/30",
                  )}
                >
                  {category.name}
                </Link>
              );
            })}
          </nav>
          {activeTop && subcategories.length > 0 ? (
            <nav
              aria-label={`${activeTop.name} categories`}
              className="no-scrollbar -mx-4 -mt-1 flex gap-1.5 overflow-x-auto px-4 pb-1"
            >
              {[{ slug: activeTop.slug, name: `All ${activeTop.name}` }, ...subcategories].map(
                (category) => {
                  const selected = active?.slug === category.slug;
                  return (
                    <Link
                      key={category.slug}
                      href={linksHref(category.slug, source)}
                      aria-current={selected ? "page" : undefined}
                      className={cn(
                        "shrink-0 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors",
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:border-foreground/30",
                      )}
                    >
                      {category.name}
                    </Link>
                  );
                },
              )}
            </nav>
          ) : null}
          <LinksCatalog
            key={active?.slug ?? "all"}
            feed={feed}
            initialItems={items}
            initialPage={listing?.page ?? 1}
            totalPages={listing?.totalPages ?? 1}
            source={source}
          />
        </section>

        <section className="rounded-2xl border border-border bg-background p-4 text-sm">
          <h2 className="flex items-center gap-1.5 font-semibold">
            <MapPinIcon aria-hidden="true" className="size-4 text-primary" />
            Visit our shop
          </h2>
          <p className="mt-1.5 leading-6 text-muted-foreground">
            {SELLER.shopName}, {SELLER.address}
          </p>
          <a
            href={STORE_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-11 items-center justify-center rounded-xl border border-border font-semibold hover:border-foreground/30"
          >
            Get directions on Google Maps
          </a>
        </section>
      </div>
    </main>
  );
}
