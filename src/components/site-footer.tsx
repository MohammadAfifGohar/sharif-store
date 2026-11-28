import Image from "next/image";
import Link from "next/link";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { InstallAppButton } from "@/components/install-app-button";
import { Separator } from "@/components/ui/separator";
import {
  absoluteUrl,
  SELLER,
  SITE_NAME,
  SUPPORT_EMAIL,
} from "@/lib/site-config";
import { getWhatsAppChatUrl } from "@/lib/whatsapp-order";

const WHATSAPP_URL = getWhatsAppChatUrl(
  "Hello The Sharif Store, I would like to know more about your products.",
);

export function SiteFooter() {
  return (
    <footer className="bg-foreground text-background">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 py-6 sm:py-8 md:grid-cols-[1.4fr_0.6fr_0.6fr] md:gap-12">
          <div className="col-span-2 md:col-span-1">
            <div className="relative -ml-4 h-14 w-40 sm:h-16 sm:w-44">
              <Image
                src="/sharif-store-logo-footer.png"
                alt={SITE_NAME}
                fill
                sizes="176px"
                className="object-contain object-left"
              />
            </div>
            <p className="mt-4 max-w-md text-sm leading-6 text-background/60">
              Beauty, gifts and useful everyday discoveries—all in one
              thoughtfully arranged place.
            </p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em]">
              Explore
            </p>
            <div className="mt-5 flex flex-col gap-3 text-sm text-background/65">
              <Link href="/shop">All products</Link>
              <Link href="/#categories">Categories</Link>
              <Link href="/best-deals">Offers</Link>
              <InstallAppButton variant="footer" />
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em]">
              Help
            </p>
            <div className="mt-5 flex flex-col gap-3 text-sm text-background/65">
              <Link href="/contact">Contact</Link>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5"
              >
                <WhatsAppIcon className="size-4 text-[#25D366]" aria-hidden="true" />
                WhatsApp us
              </a>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all">
                {SUPPORT_EMAIL}
              </a>
              <a href={absoluteUrl("/my-account/")}>My account</a>
              <Link href="/terms-conditions#returns">Returns &amp; refunds</Link>
              <Link href="/terms-conditions#delivery">Shipping</Link>
              <Link href="/terms-conditions">Terms &amp; Conditions</Link>
              <Link href="/privacy-policy">Privacy policy</Link>
            </div>
          </div>
        </div>

        <Separator className="bg-background/15" />

        <div className="flex flex-col items-center justify-between gap-2 pt-6 text-center text-xs leading-5 text-background/50 sm:flex-row sm:items-start sm:gap-6 sm:pt-7 sm:text-left">
          <p className="shrink-0">
            © {new Date().getFullYear()} {SITE_NAME}
          </p>
          <p className="max-w-2xl sm:text-right">
            Sold by {SELLER.shopName}, operated by {SELLER.operatorName},{" "}
            {SELLER.address}.
            {SELLER.gstin ? ` GSTIN: ${SELLER.gstin}.` : null}
          </p>
        </div>
      </div>
    </footer>
  );
}
