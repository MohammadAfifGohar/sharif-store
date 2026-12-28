import { WHATSAPP_NUMBER } from "@/lib/site-config";

/**
 * Where a visitor came from, read from a link's ?from= value, so a WhatsApp
 * message can tell the store which channel brought the customer.
 */
export const TRAFFIC_SOURCES = {
  insta: "Instagram",
  fb: "Facebook",
  wa: "WhatsApp",
} as const;

export type TrafficSource = keyof typeof TRAFFIC_SOURCES;

export function parseTrafficSource(value: unknown): TrafficSource | null {
  return typeof value === "string" && Object.hasOwn(TRAFFIC_SOURCES, value)
    ? (value as TrafficSource)
    : null;
}

function sourceLines(source: TrafficSource | null | undefined) {
  return source ? ["", `(From ${TRAFFIC_SOURCES[source]})`] : [];
}

/** wa.me chat link with a pre-filled message, for "contact us" links. */
export function getWhatsAppChatUrl(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** General "I want to order" chat, for the main button on the /links page. */
export function getWhatsAppGeneralOrderUrl(source?: TrafficSource | null) {
  return getWhatsAppChatUrl(
    [
      "Hello The Sharif Store! I would like to place an order.",
      ...sourceLines(source),
    ].join("\n"),
  );
}

type WhatsAppOrderDetails = {
  productName: string;
  price: string;
  productUrl: string;
  source?: TrafficSource | null;
};

export function getWhatsAppOrderUrl({
  productName,
  price,
  productUrl,
  source,
}: WhatsAppOrderDetails) {
  const message = [
    "Hello The Sharif Store! I would like to order this product:",
    "",
    `*Product:* ${productName}`,
    `*Price:* ${price}`,
    `*Product link:* ${productUrl}`,
    "",
    "Please share its availability and delivery details.",
    ...sourceLines(source),
  ].join("\n");

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** Asks the store to message the customer when a product is back in stock. */
export function getWhatsAppStockAlertUrl({
  productName,
  productUrl,
  source,
}: {
  productName: string;
  productUrl: string;
  source?: TrafficSource | null;
}) {
  return getWhatsAppChatUrl(
    [
      "Hello The Sharif Store! Please let me know when this product is back in stock:",
      "",
      `*Product:* ${productName}`,
      `*Product link:* ${productUrl}`,
      ...sourceLines(source),
    ].join("\n"),
  );
}

type WhatsAppBagOrderItem = {
  name: string;
  quantity: number;
  unitPriceDisplay: string;
  productUrl: string;
};

export function getWhatsAppBagOrderUrl(
  items: WhatsAppBagOrderItem[],
  subtotalDisplay: string,
) {
  const itemLines = items.flatMap((item, index) => [
    `${index + 1}. *${item.name}*`,
    `   Qty: ${item.quantity} x ${item.unitPriceDisplay}`,
    `   ${item.productUrl}`,
  ]);

  const message = [
    "Hello The Sharif Store! I would like to order these products:",
    "",
    ...itemLines,
    "",
    `*Total:* ${subtotalDisplay}`,
    "",
    "Please share their availability and delivery details.",
  ].join("\n");

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
