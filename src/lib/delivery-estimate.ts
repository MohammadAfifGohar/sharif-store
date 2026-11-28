/**
 * Rough delivery dates shown on the product page once a shopper enters their
 * PIN code. The ranges follow the Delivery section of the Terms & Conditions
 * (local 1–2 days, courier 3–8 working days) — change both together.
 */
export const LOCAL_DELIVERY_PINS = new Set(["431717"]); // Deglur

export const DELIVERY_RANGES = {
  /** Our own delivery in and around Deglur, any day. */
  local: { min: 1, max: 2, workingDays: false },
  /** Courier within Maharashtra (PIN codes 40xxxx–44xxxx). */
  state: { min: 3, max: 5, workingDays: true },
  /** Courier to the rest of India. */
  india: { min: 5, max: 8, workingDays: true },
} as const;

export type DeliveryZone = keyof typeof DELIVERY_RANGES;

export function getDeliveryZone(pin: string): DeliveryZone {
  if (LOCAL_DELIVERY_PINS.has(pin)) return "local";
  const prefix = Number(pin.slice(0, 2));
  return prefix >= 40 && prefix <= 44 ? "state" : "india";
}

/** `days` after `from`, skipping Sundays when counting working days. */
function addDays(from: Date, days: number, workingDays: boolean) {
  const date = new Date(from);
  let left = days;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    if (!workingDays || date.getDay() !== 0) left -= 1;
  }
  return date;
}

export function getDeliveryEstimate(pin: string, now = new Date()) {
  const zone = getDeliveryZone(pin);
  const range = DELIVERY_RANGES[zone];
  return {
    zone,
    from: addDays(now, range.min, range.workingDays),
    to: addDays(now, range.max, range.workingDays),
  };
}

/** "Wed, 3 Dec" */
export function formatDeliveryDate(date: Date) {
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
