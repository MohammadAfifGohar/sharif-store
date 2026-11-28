/**
 * Return policy shown on the product page. The store owner picks it per
 * product in WooCommerce: Product data → Attributes → "Return Policy".
 * Products without it follow the Terms & Conditions (damaged, defective,
 * wrong or expired items only). Keep these texts in line with the Returns
 * section of the Terms page.
 */

export const RETURN_POLICY_ATTRIBUTE = "Return Policy";

export type ReturnPolicy = { title: string; detail: string };

const DEFAULT_POLICY: ReturnPolicy = {
  title: "Replacement or refund if damaged or wrong",
  detail:
    "Report a damaged, defective, wrong or expired item on WhatsApp within 48 hours of delivery, with photos or an unboxing video.",
};

/** Keyed by the attribute's term name in WooCommerce, in lower case. */
const POLICIES: Record<string, ReturnPolicy> = {
  "damaged or wrong item only": DEFAULT_POLICY,
  "replacement only": {
    title: "Replacement only, no refund",
    detail:
      "If it arrives damaged, defective or wrong, report it on WhatsApp within 48 hours with an unboxing video and we will replace it.",
  },
  "7-day return": {
    title: "7-day return",
    detail:
      "Return within 7 days of delivery if unused, with tags and in its original packaging. Damaged or wrong items are replaced or refunded.",
  },
};

type WithAttributes = {
  attributes: Array<{ name: string; terms: Array<{ name: string }> }>;
};

export const isReturnPolicyAttribute = (name: string) =>
  name.trim().toLowerCase() === RETURN_POLICY_ATTRIBUTE.toLowerCase();

export function getReturnPolicy(product: WithAttributes): ReturnPolicy {
  const term = product.attributes
    .find((attribute) => isReturnPolicyAttribute(attribute.name))
    ?.terms[0]?.name.trim()
    .toLowerCase();
  return (term && POLICIES[term]) || DEFAULT_POLICY;
}
