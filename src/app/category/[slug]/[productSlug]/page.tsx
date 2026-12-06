import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { ProductDeliveryCheck } from "./components/product-delivery-check";
import { ProductDescription } from "./components/product-description";
import { ProductTrust } from "./components/product-trust";
import { ProductPurchasePanel } from "./components/product-purchase-panel";
import { ProductVariantProvider } from "./components/product-variant-context";
import { ProductVariantGallery } from "./components/product-variant-gallery";
import { RelatedProducts } from "./components/product-related";
import {
  ProductReviews,
  ProductReviewsSkeleton,
} from "./components/product-reviews";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { RatingStars } from "@/components/rating-stars";
import {
  getProductMetadata,
  getCanonicalProductPath,
  getProductRedirectPath,
  getProductRouteData,
  getProductStaticParams,
  getProductViewModel,
} from "./utils/product-route";
import { SaleBadge } from "@/components/sale-badge";
import { ShareButton } from "@/components/share-button";
import { Badge } from "@/components/ui/badge";
import { getProductPath } from "@/lib/product-route";
import { absoluteUrl } from "@/lib/site-config";
import { decodeEntities, textFromHtml } from "@/lib/html-text";
import { getReturnPolicy } from "@/lib/return-policy";
import { getWhatsAppChatUrl } from "@/lib/whatsapp-order";
import {
  getProductReviews,
  getProductVariations,
  getRawPrice,
} from "@/lib/woocommerce";

export async function generateStaticParams() {
  return getProductStaticParams();
}

export async function generateMetadata(
  props: PageProps<"/category/[slug]/[productSlug]">,
): Promise<Metadata> {
  const { slug, productSlug } = await props.params;
  // Redirect here too (metadata resolves before the page streams), so an old
  // or parent-category link gets a real HTTP redirect, not a "not found" flash.
  if (!(await getProductRouteData(slug, productSlug))) {
    const target = await getProductRedirectPath(productSlug);
    if (target) redirect(target);
  }
  return getProductMetadata(slug, productSlug);
}

export default async function CategoryProductPage(
  props: PageProps<"/category/[slug]/[productSlug]">,
) {
  const { slug, productSlug } = await props.params;
  const searchParams = await props.searchParams;
  const variantParam = Array.isArray(searchParams?.variant)
    ? searchParams.variant[0]
    : searchParams?.variant;
  const initialVariantId = variantParam ? Number(variantParam) : null;
  const data = await getProductRouteData(slug, productSlug);

  if (!data) {
    // The product exists but not in this category (old link, or a parent
    // category page): send the visitor to its real page instead of a 404.
    const target = await getProductRedirectPath(productSlug);
    if (target) {
      redirect(variantParam ? `${target}?variant=${encodeURIComponent(variantParam)}` : target);
    }
    notFound();
  }

  const { category, product } = data;
  const view = getProductViewModel(data);
  const variations =
    product.type === "variable" ? await getProductVariations(product) : [];
  const canonicalPath =
    getCanonicalProductPath(product) ??
    getProductPath(category.slug, product.slug);
  const canonicalCategory = product.categories[0] ?? category;
  // Ratings markup only ever reflects real, approved WooCommerce reviews.
  // Products without reviews intentionally omit both fields — Google flags
  // that as a non-critical suggestion, and inventing ratings would violate
  // its review-snippet policy. getProductReviews is cache()d, so the
  // ProductReviews section below reuses this same request.
  const aggregateRating = view.hasRating
    ? {
        "@type": "AggregateRating",
        ratingValue: view.averageRating,
        reviewCount: product.review_count,
        bestRating: 5,
        worstRating: 1,
      }
    : undefined;
  const reviews = view.hasRating ? await getProductReviews(product.id) : [];
  const reviewSchema = reviews
    .filter((review) => review.rating > 0)
    .slice(0, 10)
    .map((review) => ({
      "@type": "Review",
      author: { "@type": "Person", name: review.reviewer || "Customer" },
      reviewRating: {
        "@type": "Rating",
        ratingValue: review.rating,
        bestRating: 5,
        worstRating: 1,
      },
      reviewBody: textFromHtml(review.review) || undefined,
    }));
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.images.map((image) => image.src),
    description: view.description,
    sku: product.sku || undefined,
    brand: product.brands[0]
      ? { "@type": "Brand", name: product.brands[0].name }
      : undefined,
    aggregateRating,
    review: reviewSchema.length > 0 ? reviewSchema : undefined,
    offers: {
      "@type": "Offer",
      url: absoluteUrl(canonicalPath),
      priceCurrency: product.prices.currency_code,
      price: getRawPrice(product).toFixed(product.prices.currency_minor_unit),
      availability: product.is_in_stock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: canonicalCategory.name,
        item: absoluteUrl(`/category/${canonicalCategory.slug}`),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: absoluteUrl(canonicalPath),
      },
    ],
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 pb-24 sm:px-6 sm:pb-12 lg:px-10 lg:pb-16">
      {[productSchema, breadcrumbSchema].map((schema) => (
        <script
          key={schema["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
          }}
        />
      ))}
      <div className="py-4">
        <Breadcrumbs
          items={[
            { label: category.name, href: `/category/${category.slug}` },
            { label: product.name },
          ]}
        />
      </div>

      <ProductVariantProvider
        variations={variations}
        initialVariantId={
          Number.isFinite(initialVariantId) ? initialVariantId : null
        }
      >
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
          <section className="min-w-0">
            <ProductVariantGallery
              images={product.images}
              productName={product.name}
              discountPercent={view.discountPercent}
            />
          </section>

          <section className="flex min-w-0 flex-col lg:sticky lg:top-28">
            <div className="flex items-start gap-3">
              <div className="flex flex-1 flex-wrap gap-2">
                <Badge variant="secondary">{category.name}</Badge>
                {product.brands.map((brand) => (
                  <Badge key={brand.id} variant="outline">
                    {brand.name}
                  </Badge>
                ))}
                {product.on_sale ? <SaleBadge /> : null}
              </div>
              <ShareButton title={product.name} className="-my-2 size-10" />
            </div>

            <h1 className="mt-4 font-heading text-2xl font-semibold capitalize tracking-tight text-[#423b3f] sm:text-4xl">
              {product.name}
            </h1>

            {view.shortDescription ? (
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
                {view.shortDescription}
              </p>
            ) : null}

            {view.hasRating ? (
              <div className="mt-3 flex items-center gap-2 text-sm">
                <RatingStars rating={view.averageRating} />
                <span className="font-semibold">
                  {view.averageRating.toFixed(1)}
                </span>
                <a
                  href="#product-reviews-heading"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  ({product.review_count}{" "}
                  {product.review_count === 1 ? "review" : "reviews"})
                </a>
              </div>
            ) : null}

            <ProductPurchasePanel
              categorySlug={category.slug}
              product={product}
            />

            <ProductDeliveryCheck />

            <ProductTrust
              returnPolicy={getReturnPolicy(product)}
              askUrl={getWhatsAppChatUrl(
                `Hi, I have a question about ${decodeEntities(product.name)}: ${absoluteUrl(canonicalPath)}`,
              )}
            />

            <ProductDescription description={view.about} />

            {view.specs.length > 0 ? (
              <h2 className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Product details
              </h2>
            ) : null}
            {view.specs.length > 0 ? (
              <dl className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                {view.specs.map((spec) => (
                  <div key={spec.label} className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">{spec.label}</dt>
                    <dd className="text-right font-medium">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>
        </div>
      </ProductVariantProvider>

      <Suspense fallback={null}>
        <RelatedProducts product={product} />
      </Suspense>

      <Suspense fallback={<ProductReviewsSkeleton />}>
        <ProductReviews
          productId={product.id}
          productName={product.name}
          reviewCount={product.review_count}
          averageRating={view.averageRating}
        />
      </Suspense>
    </main>
  );
}
