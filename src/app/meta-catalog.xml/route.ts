import { textFromHtml } from "@/lib/html-text";
import { getProductPath } from "@/lib/product-route";
import { absoluteUrl, SITE_NAME } from "@/lib/site-config";
import {
  getAllStoreProducts,
  getProductVariations,
  type WooProduct,
} from "@/lib/woocommerce";

/**
 * Product feed for Meta Commerce Manager (Facebook, Instagram Shopping and the
 * WhatsApp catalog), in the RSS 2.0 format Meta reads. Add this URL as a
 * scheduled feed in Commerce Manager; every link points at this storefront.
 * Each shade or size of a variable product is its own item, grouped by
 * item_group_id and linked with ?variant= so its page opens on that option.
 */
// Built on request (Meta fetches it about once a day), not at build time, so
// the build does not load all 352+ products from WordPress at once.
export const dynamic = "force-dynamic";

const MAX_TITLE = 150;
const MAX_DESCRIPTION = 5000;
const MAX_EXTRA_IMAGES = 9;

function xml(value: string) {
  return value
    // Characters XML 1.0 does not allow.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clip(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

function money(minorAmount: string, product: WooProduct) {
  const amount = Number(minorAmount) / 10 ** product.prices.currency_minor_unit;
  return Number.isFinite(amount) && amount > 0
    ? `${amount.toFixed(2)} ${product.prices.currency_code}`
    : null;
}

/** "Shade: 01 White Ivory, Size: 30ml" → Meta's variant fields. */
function variantFields(label: string | undefined) {
  const fields: Record<string, string> = {};
  for (const part of (label ?? "").split(",")) {
    const [name, ...rest] = part.split(":");
    const value = rest.join(":").trim();
    if (!name || !value) continue;
    const key = /size|quantity|weight|volume|pack/i.test(name) ? "size" : "color";
    fields[key] = fields[key] ? `${fields[key]} / ${value}` : value;
  }
  return fields;
}

function item(
  product: WooProduct,
  {
    parent,
    link,
    variantLabel,
  }: { parent: WooProduct; link: string; variantLabel?: string },
) {
  const images = product.images.length ? product.images : parent.images;
  const regular = money(product.prices.regular_price || product.prices.price, product);
  if (!images[0] || !regular) return null;

  const current = money(product.prices.price, product);
  const onSale =
    current !== null &&
    Number(product.prices.price) < Number(product.prices.regular_price);
  const description = clip(
    textFromHtml(parent.description) ||
      textFromHtml(parent.short_description) ||
      parent.name,
    MAX_DESCRIPTION,
  );
  const title = clip(
    variantLabel ? `${parent.name} – ${variantLabel}` : parent.name,
    MAX_TITLE,
  );

  const fields: Array<[string, string]> = [
    ["g:id", String(product.id)],
    ["g:title", title],
    ["g:description", description],
    ["g:availability", product.is_in_stock ? "in stock" : "out of stock"],
    ["g:condition", "new"],
    ["g:price", regular],
    ...(onSale ? [["g:sale_price", current] as [string, string]] : []),
    ["g:link", link],
    ["g:image_link", images[0].src],
    ...images
      .slice(1, 1 + MAX_EXTRA_IMAGES)
      .map((image) => ["g:additional_image_link", image.src] as [string, string]),
    // Unbranded items (toys, gifts) are sold under the store's own name.
    ["g:brand", parent.brands[0]?.name ?? SITE_NAME],
    ["g:product_type", parent.categories[0]?.name ?? ""],
  ];
  if (product !== parent) {
    fields.push(["g:item_group_id", String(parent.id)]);
    for (const [key, value] of Object.entries(variantFields(product.variation))) {
      fields.push([`g:${key}`, value]);
    }
  }

  return `<item>${fields
    .filter(([, value]) => value)
    .map(([tag, value]) => `<${tag}>${xml(value)}</${tag}>`)
    .join("")}</item>`;
}

async function productItems(product: WooProduct) {
  const category = product.categories[0];
  if (!category) return [];
  const path = getProductPath(category.slug, product.slug);

  if (product.type === "variable" && product.variations?.length) {
    try {
      const variations = await getProductVariations(product);
      return variations.map((variation) => {
        const variant = variantFields(variation.variation);
        return item(variation, {
          parent: product,
          link: absoluteUrl(`${path}?variant=${variation.id}`),
          variantLabel: variant.color ?? variant.size,
        });
      });
    } catch {
      // Variations could not load: list the product once, at its lowest price.
    }
  }

  return [item(product, { parent: product, link: absoluteUrl(path) })];
}

export async function GET() {
  const products = await getAllStoreProducts();
  const items = (await Promise.all(products.map(productItems))).flat();

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${xml(SITE_NAME)}</title>
<link>${xml(absoluteUrl("/"))}</link>
<description>${xml(`${SITE_NAME} product catalogue`)}</description>
${items.filter(Boolean).join("\n")}
</channel>
</rss>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  });
}
