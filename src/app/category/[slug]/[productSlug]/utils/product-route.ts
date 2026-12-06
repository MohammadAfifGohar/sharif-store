import type { Metadata } from "next";

import {
  formatPrice,
  formatRegularPrice,
  getProductBySlug,
  getStoreProducts,
  type WooProduct,
} from "@/lib/woocommerce";
import { textFromHtml } from "@/lib/html-text";
import {
  parseProductDescription,
  type ProductDescription,
} from "@/lib/product-description";
import { decodeSlug, getProductPath } from "@/lib/product-route";
import { isReturnPolicyAttribute } from "@/lib/return-policy";
import { absoluteUrl, SELLER } from "@/lib/site-config";
import { getWhatsAppOrderUrl } from "@/lib/whatsapp-order";

type RouteCategory = WooProduct["categories"][number];

/**
 * The category a product canonicalises to. A product can live in several
 * categories (and thus be reachable at several URLs); we pick a single stable
 * one — its first category — so every variant points at one canonical URL.
 */
function getPrimaryCategory(product: WooProduct): RouteCategory | null {
  return product.categories[0] ?? null;
}

export function getCanonicalProductPath(product: WooProduct) {
  const category = getPrimaryCategory(product);
  return category ? getProductPath(category.slug, product.slug) : null;
}

function getMetadataDescription(product: WooProduct) {
  const description =
    textFromHtml(product.short_description) ||
    textFromHtml(product.description) ||
    `Shop ${product.name} at The Sharif Store. Browse product details, pricing and availability.`;

  return description.length > 160
    ? `${description.slice(0, 157).trimEnd()}...`
    : description;
}

type ProductSpec = {
  label: string;
  value: string;
};

export type ProductRouteData = {
  category: RouteCategory;
  product: WooProduct;
};

export type ProductViewModel = {
  discountPercent: number;
  description: string;
  shortDescription: string;
  /** The description split into sections for the "About this product" block. */
  about: ProductDescription;
  productPath: string;
  productPrice: string;
  regularPrice: string;
  averageRating: number;
  hasRating: boolean;
  isInStock: boolean;
  stockLabel: string;
  specs: ProductSpec[];
  whatsAppOrderUrl: string;
};

/**
 * Resolves a product for the `/category/[slug]/[productSlug]` route, ensuring
 * the product actually belongs to the category in the URL.
 */
export async function getProductRouteData(
  categorySlug: string,
  productSlug: string,
): Promise<ProductRouteData | null> {
  const product = await getProductBySlug(productSlug);

  if (!product) return null;

  const category = product.categories.find(
    (item) => item.slug === categorySlug,
  );

  return category ? { category, product } : null;
}

/**
 * Where to send a visitor whose link names a category the product is not in
 * (an old link after the product moved, or a parent category such as
 * Fragrances for a product only in Perfumes). Null if the product is gone.
 */
export async function getProductRedirectPath(productSlug: string) {
  const product = await getProductBySlug(productSlug);
  return product ? getCanonicalProductPath(product) : null;
}

export async function getProductMetadata(
  categorySlug: string,
  productSlug: string,
): Promise<Metadata> {
  const data = await getProductRouteData(categorySlug, productSlug);

  if (!data) {
    return {
      title: "Product not found",
      robots: { index: false, follow: false },
    };
  }

  const { product } = data;
  const description = getMetadataDescription(product);
  // Canonicalise every category variant of this product to one stable URL.
  const canonical =
    getCanonicalProductPath(product) ??
    getProductPath(data.category.slug, product.slug);
  const image = product.images[0];

  return {
    title: product.name,
    description,
    alternates: { canonical },
    openGraph: {
      title: product.name,
      description,
      url: canonical,
      images: image ? [{ url: image.src, alt: image.alt || product.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: image ? [image.src] : undefined,
    },
  };
}

/**
 * Pre-renders product pages at build time. Each product is emitted under its
 * primary category so the generated path matches the canonical URL.
 */
export async function getProductStaticParams() {
  const products = await getStoreProducts();

  return products
    .map((product) => {
      const category = getPrimaryCategory(product);
      return category
        ? { slug: category.slug, productSlug: decodeSlug(product.slug) }
        : null;
    })
    .filter((params): params is { slug: string; productSlug: string } =>
      params !== null,
    );
}

/**
 * Pack declarations required by the Legal Metrology (Packaged Commodities)
 * Rules. They come from plain (non-variation) WooCommerce attributes, so the
 * store owner adds them in WordPress under Product data → Attributes. These
 * names are listed first, in this order; any other plain attribute follows.
 */
const DECLARATION_ORDER = [
  "manufactured by",
  "manufacturer",
  "marketed by",
  "imported by",
  "importer",
  "packed by",
  "net quantity",
  "country of origin",
  "best before",
  "expiry",
  "customer care",
];

function getDeclarationRank(label: string) {
  const rank = DECLARATION_ORDER.indexOf(label.trim().toLowerCase());
  return rank === -1 ? DECLARATION_ORDER.length : rank;
}

function getAttributeSpecs(product: WooProduct): ProductSpec[] {
  return product.attributes
    .filter((attribute) => !attribute.has_variations)
    // Shown in the trust list under the buttons instead (see return-policy.ts).
    .filter((attribute) => !isReturnPolicyAttribute(attribute.name))
    .map((attribute) => ({
      label: attribute.name,
      value: attribute.terms.map((term) => term.name).join(", "),
    }))
    .filter((spec) => spec.label.trim() && spec.value.trim())
    .sort((a, b) => getDeclarationRank(a.label) - getDeclarationRank(b.label));
}

function getProductSpecs(product: WooProduct): ProductSpec[] {
  const specs: Array<ProductSpec | null> = [
    ...getAttributeSpecs(product),
    product.sku ? { label: "SKU", value: product.sku } : null,
    product.formatted_weight && product.formatted_weight !== "N/A"
      ? { label: "Weight", value: product.formatted_weight }
      : null,
    product.formatted_dimensions && product.formatted_dimensions !== "N/A"
      ? { label: "Dimensions", value: product.formatted_dimensions }
      : null,
    { label: "Sold by", value: SELLER.shopName },
  ];

  return specs.filter((spec): spec is ProductSpec => spec !== null);
}

/**
 * Derives everything the product page needs to render from the raw WooCommerce
 * product, keeping the page component purely presentational.
 */
export function getProductViewModel({
  category,
  product,
}: ProductRouteData): ProductViewModel {
  const productPath = getProductPath(category.slug, product.slug);
  const productPrice = formatPrice(product);
  const averageRating = Number(product.average_rating);
  const regularPriceAmount = Number(product.prices.regular_price);
  const currentPriceAmount = Number(product.prices.price);
  const discountPercent =
    product.on_sale &&
    regularPriceAmount > 0 &&
    currentPriceAmount < regularPriceAmount
      ? Math.round(
          ((regularPriceAmount - currentPriceAmount) / regularPriceAmount) * 100,
        )
      : 0;

  return {
    discountPercent,
    description:
      textFromHtml(product.description) ||
      textFromHtml(product.short_description) ||
      "A curated pick from The Sharif Store.",
    shortDescription: textFromHtml(product.short_description),
    about: parseProductDescription(product.description, product.name),
    productPath,
    productPrice,
    regularPrice: formatRegularPrice(product),
    averageRating,
    hasRating: product.review_count > 0 && averageRating > 0,
    isInStock: product.is_in_stock,
    stockLabel: product.is_in_stock ? "In stock" : "Currently out of stock",
    specs: getProductSpecs(product),
    whatsAppOrderUrl: getWhatsAppOrderUrl({
      productName: product.name,
      price: productPrice,
      productUrl: absoluteUrl(productPath),
    }),
  };
}
