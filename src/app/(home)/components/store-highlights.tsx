import {
  BanknoteIcon,
  MessageCircleIcon,
  ShieldCheckIcon,
  TruckIcon,
  ZapIcon,
} from "lucide-react";

import { COD_ENABLED } from "@/lib/checkout";
import { WHATSAPP_NUMBER } from "@/lib/site-config";

/**
 * Slim strip of the facts shoppers ask about most. The free-shipping amount
 * comes from WooCommerce's shipping settings; delivery times match the
 * Terms & Conditions page.
 */
export function StoreHighlights({ freeShippingFrom }: { freeShippingFrom: number | null }) {
  const items = [
    freeShippingFrom !== null
      ? {
          icon: TruckIcon,
          title: `Free shipping over ₹${freeShippingFrom.toLocaleString("en-IN")}`,
          copy: "On orders placed on this website",
        }
      : null,
    COD_ENABLED
      ? { icon: BanknoteIcon, title: "Cash on Delivery", copy: "Or pay online with UPI & cards" }
      : { icon: ShieldCheckIcon, title: "Secure online payment", copy: "UPI, cards & net banking" },
    { icon: ZapIcon, title: "Fast delivery", copy: "1–2 days locally, 3–8 days by courier" },
    {
      icon: MessageCircleIcon,
      title: "Questions? WhatsApp us",
      copy: "Talk to a real person at our store",
      href: `https://wa.me/${WHATSAPP_NUMBER}`,
    },
  ].filter((item) => item !== null);

  return (
    <section aria-label="Why shop with us" className="border-t border-border bg-secondary/60">
      <ul className="mx-auto grid max-w-[1440px] grid-cols-2 gap-x-3 gap-y-4 px-4 py-4 sm:px-6 lg:grid-cols-4 lg:px-10">
        {items.map((item) => {
          const Icon = item.icon;
          const body = (
            <>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-primary">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold leading-tight sm:text-sm">{item.title}</span>
                <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground sm:text-xs">
                  {item.copy}
                </span>
              </span>
            </>
          );

          return (
            <li key={item.title}>
              {"href" in item && item.href ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-lg hover:text-primary"
                >
                  {body}
                </a>
              ) : (
                <div className="flex items-center gap-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
