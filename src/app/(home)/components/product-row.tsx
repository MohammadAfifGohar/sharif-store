import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import type { ProductCardItem } from "@/lib/product-variants";

/** A titled row of product cards with a "View all" link, for the home page. */
export function ProductRow({
  id,
  eyebrow,
  title,
  href,
  items,
}: {
  id: string;
  eyebrow: string;
  title: string;
  href: string;
  items: ProductCardItem[];
}) {
  if (items.length === 0) return null;

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10"
    >
      <div className="mb-6 flex items-end justify-between gap-5 sm:mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </p>
          <h2
            id={`${id}-title`}
            className="mt-2 font-heading text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            {title}
          </h2>
        </div>
        <Link
          href={href}
          className="shrink-0 text-sm font-semibold text-primary hover:underline"
        >
          View all
        </Link>
      </div>

      <div className="-mx-3 grid grid-cols-2 gap-1 sm:mx-0 sm:gap-x-5 sm:gap-y-8 lg:grid-cols-4">
        {items.map((item) => (
          <ProductCard
            key={item.product.id}
            product={item.product}
            categorySlug={item.product.categories[0].slug}
            variants={item.variants}
          />
        ))}
      </div>
    </section>
  );
}
