import Link from "next/link";
import {
  BadgeCheckIcon,
  BanknoteIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  TruckIcon,
} from "lucide-react";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { COD_ENABLED } from "@/lib/checkout";
import type { ReturnPolicy } from "@/lib/return-policy";

/**
 * Reassurance under the buy buttons: genuine products, COD, secure payment,
 * this product's return policy, and a WhatsApp link to ask about it.
 */
export function ProductTrust({
  returnPolicy,
  askUrl,
}: {
  returnPolicy: ReturnPolicy;
  askUrl: string;
}) {
  const points = [
    { icon: BadgeCheckIcon, title: "100% original products", detail: "Genuine stock from our shop in Deglur" },
    COD_ENABLED
      ? { icon: BanknoteIcon, title: "Cash on Delivery available", detail: "Or pay online, whichever you prefer" }
      : { icon: TruckIcon, title: "Fast delivery", detail: "1–2 days locally, 3–8 days by courier" },
    { icon: ShieldCheckIcon, title: "Secure payment", detail: "UPI, cards and net banking via Razorpay" },
    { icon: RotateCcwIcon, title: returnPolicy.title, detail: returnPolicy.detail, link: true },
  ];

  return (
    <div className="mt-6 flex flex-col gap-4">
      <ul className="grid gap-3 rounded-2xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
        {points.map((point) => {
          const Icon = point.icon;
          return (
            <li key={point.title} className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-background text-primary">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0 text-sm">
                <span className="block font-semibold leading-5">{point.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                  {point.detail}
                  {point.link ? (
                    <>
                      {" "}
                      <Link
                        href="/terms-conditions#returns"
                        className="font-medium text-foreground underline underline-offset-2"
                      >
                        Return policy
                      </Link>
                    </>
                  ) : null}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <a
        href={askUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold transition-colors hover:border-[#25D366] hover:bg-[#25D366]/5"
      >
        <WhatsAppIcon aria-hidden="true" className="size-4 text-[#25D366]" />
        Have a question? Ask us on WhatsApp
      </a>
    </div>
  );
}
