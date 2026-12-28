"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon, GiftIcon } from "lucide-react";

import type { CouponOffer } from "@/lib/coupons";
import { formatMoneyAmount } from "@/lib/woocommerce";

/**
 * "10% off on orders of ₹1,000 or more", built from the coupon's own rules so
 * it always matches what checkout applies.
 */
function describeOffer(offer: CouponOffer) {
  const parts: string[] = [];
  if (offer.amount > 0) {
    if (offer.discountType === "percent") parts.push(`${offer.amount}% off`);
    else if (offer.discountType === "fixed_product") {
      parts.push(`${formatMoneyAmount(offer.amount, "INR")} off each item`);
    } else parts.push(`${formatMoneyAmount(offer.amount, "INR")} off`);
  }
  if (offer.freeShipping) parts.push("free shipping");
  const text = parts.join(" + ") || "Special offer";
  return offer.minimumAmount > 0
    ? `${text} on orders of ${formatMoneyAmount(offer.minimumAmount, "INR")} or more`
    : text;
}

/** The coupons marked [show] in WooCommerce, each with a copy button. */
export function OfferList({ offers }: { offers: CouponOffer[] }) {
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (offers.length === 0) return null;

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      // Clipboard can be blocked inside in-app browsers; the code is visible anyway.
    }
  }

  return (
    <section aria-labelledby="offers-heading" className="flex flex-col gap-2">
      <h2
        id="offers-heading"
        className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground"
      >
        <GiftIcon aria-hidden="true" className="size-3.5 text-primary" />
        Today&apos;s offers
      </h2>
      <ul className="flex flex-col gap-2">
        {offers.map((offer) => (
          <li
            key={offer.code}
            className="flex items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3.5 py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{describeOffer(offer)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Use code{" "}
                <span className="font-mono font-bold tracking-wider text-foreground">
                  {offer.code.toUpperCase()}
                </span>{" "}
                at checkout
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copy(offer.code.toUpperCase())}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-background px-2.5 py-1.5 text-xs font-semibold shadow-sm ring-1 ring-border"
              aria-label={`Copy code ${offer.code.toUpperCase()}`}
            >
              {copied === offer.code.toUpperCase() ? (
                <>
                  <CheckIcon aria-hidden="true" className="size-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <CopyIcon aria-hidden="true" className="size-3.5" />
                  Copy
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
