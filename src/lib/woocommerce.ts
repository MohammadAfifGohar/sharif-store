import { cache } from "react";

import {
  CONCERNS,
  EMPTY_FACETS,
  filterParams,
  type CatalogConcern,
  type CatalogFacets,
  type CatalogPriceBand,
} from "@/lib/catalog-filters";
import { decodeEntities } from "@/lib/html-text";
import { decodeSlug } from "@/lib/product-route";
import { selectFirstProductWithImage } from "@/lib/product-selection";
import { getWordpressUrl } from "@/lib/site-config";

/** Abort a WooCommerce request that hasn't responded within this window. */
const REQUEST_TIMEOUT_MS = 10_000;

/** Retry transient (likely rate-limit or cold-start) 5xx failures before giving up. */
const RETRYABLE_RETRY_COUNT = 2;
const RETRY_DELAY_MS = 500;

export class WooCommerceError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`WooCommerce request to "${path}" failed with ${status}`);
    this.name = "WooCommerceError";
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type WooImage = {
  id: number;
  src: string;
  thumbnail: string;
  srcset?: string;
  sizes?: string;
  name?: string;
  alt: string;
};

export type WooTerm = {
  id: number;
  name: string;
  slug: string;
  link?: string;
};

export type WooAttribute = {
  id: number;
  name: string;
  taxonomy?: string | null;
  has_variations?: boolean;
  terms: Array<{ id: number; name: string; slug: string }>;
};

export type WooDimensions = {
  length: string;
  width: string;
  height: string;
};

export type WooStockAvailability = {
  text: string;
  class: string;
};

export type WooCategory = {
  id: number;
  name: string;
  slug: string;
  parent: number;
  count: number;
  permalink: string;
  image: WooImage | null;
};

export type WooProductReview = {
  id: number;
  formatted_date_created: string;
  product_id: number;
  reviewer: string;
  review: string;
  rating: number;
  verified: boolean;
};

export type WooProduct = {
  id: number;
  name: string;
  slug: string;
  permalink?: string;
  sku?: string;
  short_description?: string;
  description?: string;
  type: "simple" | "variable" | string;
  variation?: string;
  on_sale: boolean;
  average_rating: string;
  review_count: number;
  images: WooImage[];
  categories: Array<Pick<WooCategory, "id" | "name" | "slug"> & { link?: string }>;
  tags: WooTerm[];
  brands: WooTerm[];
  attributes: WooAttribute[];
  prices: {
    price: string;
    regular_price: string;
    sale_price: string;
    currency_code: string;
    currency_symbol: string;
    currency_minor_unit: number;
    price_range: {
      min_amount: string;
      max_amount: string;
    } | null;
  };
  weight?: string;
  dimensions?: WooDimensions;
  formatted_weight?: string;
  formatted_dimensions?: string;
  stock_availability?: WooStockAvailability;
  low_stock_remaining?: number | null;
  is_purchasable?: boolean;
  is_in_stock: boolean;
  is_on_backorder?: boolean;
  sold_individually?: boolean;
  has_options: boolean;
  /** Lightweight variation list on a variable parent product — id + attribute combo only, no price/stock. */
  variations?: Array<{
    id: number;
    attributes: Array<{ name: string; value: string }>;
  }>;
};

export type CatalogSort =
  | "relevance"
  | "newest"
  | "price-asc"
  | "price-desc"
  | "name-asc"
  | "rating";

export type CatalogAvailability = "all" | "in-stock" | "on-sale";

export type CatalogListingOptions = {
  sort?: CatalogSort;
  availability?: CatalogAvailability;
  /** Brand slug. */
  brand?: string;
  price?: CatalogPriceBand;
  concern?: CatalogConcern;
};

function appendCatalogOptions(
  params: URLSearchParams,
  options: CatalogListingOptions,
) {
  const sort = options.sort ?? "newest";
  const sortParams: Record<
    Exclude<CatalogSort, "relevance">,
    { orderby: string; order: "asc" | "desc" }
  > = {
    newest: { orderby: "date", order: "desc" },
    "price-asc": { orderby: "price", order: "asc" },
    "price-desc": { orderby: "price", order: "desc" },
    "name-asc": { orderby: "title", order: "asc" },
    rating: { orderby: "rating", order: "desc" },
  };

  if (sort !== "relevance") {
    params.set("orderby", sortParams[sort].orderby);
    params.set("order", sortParams[sort].order);
  }
  if (options.availability === "in-stock") {
    params.set("stock_status", "instock");
  }
  if (options.availability === "on-sale") {
    params.set("on_sale", "true");
  }
  for (const [key, value] of filterParams(options)) params.set(key, value);
}

async function fetchStoreApiResponse(path: string) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(
      `${getWordpressUrl()}/wp-json/wc/store/v1/${path}`,
      {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        next: {
          revalidate: 300,
          tags: ["woocommerce"],
        },
      },
    );

    if (response.ok) return response;

    // Only 5xx responses are treated as transient; 4xx (e.g. unknown slug) fails fast.
    const isRetryable = response.status >= 500;
    if (!isRetryable || attempt >= RETRYABLE_RETRY_COUNT) {
      throw new WooCommerceError(response.status, path);
    }

    await sleep(RETRY_DELAY_MS * 2 ** attempt);
  }
}

/**
 * WooCommerce's stock text says how many are left ("6 in stock"). Stock counts
 * are not for shoppers, so it is reduced to plain "In stock" / "Out of stock"
 * before any product data reaches a page or the browser.
 */
function hideStockCounts(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(hideStockCounts);
  if (value && typeof value === "object" && "stock_availability" in value) {
    const product = value as { is_in_stock?: boolean; stock_availability?: unknown };
    if (product.stock_availability && typeof product.stock_availability === "object") {
      product.stock_availability = {
        ...product.stock_availability,
        text: product.is_in_stock === false ? "Out of stock" : "In stock",
      };
    }
  }
  return value;
}

/**
 * The Store API sends names HTML-escaped, and names saved with "&" in
 * WordPress come back escaped twice ("Dot &amp;amp; Key"). Pages render names
 * as plain text, so every `name` (products, brands, categories, tags,
 * attribute terms) is decoded here, once, before it reaches a page.
 */
function decodeNames(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeNames);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const [key, child] of Object.entries(record)) {
      if (key === "name" && typeof child === "string") {
        let name = child;
        for (let i = 0; i < 3 && name.includes("&"); i++) {
          const decoded = decodeEntities(name);
          if (decoded === name) break;
          name = decoded;
        }
        record[key] = name;
      } else if (child && typeof child === "object") {
        decodeNames(child);
      }
    }
  }
  return value;
}

async function readStoreApiJson(response: Response): Promise<unknown> {
  return decodeNames(hideStockCounts(await response.json()));
}

async function fetchStoreApi<T>(path: string): Promise<T> {
  const response = await fetchStoreApiResponse(path);

  return (await readStoreApiJson(response)) as T;
}

/**
 * Keeps only categories that have products, either directly or through a
 * subcategory, so empty ones (including WooCommerce's placeholder
 * "Uncategorized") never appear in menus, the homepage or the sitemap. A
 * category reappears on its own as soon as a product is added to it.
 */
export function withoutEmptyCategories(categories: WooCategory[]) {
  const childrenByParent = new Map<number, WooCategory[]>();
  for (const category of categories) {
    const siblings = childrenByParent.get(category.parent) ?? [];
    siblings.push(category);
    childrenByParent.set(category.parent, siblings);
  }

  const hasProducts = (category: WooCategory, seen = new Set<number>()): boolean => {
    if (category.count > 0) return true;
    if (seen.has(category.id)) return false;
    seen.add(category.id);
    return (childrenByParent.get(category.id) ?? []).some((child) =>
      hasProducts(child, seen),
    );
  };

  return categories.filter((category) => hasProducts(category));
}

export const getStoreCategories = cache(async () =>
  withoutEmptyCategories(
    await fetchStoreApi<WooCategory[]>(
      "products/categories?hide_empty=false&per_page=100",
    ),
  ),
);

export const getCategoryPageData = cache(async (slug: string) => {
  const categories = await getStoreCategories();
  const category = categories.find((item) => item.slug === slug);

  if (!category) {
    return null;
  }

  const products = await fetchStoreApi<WooProduct[]>(
    `products?category=${category.id}&per_page=100`,
  );

  const subcategories = categories.filter(
    (item) => item.parent === category.id,
  );

  return { category, products, subcategories };
});

export const getCategoryListingData = cache(
  async (
    slug: string,
    page: number,
    perPage = 12,
    options: CatalogListingOptions = {},
  ) => {
    const categories = await getStoreCategories();
    const category = categories.find((item) => item.slug === slug);
    if (!category) return null;

    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const params = new URLSearchParams({
      category: String(category.id),
      page: String(safePage),
      per_page: String(perPage),
    });
    appendCatalogOptions(params, options);

    const response = await fetchStoreApiResponse(`products?${params}`);
    const products = (await readStoreApiJson(response)) as WooProduct[];
    const subcategories = categories.filter(
      (item) => item.parent === category.id,
    );
    // Parent, grandparent … up to the top level, for the breadcrumbs.
    const ancestors: WooCategory[] = [];
    for (
      let parent = categories.find((item) => item.id === category.parent);
      parent && ancestors.length < 5;
      parent = categories.find((item) => item.id === parent!.parent)
    ) {
      ancestors.unshift(parent);
    }

    return {
      category,
      ancestors,
      products,
      subcategories,
      page: safePage,
      perPage,
      total: Number(response.headers.get("x-wp-total") ?? products.length),
      totalPages: Number(response.headers.get("x-wp-totalpages") ?? 1),
    };
  },
);

type CollectionData = {
  taxonomy_counts?: Array<{ term: number; count: number | string }> | null;
};

/**
 * Which brands and skin concerns have products in a listing (a category, a
 * search, or the whole store), so the filters only offer choices that lead
 * somewhere. Counts ignore the shopper's other filters, so they can switch
 * brand without clearing anything first. Toys have no brands or concern
 * tags, so those filters simply don't show there.
 */
export const getCatalogFacets = cache(
  // Plain arguments (not an object) so React's cache can match repeat calls.
  async (category: number | null, search: string | null = null): Promise<CatalogFacets> => {
    const params = new URLSearchParams();
    if (category) params.set("category", String(category));
    if (search) params.set("search", search);
    params.append("calculate_taxonomy_counts[]", "product_brand");
    params.append("calculate_taxonomy_counts[]", "product_tag");

    try {
      const [data, brands, tags] = await Promise.all([
        fetchStoreApi<CollectionData>(`products/collection-data?${params}`),
        fetchStoreApi<WooTerm[]>("products/brands?per_page=100"),
        fetchStoreApi<WooTerm[]>("products/tags?per_page=100"),
      ]);
      const counts = new Map(
        (data.taxonomy_counts ?? []).map((item) => [item.term, Number(item.count)]),
      );
      const tagSlugsInUse = new Set(
        tags.filter((tag) => (counts.get(tag.id) ?? 0) > 0).map((tag) => tag.slug),
      );

      return {
        brands: brands
          .map((brand) => ({ slug: brand.slug, name: brand.name, count: counts.get(brand.id) ?? 0 }))
          .filter((brand) => brand.count > 0)
          .sort((a, b) => a.name.localeCompare(b.name)),
        concerns: CONCERNS.filter((concern) =>
          concern.tags.some((slug) => tagSlugsInUse.has(slug)),
        ).map((concern) => concern.value),
      };
    } catch (cause) {
      // Filters are a convenience: the listing still works without them.
      console.error("[catalog] could not load filter options", cause);
      return EMPTY_FACETS;
    }
  },
);

export const getStoreProducts = cache(async () =>
  fetchStoreApi<WooProduct[]>("products?per_page=100"),
);

/** Every published product, page by page (the Store API caps a page at 100). */
export const getAllStoreProducts = cache(async () => {
  const path = (page: number) => `products?per_page=100&page=${page}`;
  const first = await fetchStoreApiResponse(path(1));
  const totalPages = Number(first.headers.get("X-WP-TotalPages")) || 1;
  const pages = await Promise.all([
    readStoreApiJson(first),
    ...Array.from({ length: Math.min(totalPages, 50) - 1 }, (_, index) =>
      fetchStoreApi<WooProduct[]>(path(index + 2)),
    ),
  ]);
  return (pages as WooProduct[][]).flat();
});

async function findStoreProductBySlug(slug: string) {
  const wanted = decodeSlug(slug);
  const products = await getStoreProducts();
  return (
    products.find((product) => decodeSlug(product.slug) === wanted) ?? null
  );
}

export const getProductBySlug = cache(async (slug: string) => {
  try {
    const products = await fetchStoreApi<WooProduct[]>(
      `products?slug=${encodeURIComponent(slug)}`,
    );

    // The Store API `slug` filter never matches slugs WordPress stored
    // percent-encoded (emoji / non-ASCII), so fall back to the bulk listing.
    return products[0] ?? (await findStoreProductBySlug(slug));
  } catch (error) {
    // The single-product lookup can 500 even when the bulk listing (already
    // fetched for generateStaticParams) is healthy. Fall back to it instead
    // of failing the whole build over one flaky product endpoint.
    if (error instanceof WooCommerceError && error.status >= 500) {
      return findStoreProductBySlug(slug);
    }

    throw error;
  }
});

export const getProductById = cache(async (id: number) =>
  fetchStoreApi<WooProduct>(`products/${id}`),
);

/**
 * Hydrates a list of product IDs into full Store API product objects, returned
 * in the same order as `ids` (the Store API's `include` filter does not
 * preserve order). Used to render WooCommerce's own related / up-sell products
 * with the same pricing and variant data as the rest of the catalogue.
 */
export const getProductsByIds = cache(async (ids: number[]) => {
  if (ids.length === 0) return [];

  const products = await fetchStoreApi<WooProduct[]>(
    `products?include=${ids.join(",")}&per_page=${ids.length}`,
  );
  const byId = new Map(products.map((product) => [product.id, product]));

  return ids
    .map((id) => byId.get(id))
    .filter((product): product is WooProduct => Boolean(product));
});

/**
 * Resolves the full price/stock/image data for every variation of a variable
 * product. The Store API only embeds lightweight `{ id, attributes }` entries
 * on the parent — each variation must be fetched individually as its own
 * product-shaped object.
 */
export const getProductVariations = cache(async (product: WooProduct) => {
  if (!product.has_options || !product.variations?.length) return [];

  return Promise.all(
    product.variations.map((variation) => getProductById(variation.id)),
  );
});

export const getProductReviews = cache(async (productId: number) =>
  fetchStoreApi<WooProductReview[]>(
    `products/reviews?product_id=${encodeURIComponent(productId)}&per_page=20`,
  ),
);

/** One page of the whole catalogue, for the "All products" page. */
export const getAllProductsListing = cache(
  async (page: number, perPage = 12, options: CatalogListingOptions = {}) => {
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const params = new URLSearchParams({
      page: String(safePage),
      per_page: String(perPage),
    });
    appendCatalogOptions(params, options);

    const response = await fetchStoreApiResponse(`products?${params}`);
    const products = (await readStoreApiJson(response)) as WooProduct[];

    return {
      products,
      page: safePage,
      perPage,
      total: Number(response.headers.get("x-wp-total") ?? products.length),
      totalPages: Number(response.headers.get("x-wp-totalpages") ?? 1),
    };
  },
);

/** Products per batch on the Best Deals page. */
const BEST_DEALS_PAGE_SIZE = 24;
/** How many top discounts Best Deals shows while no product is starred. */
const TOP_DISCOUNTS_WITHOUT_PICKS = 24;

/** Every product matching a Store API filter, across all result pages. */
async function fetchAllStoreProducts(filter: string) {
  const products: WooProduct[] = [];
  for (let page = 1; ; page++) {
    const response = await fetchStoreApiResponse(
      `products?${filter}&per_page=100&page=${page}`,
    );
    const batch = (await readStoreApiJson(response)) as WooProduct[];
    products.push(...batch);
    const totalPages = Number(response.headers.get("x-wp-totalpages") ?? 1);
    if (batch.length === 0 || page >= totalPages) return products;
  }
}

const byBiggestDiscount = (a: WooProduct, b: WooProduct) =>
  getDiscountPercent(b) - getDiscountPercent(a);

/**
 * The Best Deals list, biggest discount first. The store owner picks deals by
 * starring products ("Featured") in WooCommerce; until any are starred, the
 * biggest discounts in the store are shown instead, so the page never lists
 * the whole catalogue.
 */
const getBestDealsList = cache(async () => {
  const picks = await fetchAllStoreProducts("featured=true");
  if (picks.length > 0) {
    return { products: picks.sort(byBiggestDiscount), handPicked: true };
  }

  const onSale = await fetchAllStoreProducts("on_sale=true");
  return {
    products: onSale
      .filter((product) => product.on_sale)
      .sort(byBiggestDiscount)
      .slice(0, TOP_DISCOUNTS_WITHOUT_PICKS),
    handPicked: false,
  };
});

export const getSaleProducts = cache(async (page: number) => {
  const perPage = BEST_DEALS_PAGE_SIZE;
  const { products, handPicked } = await getBestDealsList();
  const totalPages = Math.max(1, Math.ceil(products.length / perPage));
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;

  return {
    products: products.slice((safePage - 1) * perPage, safePage * perPage),
    handPicked,
    page: safePage,
    perPage,
    total: products.length,
    totalPages,
  };
});

export const searchProducts = cache(
  async (
    query: string,
    page: number,
    perPage = 24,
    options: CatalogListingOptions = {},
  ) => {
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const params = new URLSearchParams({
      search: query,
      page: String(safePage),
      per_page: String(perPage),
    });
    appendCatalogOptions(params, options);
    const response = await fetchStoreApiResponse(
      `products?${params}`,
    );
    const products = (await readStoreApiJson(response)) as WooProduct[];

    return {
      products,
      page: safePage,
      perPage,
      total: Number(response.headers.get("x-wp-total") ?? products.length),
      totalPages: Number(response.headers.get("x-wp-totalpages") ?? 1),
    };
  },
);

export const getHomepageCommerceData = cache(async () => {
  const [products, categories] = await Promise.all([
    fetchStoreApi<WooProduct[]>(
      "products?orderby=date&order=desc&per_page=8",
    ),
    getStoreCategories(),
  ]);

  return {
    products,
    categories: categories.filter((category) => category.parent === 0),
    /** Every category (any depth) that currently has products. */
    stockedCategorySlugs: new Set(categories.map((category) => category.slug)),
    featuredDiscoveryProduct: selectFirstProductWithImage(products),
  };
});

export function formatMoneyAmount(amount: number, currencyCode: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatMinorAmount(product: WooProduct, minorAmount: string) {
  return formatMoneyAmount(
    getMajorAmount(minorAmount, product.prices.currency_minor_unit),
    product.prices.currency_code,
  );
}

function getMajorAmount(minorAmount: string, currencyMinorUnit: number) {
  const divisor = 10 ** currencyMinorUnit;
  const amount = Number(minorAmount) / divisor;

  return Number.isFinite(amount) ? amount : 0;
}

export function formatPrice(product: WooProduct) {
  // Variable products carry a min–max range instead of a single price.
  const minorAmount =
    product.prices.price_range?.min_amount ?? product.prices.price;

  return formatMinorAmount(product, minorAmount);
}

export function formatRegularPrice(product: WooProduct) {
  const { regular_price, price } = product.prices;

  // Fall back to the current price when a regular price isn't set.
  return formatMinorAmount(product, regular_price || price);
}

/** Raw numeric price (major units) matching what `formatPrice` displays. */
export function getRawPrice(product: WooProduct) {
  const minorAmount =
    product.prices.price_range?.min_amount ?? product.prices.price;

  return getMajorAmount(minorAmount, product.prices.currency_minor_unit);
}

/** "₹180 – ₹280" when the product has a real min–max range, else null. */
export function formatPriceRange(product: WooProduct) {
  const range = product.prices.price_range;
  if (!range || range.min_amount === range.max_amount) return null;

  const min = formatMinorAmount(product, range.min_amount);
  const max = formatMinorAmount(product, range.max_amount);

  return `${min} – ${max}`;
}

/** Percentage off the regular price, rounded; 0 when not on sale or not a real discount. */
export function getDiscountPercent(product: WooProduct) {
  const regular = Number(product.prices.regular_price);
  const current = Number(product.prices.price);

  if (!product.on_sale || !regular || current >= regular) return 0;

  return Math.round(((regular - current) / regular) * 100);
}

/** Amount saved off the regular price (major units); 0 when not on sale. */
export function getSavingsAmount(product: WooProduct) {
  if (!product.on_sale) return 0;

  const { currency_minor_unit, regular_price } = product.prices;
  const regular = getMajorAmount(regular_price, currency_minor_unit);
  const current = getRawPrice(product);

  return regular > current ? regular - current : 0;
}
