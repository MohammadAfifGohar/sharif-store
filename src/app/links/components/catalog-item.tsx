import Link from "next/link";
import { BellIcon } from "lucide-react";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { WpImage } from "@/components/wp-image";
import { getProductPath } from "@/lib/product-route";
import type { ProductCardItem } from "@/lib/product-variants";
import { absoluteUrl } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import {
  getWhatsAppOrderUrl,
  getWhatsAppStockAlertUrl,
  type TrafficSource,
} from "@/lib/whatsapp-order";
import {
  formatPrice,
  formatPriceRange,
  formatRegularPrice,
  getDiscountPercent,
} from "@/lib/woocommerce";

/** One product line of the /links catalogue: photo, price and WhatsApp order. */
export function CatalogItem({
  item,
  source,
}: {
  item: ProductCardItem;
  source: TrafficSource | null;
}) {
  const { product, variants } = item;
  const category = product.categories[0];
  if (!category) return null;

  const path = getProductPath(category.slug, product.slug);
  const productUrl = absoluteUrl(path);
  const inStock =
    variants.length > 0
      ? variants.some((variant) => variant.data.is_in_stock)
      : product.is_in_stock;
  const image = product.images[0] ?? variants[0]?.data.images[0];
  const price = formatPrice(product);
  const hasRange = formatPriceRange(product) !== null;
  const regular = formatRegularPrice(product);
  const discount = getDiscountPercent(product);
  const showRegular = product.on_sale && !hasRange && regular !== price;

  const whatsAppUrl = inStock
    ? getWhatsAppOrderUrl({
        productName: product.name,
        price: hasRange ? `from ${price}` : price,
        productUrl,
        source,
      })
    : getWhatsAppStockAlertUrl({ productName: product.name, productUrl, source });

  return (
    <li className="flex gap-3 rounded-2xl border border-border bg-background p-2.5">
      <Link
        href={path}
        className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-[#f8f6f7]"
      >
        {image ? (
          <WpImage
            src={image.src}
            wpSrcset={image.srcset}
            alt={image.alt || product.name}
            fill
            sizes="96px"
            className={cn("object-cover", !inStock && "opacity-60 grayscale")}
          />
        ) : null}
        {discount > 0 && inStock ? (
          <span className="absolute left-0 top-1.5 rounded-r-md bg-[#d9174b] px-1.5 py-0.5 text-[10px] font-black text-white">
            {discount}% OFF
          </span>
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <Link
          href={path}
          className="line-clamp-2 text-sm font-semibold capitalize leading-snug hover:text-primary"
        >
          {product.name}
        </Link>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
          <span className="font-heading text-base font-bold">
            {hasRange ? `From ${price}` : price}
          </span>
          {showRegular ? (
            <span className="text-xs text-muted-foreground line-through">{regular}</span>
          ) : null}
          {variants.length > 1 ? (
            <span className="text-[11px] text-muted-foreground">
              · {variants.length} options
            </span>
          ) : null}
        </div>

        {!inStock ? (
          <span className="mt-1 w-fit rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Out of stock
          </span>
        ) : null}

        <div className="mt-auto flex gap-2 pt-2">
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold",
              inStock
                ? "bg-[#25D366] text-white"
                : "border border-border bg-background text-foreground",
            )}
          >
            {inStock ? (
              <>
                <WhatsAppIcon aria-hidden="true" className="size-4" />
                Order on WhatsApp
              </>
            ) : (
              <>
                <BellIcon aria-hidden="true" className="size-3.5" />
                Notify me
              </>
            )}
          </a>
          <Link
            href={path}
            className="flex h-9 items-center justify-center rounded-lg border border-border px-3 text-xs font-semibold"
          >
            View
          </Link>
        </div>
      </div>
    </li>
  );
}
