import Link from "next/link";
import { unstable_cache } from "next/cache";
import { ArrowRightIcon } from "lucide-react";

import { CampaignHero } from "./components/campaign-hero";
import { CategoryCarousel } from "./components/category-carousel";
import { CategoryItem } from "./components/category-item";
import { ProductRow } from "./components/product-row";
import { StoreHighlights } from "./components/store-highlights";
import { heroSlides } from "./utils/home-content";
import { ProductCard } from "@/components/product-card";
import { buttonVariants } from "@/components/ui/button";
import { filterSaleItems } from "@/lib/catalog-feed";
import { expandProductsForGrid } from "@/lib/product-variants";
import { getHomeBannerSlides } from "@/lib/home-banners";
import { getFreeShippingThreshold } from "@/lib/shipping";
import { getShippingRules } from "@/lib/shipping-settings";
import type { WooProduct } from "@/lib/woocommerce";
import {
  getCategoryListingData,
  getHomepageCommerceData,
  getSaleProducts,
} from "@/lib/woocommerce";
import { cn } from "@/lib/utils";

const CATEGORY_LINK = /^\/category\/([^/?#]+)/;

/** Products in each home-page row (Best Deals and the category rows). */
const ROW_SIZE = 4;

/** Category rows shown under Best Deals, when the category has products. */
const FEATURED_CATEGORIES = [
  { slug: "face-wash", eyebrow: "Skin care", title: "Face wash" },
  { slug: "sunscreen", eyebrow: "Skin care", title: "Sunscreen" },
];

const withCategory = (products: WooProduct[]) =>
  products.filter((product) => product.categories.length > 0);

/**
 * Free-shipping amount for the highlights strip, cached for 5 minutes like
 * the rest of the page. Reading the shipping zones directly would make the
 * home page render from scratch on every visit.
 */
const getCachedFreeShippingFrom = unstable_cache(
  async () => getFreeShippingThreshold(await getShippingRules()),
  ["home-free-shipping-threshold"],
  { revalidate: 300 },
);

/** The extra rows are nice to have: if WooCommerce fails, hide the row, keep the page. */
async function orEmpty<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch (error) {
    console.error("[home] could not load a product row", error);
    return [];
  }
}

export default async function HomePage() {
  const [{ products, categories, stockedCategorySlugs }, wordpressBanners, freeShippingFrom] =
    await Promise.all([
      getHomepageCommerceData(),
      getHomeBannerSlides(),
      getCachedFreeShippingFrom().catch(() => null),
    ]);

  // Never send shoppers to an empty category or a product that is gone:
  // anything pointing at a category without products is hidden until that
  // category is stocked again.
  const linksToStock = (href: string) => {
    const slug = CATEGORY_LINK.exec(href)?.[1];
    return !slug || stockedCategorySlugs.has(decodeURIComponent(slug));
  };
  const bannerSlides = (wordpressBanners ?? heroSlides).filter((slide) =>
    linksToStock(slide.href),
  );
  const featured = FEATURED_CATEGORIES.filter((row) => stockedCategorySlugs.has(row.slug));

  const [trendingItems, dealItems, ...categoryRows] = await Promise.all([
    expandProductsForGrid(withCategory(products)),
    orEmpty(async () => {
      const deals = await getSaleProducts(1);
      const items = await expandProductsForGrid(withCategory(deals.products));
      return (deals.handPicked ? items : filterSaleItems(items)).slice(0, ROW_SIZE);
    }),
    ...featured.map(async (row) => ({
      ...row,
      items: await orEmpty(async () => {
        const listing = await getCategoryListingData(row.slug, 1, ROW_SIZE);
        const items = listing ? await expandProductsForGrid(withCategory(listing.products)) : [];
        return items.slice(0, ROW_SIZE);
      }),
    })),
  ]);

  return (
    <main className="flex-1">
      <h1 className="sr-only">
        Beauty, gifts and everyday essentials at The Sharif Store
      </h1>
      <CampaignHero slides={bannerSlides} />

      {categories.length > 1 ? (
        <section
          id="categories"
          className="border-y border-border bg-background"
        >
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
            <CategoryCarousel
              eyebrow="Find your aisle"
              itemCount={categories.length}
              title="Shop by category"
            >
              {categories.map((category) => (
                <CategoryItem key={category.id} category={category} />
              ))}
            </CategoryCarousel>
          </div>
        </section>
      ) : null}

      {trendingItems.length > 0 ? (
        <section
          id="trending"
          className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-10"
        >
          <div className="mb-7 sm:mb-9">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Just landed
            </p>
            <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              Shop our latest picks
            </h2>
          </div>

          <div className="-mx-3 grid grid-cols-2 gap-1 sm:mx-0 sm:gap-x-5 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {trendingItems.map((item) => (
              <ProductCard
                key={item.product.id}
                product={item.product}
                categorySlug={item.product.categories[0].slug}
                variants={item.variants}
              />
            ))}
          </div>

          <div className="mt-8 flex justify-center sm:mt-10">
            <Link
              href="/shop"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-12 w-full text-base sm:w-auto sm:px-10",
              )}
            >
              View all products
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
        </section>
      ) : null}

      {dealItems.length > 0 ? (
        <div className="border-t border-border bg-[#fffafc]">
          <ProductRow
            id="best-deals"
            eyebrow="On sale now"
            title="Best deals"
            href="/best-deals"
            items={dealItems}
          />
        </div>
      ) : null}

      {categoryRows.map((row) => (
        <ProductRow
          key={row.slug}
          id={`row-${row.slug}`}
          eyebrow={row.eyebrow}
          title={row.title}
          href={`/category/${row.slug}`}
          items={row.items}
        />
      ))}

      <div className="mt-4 sm:mt-6">
        <StoreHighlights freeShippingFrom={freeShippingFrom} />
      </div>
    </main>
  );
}
