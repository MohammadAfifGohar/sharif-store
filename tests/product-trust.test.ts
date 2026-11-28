import assert from "node:assert/strict";
import test from "node:test";

import { getDeliveryEstimate, getDeliveryZone } from "../src/lib/delivery-estimate";
import { getReturnPolicy, isReturnPolicyAttribute } from "../src/lib/return-policy";

const withPolicy = (term?: string) => ({
  attributes: term ? [{ name: "Return Policy", terms: [{ name: term }] }] : [],
});

test("products without a Return Policy follow the Terms (damaged or wrong only)", () => {
  assert.equal(getReturnPolicy(withPolicy()).title, "Replacement or refund if damaged or wrong");
  assert.equal(
    getReturnPolicy(withPolicy("Damaged or wrong item only")).title,
    "Replacement or refund if damaged or wrong",
  );
});

test("the owner's choice in WooCommerce picks the policy", () => {
  assert.equal(getReturnPolicy(withPolicy("Replacement only")).title, "Replacement only, no refund");
  assert.equal(getReturnPolicy(withPolicy(" 7-Day Return ")).title, "7-day return");
});

test("an unknown term falls back to the default policy", () => {
  assert.equal(getReturnPolicy(withPolicy("Something else")).title, "Replacement or refund if damaged or wrong");
});

test("the Return Policy attribute is recognised in any case", () => {
  assert.equal(isReturnPolicyAttribute("return policy"), true);
  assert.equal(isReturnPolicyAttribute("Net Quantity"), false);
});

test("delivery zones: Deglur local, Maharashtra courier, rest of India", () => {
  assert.equal(getDeliveryZone("431717"), "local");
  assert.equal(getDeliveryZone("411001"), "state");
  assert.equal(getDeliveryZone("110001"), "india");
});

test("courier delivery skips Sundays; local delivery does not", () => {
  const saturday = new Date(2026, 10, 28); // Sat 28 Nov 2026
  const courier = getDeliveryEstimate("411001", saturday);
  assert.equal(courier.from.toDateString(), new Date(2026, 11, 2).toDateString()); // Wed 2 Dec
  const local = getDeliveryEstimate("431717", saturday);
  assert.equal(local.from.toDateString(), new Date(2026, 10, 29).toDateString()); // Sun 29 Nov
});
