import { PhoneIcon } from "lucide-react";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { FACEBOOK_URL, INSTAGRAM_URL, WHATSAPP_NUMBER } from "@/lib/site-config";
import { getWhatsAppGeneralOrderUrl, type TrafficSource } from "@/lib/whatsapp-order";

import { FacebookIcon, InstagramIcon } from "./social-icons";

const secondaryClass =
  "flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-semibold transition-colors hover:border-foreground/30";

/** The big WhatsApp order button, then call and the social profiles. */
export function LinkButtons({ source }: { source: TrafficSource | null }) {
  return (
    <div className="flex flex-col gap-2.5">
      <a
        href={getWhatsAppGeneralOrderUrl(source)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-14 items-center justify-center gap-2.5 rounded-xl bg-[#25D366] text-base font-bold text-white shadow-[0_8px_22px_rgba(37,211,102,0.35)] transition-transform active:scale-[0.98]"
      >
        <WhatsAppIcon aria-hidden="true" className="size-5" />
        Order on WhatsApp
      </a>
      <div className="grid grid-cols-3 gap-2.5">
        <a href={`tel:+${WHATSAPP_NUMBER}`} className={secondaryClass}>
          <PhoneIcon aria-hidden="true" className="size-4 text-primary" />
          Call
        </a>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={secondaryClass}
        >
          <InstagramIcon aria-hidden="true" className="size-4 text-[#d62976]" />
          Instagram
        </a>
        <a
          href={FACEBOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={secondaryClass}
        >
          <FacebookIcon aria-hidden="true" className="size-4 text-[#1877F2]" />
          Facebook
        </a>
      </div>
    </div>
  );
}
