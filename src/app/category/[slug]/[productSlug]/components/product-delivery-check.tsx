"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MapPinIcon, TruckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lookupPin } from "@/hooks/use-pin-lookup";
import { formatDeliveryDate, getDeliveryEstimate } from "@/lib/delivery-estimate";
import { isValidPin, setDeliveryPin, useDeliveryPin } from "@/lib/delivery-pin";

/**
 * "Delivery by …" for the shopper's PIN code. The PIN is shared with the bag
 * and checkout, so it is asked only once.
 */
export function ProductDeliveryCheck() {
  const pin = useDeliveryPin();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [place, setPlace] = useState<{ pin: string; name: string } | null>(null);

  useEffect(() => {
    if (!pin) return;
    let active = true;
    void lookupPin(pin).then((lookup) => {
      if (active && lookup.status === "found") {
        setPlace({ pin, name: lookup.info.city || lookup.info.district || "" });
      }
    });
    return () => {
      active = false;
    };
  }, [pin]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!isValidPin(trimmed)) {
      setError("Enter a valid 6-digit PIN code.");
      return;
    }
    setDeliveryPin(trimmed);
    setEditing(false);
    setError("");
  }

  if (pin && !editing) {
    const estimate = getDeliveryEstimate(pin);
    const placeName = place?.pin === pin ? place.name : "";
    return (
      <div className="mt-6 flex items-start justify-between gap-3 rounded-2xl border border-border p-4">
        <span className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <TruckIcon aria-hidden="true" className="size-4" />
          </span>
          <span className="text-sm">
            <span className="block font-semibold leading-5">
              Delivery by {formatDeliveryDate(estimate.from)} – {formatDeliveryDate(estimate.to)}
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              To {placeName ? `${placeName} ` : ""}
              {pin}
              {estimate.zone === "local" ? " · our own local delivery" : " · by courier"}
            </span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            setValue(pin);
            setEditing(true);
          }}
          className="shrink-0 text-xs font-semibold underline underline-offset-4"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-border p-4" noValidate>
      <label htmlFor="product-delivery-pin" className="flex items-center gap-2 text-sm font-semibold">
        <MapPinIcon aria-hidden="true" className="size-4 text-primary" />
        Check delivery date
      </label>
      <div className="mt-3 flex gap-2">
        <Input
          id="product-delivery-pin"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="Enter PIN code"
          value={value}
          onChange={(event) => {
            setValue(event.target.value.replace(/\D/g, ""));
            setError("");
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "product-delivery-pin-error" : undefined}
          className="h-10"
        />
        <Button type="submit" variant="outline" className="h-10 px-5">
          Check
        </Button>
      </div>
      {error ? (
        <p id="product-delivery-pin-error" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
