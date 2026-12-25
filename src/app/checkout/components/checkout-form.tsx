"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDownIcon,
  LoaderCircleIcon,
  LockIcon,
  PackageCheckIcon,
  MapPinIcon,
  ShoppingBagIcon,
  ZapIcon,
} from "lucide-react";

import { useBag } from "@/components/bag-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BagChangeNotice } from "@/components/bag-change-notice";
import { CouponPanel } from "@/components/coupon-panel";
import { FreeShippingProgress } from "@/components/free-shipping-progress";
import { LinePrice } from "@/components/line-price";
import { OrderTotalRow, SavingsBanner } from "@/components/order-total";
import { ShippingSummary } from "@/components/shipping-summary";
import { useBagPriceCheck } from "@/hooks/use-bag-price-check";
import { lookupPin, type PinLookup } from "@/hooks/use-pin-lookup";
import { useCoupon } from "@/hooks/use-coupon";
import { useShippingRules } from "@/hooks/use-shipping-rules";
import { isValidPin, setDeliveryPin, useDeliveryPin } from "@/lib/delivery-pin";
import { getFreeShippingThreshold } from "@/lib/shipping";
import { getBagRegularTotal, getBagSubtotal, getBagTotalCount } from "@/lib/bag";
import { clearBuyNow, useBuyNowItem } from "@/lib/buy-now-store";
import { Textarea } from "@/components/ui/textarea";
import {
  checkoutCustomerSchema,
  COD_ADVANCE_AMOUNT,
  getCodAdvance,
  getOrderTotals,
  getPaymentMethodsForPin,
  INDIAN_STATES,
  type CheckoutCustomer,
  type CheckoutSession,
  type CodOrderResult,
  LOCAL_COD_PINCODES,
  type PaymentMethod,
} from "@/lib/checkout";
import { absoluteUrl, SITE_NAME } from "@/lib/site-config";
import { formatMoneyAmount } from "@/lib/woocommerce";
import { cn } from "@/lib/utils";

import { loadRazorpay, openRazorpay } from "./razorpay-script";

type Status = "idle" | "starting" | "paying" | "verifying" | "done";

const inputClassName = "h-12 rounded-sm focus-visible:ring-1!";

type PaymentOption = {
  value: PaymentMethod;
  label: string;
  description: string;
};

/** The payment choices for this order: full COD only in our local area. */
function getPaymentOptions(
  methods: PaymentMethod[],
  total: number,
  currencyCode: string,
): PaymentOption[] {
  const advance = getCodAdvance(total);
  const options: Record<PaymentMethod, PaymentOption> = {
    razorpay: {
      value: "razorpay",
      label: "Pay online",
      description: "UPI, cards, net banking & wallets via Razorpay",
    },
    cod: {
      value: "cod",
      label: "Cash on Delivery",
      description: "Pay in cash when your order arrives",
    },
    cod_advance: {
      value: "cod_advance",
      label: `Cash on Delivery (${formatMoneyAmount(advance, currencyCode)} advance)`,
      description: `Pay ${formatMoneyAmount(advance, currencyCode)} online now, ${formatMoneyAmount(total - advance, currencyCode)} in cash when your order arrives`,
    },
  };
  return methods.map((method) => options[method]);
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { message?: string };

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong. Please try again.");
  }

  return data;
}

/** What the PIN code told us, under the PIN field. */
function PinHint({
  lookup,
  pin,
}: {
  lookup: (PinLookup & { forPin: string }) | null;
  pin: string | null;
}) {
  if (!lookup || !pin || lookup.forPin !== pin) {
    return <p id="postcode-hint" className="sr-only" aria-live="polite" />;
  }
  if (lookup.status === "found") {
    const { city, district, stateName } = lookup.info;
    const place = [city, district !== city ? district : "", stateName].filter(Boolean).join(", ");
    return (
      <p id="postcode-hint" aria-live="polite" className="flex items-center gap-1.5 text-xs text-emerald-700">
        <MapPinIcon className="size-3.5 shrink-0" />
        {place}
      </p>
    );
  }
  if (lookup.status === "unknown") {
    return (
      <p id="postcode-hint" aria-live="polite" className="text-xs text-destructive">
        We couldn&apos;t find this PIN code. Please check it.
      </p>
    );
  }
  return <p id="postcode-hint" className="sr-only" aria-live="polite" />;
}

export function CheckoutForm({
  defaults = {},
  isLoggedIn = false,
  buyNow = false,
}: {
  /** Saved details of a logged-in customer, pre-filled into the form. */
  defaults?: Partial<CheckoutCustomer>;
  isLoggedIn?: boolean;
  /** Checkout for the single product picked with "Buy Now", not the bag. */
  buyNow?: boolean;
}) {
  const router = useRouter();
  const bag = useBag();
  const buyNowItem = useBuyNowItem();
  // undefined while the Buy Now product is read from this tab's storage. If it
  // is gone (say, the link was opened in a new tab) the bag is used instead.
  const waitingForBuyNow = buyNow && buyNowItem === undefined;
  const isBuyNow = buyNow && Boolean(buyNowItem);
  const items = isBuyNow && buyNowItem ? [buyNowItem] : bag.items;
  const subtotal = isBuyNow ? getBagSubtotal(items) : bag.subtotal;
  const totalCount = isBuyNow ? getBagTotalCount(items) : bag.totalCount;
  // The bag keeps the price from when each product was added; make sure the
  // summary shows today's price before the customer pays. (A Buy Now product
  // was just taken from its page, so it is already current.)
  const priceChanges = useBagPriceCheck(!buyNow || buyNowItem === null);
  function clear() {
    if (isBuyNow && buyNowItem) {
      // The product is bought, so it no longer needs to wait in the bag.
      bag.removeItem(buyNowItem.productId, buyNowItem.variationId);
      clearBuyNow();
    } else {
      bag.clear();
    }
  }
  const [status, setStatus] = useState<Status>("idle");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("razorpay");
  const [errorMessage, setErrorMessage] = useState("");
  // Reuse the pending order if the customer closes the payment window and
  // retries without changing their bag or details.
  const [session, setSession] = useState<{
    fingerprint: string;
    value: CheckoutSession;
  } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const { coupon: activeCoupon, pendingCode } = useCoupon(items);
  // The delivery address picks the WooCommerce shipping zone.
  // postcode is null until the customer types one; until then the PIN entered
  // in the bag (remembered on this device) is used.
  const savedPin = useDeliveryPin();
  const [address, setAddress] = useState<{ state: string; postcode: string | null }>({
    state: defaults.state ?? "MH",
    postcode: defaults.postcode || null,
  });
  const shipping = useShippingRules({
    state: address.state,
    postcode: address.postcode ?? savedPin,
  });

  // City and state found for the PIN code, shown under the PIN field.
  const [pinLookup, setPinLookup] = useState<(PinLookup & { forPin: string }) | null>(null);
  const autoFilledCity = useRef("");

  /** Looks the PIN code up and fills in city and state, unless typed by hand. */
  function fillFromPin(pin: string) {
    void lookupPin(pin).then((lookup) => {
      const form = formRef.current;
      const current = form?.elements.namedItem("postcode");
      // Ignore answers for a PIN code the shopper has since changed.
      if (!(current instanceof HTMLInputElement) || current.value.trim() !== pin) return;
      setPinLookup({ ...lookup, forPin: pin });
      if (lookup.status !== "found") return;

      const { info } = lookup;
      const city = form?.elements.namedItem("city");
      if (
        city instanceof HTMLInputElement &&
        (!city.value.trim() || city.value === autoFilledCity.current)
      ) {
        city.value = info.city;
        autoFilledCity.current = info.city;
      }
      const state = form?.elements.namedItem("state");
      if (info.stateCode && state instanceof HTMLSelectElement && state.value !== info.stateCode) {
        state.value = info.stateCode;
        setAddress((previous) => ({ ...previous, state: info.stateCode! }));
      }
    });
  }

  // Pre-fill the PIN code field with the PIN entered in the bag, and look up
  // the city for whichever PIN code the form starts with.
  useEffect(() => {
    const input = formRef.current?.elements.namedItem("postcode");
    if (!(input instanceof HTMLInputElement)) return;
    if (address.postcode === null && savedPin && !input.value) {
      input.value = savedPin;
    }
    if (isValidPin(input.value.trim())) fillFromPin(input.value.trim());
    // Only when the saved PIN first becomes known, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedPin]);

  const orderItems = items.map((item) => ({
    productId: item.productId,
    variationId: item.variationId,
    quantity: item.quantity,
  }));

  const currencyCode = items[0]?.currencyCode ?? "INR";
  const regularTotal = getBagRegularTotal(items);
  const totals = getOrderTotals({
    subtotal,
    regularTotal,
    coupon: activeCoupon,
    shipping,
  });
  const { couponDiscount, itemsTotal, total } = totals;
  const deliveryPin = address.postcode ?? savedPin;
  const paymentOptions = getPaymentOptions(
    getPaymentMethodsForPin(deliveryPin, total),
    total,
    currencyCode,
  );
  // A choice that this PIN code doesn't offer falls back to paying online.
  const selectedMethod: PaymentMethod = paymentOptions.some(
    (option) => option.value === paymentMethod,
  )
    ? paymentMethod
    : "razorpay";
  // Wait for a coupon being (re)checked so the order uses its current price.
  const busy = status !== "idle" || pendingCode !== null;

  function getTypedEmail() {
    return formRef.current
      ? String(new FormData(formRef.current).get("email") ?? "").trim()
      : "";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    const data = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = checkoutCustomerSchema.safeParse(data);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    const customer = parsed.data;
    const couponCode = activeCoupon?.code;
    if (selectedMethod === "cod") {
      try {
        setStatus("starting");
        const { redirectUrl } = await postJson<CodOrderResult>("/api/checkout", {
          paymentMethod: "cod",
          customer,
          items: orderItems,
          couponCode,
        });
        setStatus("done");
        clear();
        router.replace(redirectUrl);
      } catch (error) {
        setStatus("idle");
        setErrorMessage(error instanceof Error ? error.message : "Order could not be placed.");
      }
      return;
    }

    const fingerprint = JSON.stringify({
      customer,
      orderItems,
      couponCode,
      paymentMethod: selectedMethod,
    });

    try {
      setStatus("starting");

      const [checkout] = await Promise.all([
        session?.fingerprint === fingerprint
          ? Promise.resolve(session.value)
          : postJson<CheckoutSession>("/api/checkout", {
              paymentMethod: selectedMethod,
              customer,
              items: orderItems,
              couponCode,
            }),
        loadRazorpay(),
      ]);
      setSession({ fingerprint, value: checkout });

      setStatus("paying");
      openPaymentWindow(checkout, customer);
    } catch (error) {
      setStatus("idle");
      setErrorMessage(error instanceof Error ? error.message : "Payment could not start.");
    }
  }

  function openPaymentWindow(checkout: CheckoutSession, customer: CheckoutCustomer) {
    openRazorpay(
      {
        key: checkout.keyId,
        order_id: checkout.razorpayOrderId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: SITE_NAME,
        description: checkout.isCodAdvance
          ? `COD advance for Order #${checkout.wcOrderId}`
          : `Order #${checkout.wcOrderId}`,
        image: absoluteUrl("/sharif-store-logo-transparent.png"),
        prefill: {
          name: `${customer.firstName} ${customer.lastName}`,
          email: customer.email,
          contact: `+91${customer.phone}`,
        },
        notes: { woocommerce_order_id: String(checkout.wcOrderId) },
        theme: { color: "#e80071" },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setStatus((current) => (current === "paying" ? "idle" : current));
            setErrorMessage("Payment was cancelled. You can try again.");
          },
        },
        handler: async (response) => {
          setStatus("verifying");
          setErrorMessage("");
          try {
            const { redirectUrl } = await postJson<{ redirectUrl: string }>(
              "/api/checkout/verify",
              {
                wcOrderId: checkout.wcOrderId,
                orderKey: checkout.orderKey,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              },
            );
            setStatus("done");
            clear();
            router.replace(redirectUrl);
          } catch (error) {
            setStatus("idle");
            setSession(null);
            setErrorMessage(
              error instanceof Error ? error.message : "Payment could not be verified.",
            );
          }
        },
      },
      (message) => setErrorMessage(message),
    );
  }

  if (status === "done" || status === "verifying") {
    return (
      <div className="mt-10 flex items-center gap-3 rounded-2xl border border-border bg-muted/20 p-6 text-sm">
        <LoaderCircleIcon className="size-5 animate-spin" />
        {status === "verifying"
          ? "Confirming your payment — please don't close this page."
          : "Taking you to your order…"}
      </div>
    );
  }

  if (waitingForBuyNow) {
    return (
      <div className="mt-10 flex items-center gap-3 rounded-2xl border border-border bg-muted/20 p-6 text-sm">
        <LoaderCircleIcon className="size-5 animate-spin" />
        Loading your order…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl border border-border bg-muted/20 px-6 py-14 text-center">
        <ShoppingBagIcon className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Your bag is empty.</p>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14"
    >
      {isBuyNow ? (
        <p className="-mb-4 flex items-start gap-2 rounded-xl bg-primary/5 px-4 py-3 text-sm text-foreground/80 lg:col-span-2">
          <ZapIcon className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            You are buying only this product. Anything in your bag stays there for later.
          </span>
        </p>
      ) : null}
      <BagChangeNotice
        changes={priceChanges}
        currencyCode={currencyCode}
        className="-mb-4 lg:col-span-2"
      />
      {/* On phones the full summary sits below the form; this keeps the total in view up top. */}
      <details className="group -mb-4 rounded-2xl border border-border bg-muted/20 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3.5 text-sm [&::-webkit-details-marker]:hidden">
          <ShoppingBagIcon className="size-4 text-primary" />
          <span className="font-semibold">Order summary</span>
          <span className="text-muted-foreground">
            ({totalCount} item{totalCount === 1 ? "" : "s"})
          </span>
          <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
          <span className="ml-auto font-heading text-base font-bold">
            {formatMoneyAmount(total, currencyCode)}
          </span>
        </summary>
        <div className="border-t border-border/70 px-4 pb-4 pt-3">
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={`${item.productId}-${item.variationId ?? "base"}`} className="flex gap-3">
                <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {item.image ? (
                    <Image src={item.image.src} alt={item.image.alt} fill sizes="48px" className="object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-semibold capitalize">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.variationLabel ? `${item.variationLabel} · ` : ""}Qty {item.quantity}
                  </p>
                </div>
                <LinePrice item={item} className="shrink-0" />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-col gap-1.5 border-t border-border/70 pt-3 text-sm">
            <div className="flex items-center justify-between">
              <span>Subtotal</span>
              <span>{formatMoneyAmount(subtotal, currencyCode)}</span>
            </div>
            {couponDiscount ? (
              <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                <span>Coupon ({activeCoupon?.code.toUpperCase()})</span>
                <span>−{formatMoneyAmount(couponDiscount, currencyCode)}</span>
              </div>
            ) : null}
            <ShippingSummary fee={totals.shippingFee} currencyCode={currencyCode} />
            <div className="flex items-center justify-between font-semibold">
              <span>Total</span>
              <span>{formatMoneyAmount(total, currencyCode)}</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Coupons and payment are below the delivery details.
          </p>
        </div>
      </details>

      <FieldSet disabled={busy}>
        <FieldLegend className="font-heading text-xl font-semibold">
          Delivery details
        </FieldLegend>
        {isLoggedIn ? null : (
          <p className="-mt-1 text-sm text-muted-foreground">
            Ordered before?{" "}
            <Link
              href="/login?next=/checkout"
              className="font-semibold text-foreground underline underline-offset-4"
            >
              Log in
            </Link>{" "}
            to fill your saved address and track orders. Or continue as a guest.
          </p>
        )}
        <FieldGroup className="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="firstName">First name</FieldLabel>
            <Input id="firstName" name="firstName" defaultValue={defaults.firstName} autoComplete="given-name" maxLength={60} required className={inputClassName} />
          </Field>
          <Field>
            <FieldLabel htmlFor="lastName">Last name</FieldLabel>
            <Input id="lastName" name="lastName" defaultValue={defaults.lastName} autoComplete="family-name" maxLength={60} required className={inputClassName} />
          </Field>
          <Field>
            <FieldLabel htmlFor="phone">Mobile number</FieldLabel>
            <Input id="phone" name="phone" defaultValue={defaults.phone} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile" maxLength={14} required className={inputClassName} />
          </Field>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" name="email" defaultValue={defaults.email} type="email" autoComplete="email" maxLength={254} required className={inputClassName} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="address1">Address</FieldLabel>
            <Input id="address1" name="address1" defaultValue={defaults.address1} autoComplete="address-line1" placeholder="House no., building, street" maxLength={200} required className={inputClassName} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="address2">Landmark / area (optional)</FieldLabel>
            <Input id="address2" name="address2" defaultValue={defaults.address2} autoComplete="address-line2" maxLength={200} className={inputClassName} />
          </Field>
          <Field>
            <FieldLabel htmlFor="postcode">PIN code</FieldLabel>
            <Input id="postcode" name="postcode" defaultValue={defaults.postcode} onChange={(event) => { const postcode = event.target.value.trim(); setAddress((current) => ({ ...current, postcode })); if (isValidPin(postcode)) { setDeliveryPin(postcode); fillFromPin(postcode); } }} inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}" maxLength={6} required aria-describedby="postcode-hint" className={inputClassName} />
            <PinHint lookup={pinLookup} pin={address.postcode ?? savedPin} />
          </Field>
          <Field>
            <FieldLabel htmlFor="city">City</FieldLabel>
            <Input id="city" name="city" defaultValue={defaults.city} autoComplete="address-level2" maxLength={80} required className={inputClassName} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="state">State</FieldLabel>
            <select
              id="state"
              name="state"
              autoComplete="address-level1"
              required
              defaultValue={defaults.state ?? "MH"}
              onChange={(event) =>
                setAddress((current) => ({ ...current, state: event.target.value }))
              }
              className={cn(
                inputClassName,
                "w-full border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-ring/50 md:text-sm",
              )}
            >
              {INDIAN_STATES.map((state) => (
                <option key={state.code} value={state.code}>
                  {state.name}
                </option>
              ))}
            </select>
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="note">Order note (optional)</FieldLabel>
            <Textarea id="note" name="note" rows={3} maxLength={500} placeholder="Gift message, delivery instructions…" className="rounded-sm focus-visible:ring-1!" />
          </Field>
        </FieldGroup>
      </FieldSet>

      <aside className="h-fit rounded-2xl border border-border bg-muted/20 p-5 sm:p-6 lg:sticky lg:top-28">
        <h2 className="font-heading text-xl font-semibold">
          Order summary
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            ({totalCount} item{totalCount === 1 ? "" : "s"})
          </span>
        </h2>

        <ul className="mt-5 flex flex-col gap-4">
          {items.map((item) => (
            <li key={`${item.productId}-${item.variationId ?? "base"}`} className="flex gap-3">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                {item.image ? (
                  <Image src={item.image.src} alt={item.image.alt} fill sizes="56px" className="object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold capitalize">{item.name}</p>
                {item.variationLabel ? (
                  <p className="truncate text-xs text-muted-foreground">{item.variationLabel}</p>
                ) : null}
                <p className="text-xs text-muted-foreground">Qty {item.quantity}</p>
              </div>
              <LinePrice item={item} className="shrink-0" />
            </li>
          ))}
        </ul>

        {getFreeShippingThreshold(shipping) !== null ? (
          <div className="mt-5 border-t border-border/70 pt-4">
            <FreeShippingProgress
              shipping={shipping}
              subtotal={subtotal}
              itemsTotal={itemsTotal}
              shippingFee={totals.shippingFee}
              currencyCode={currencyCode}
            />
          </div>
        ) : null}

        <CouponPanel
          items={items}
          subtotal={subtotal}
          currencyCode={currencyCode}
          getEmail={getTypedEmail}
          disabled={status !== "idle"}
          className="mt-4"
        />

        <div className="mt-5 flex flex-col gap-2 border-t border-border/70 pt-4 text-sm">
          <div className="flex items-center justify-between">
            <span>Subtotal</span>
            <span>{formatMoneyAmount(subtotal, currencyCode)}</span>
          </div>
          {couponDiscount ? (
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
              <span>Coupon ({activeCoupon?.code.toUpperCase()})</span>
              <span>−{formatMoneyAmount(couponDiscount, currencyCode)}</span>
            </div>
          ) : null}
          <ShippingSummary fee={totals.shippingFee} currencyCode={currencyCode} />
          <OrderTotalRow
            label="Total"
            total={total}
            regularTotal={regularTotal + totals.shippingFee}
            currencyCode={currencyCode}
          />
          <SavingsBanner
            amount={totals.totalSavings}
            currencyCode={currencyCode}
            className="mt-2"
          />
        </div>
        {selectedMethod === "razorpay" ? (
          <p className="mt-1 text-xs text-muted-foreground">
            The final amount is confirmed in the payment window.
          </p>
        ) : null}

        <fieldset className="mt-6" disabled={busy}>
          <legend className="text-sm font-semibold">Payment method</legend>
          <div className="mt-3 flex flex-col gap-2">
            {paymentOptions.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 text-sm transition-colors",
                  selectedMethod === option.value
                    ? "border-[#e80071] ring-1 ring-[#e80071]"
                    : "border-border hover:border-foreground/30",
                )}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={option.value}
                  checked={selectedMethod === option.value}
                  onChange={() => {
                    setPaymentMethod(option.value);
                    setErrorMessage("");
                  }}
                  className="mt-0.5 accent-[#e80071]"
                />
                <span>
                  <span className="block font-semibold">{option.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {paymentOptions.some((option) => option.value === "cod_advance") ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Full Cash on Delivery is available only for PIN code{" "}
              {LOCAL_COD_PINCODES.join(", ")} (Deglur). Elsewhere a{" "}
              {formatMoneyAmount(COD_ADVANCE_AMOUNT, currencyCode)} advance confirms your COD order.
            </p>
          ) : null}
        </fieldset>

        <Button type="submit" size="lg" className="mt-5 w-full" disabled={busy}>
          {busy ? (
            <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
          ) : selectedMethod === "cod" ? (
            <PackageCheckIcon data-icon="inline-start" />
          ) : (
            <LockIcon data-icon="inline-start" />
          )}
          {selectedMethod === "cod"
            ? busy
              ? "Placing order…"
              : "Place order"
            : busy
              ? "Opening payment…"
              : selectedMethod === "cod_advance"
                ? `Pay ${formatMoneyAmount(getCodAdvance(total), currencyCode)} advance`
                : "Pay securely"}
        </Button>

        <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
          By placing this order you agree to our{" "}
          <Link
            href="/terms-conditions"
            target="_blank"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Terms &amp; Conditions
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy-policy"
            target="_blank"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Privacy Policy
          </Link>
          .
        </p>

        <p
          role="alert"
          aria-live="assertive"
          className="mt-3 text-sm font-medium text-destructive empty:hidden"
        >
          {errorMessage}
        </p>
      </aside>
    </form>
  );
}
