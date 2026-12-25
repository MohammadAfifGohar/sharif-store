import { after, NextResponse } from "next/server";

import {
  checkoutRequestSchema,
  COD_ADVANCE_AMOUNT,
  getCodAdvance,
  getOrderConfirmationPath,
  isLocalCodPin,
  LOCAL_COD_PINCODES,
  toMinorUnits,
  type CheckoutRequest,
  type CheckoutSession,
  type CodOrderResult,
} from "@/lib/checkout";
import { getSessionUser } from "@/lib/auth-session";
import { checkCoupon } from "@/lib/coupon-check";
import { getShippingRules } from "@/lib/shipping-settings";
import { createRazorpayOrder, getRazorpayConfig } from "@/lib/razorpay";
import { saveCheckoutDetailsToCustomer } from "@/lib/woocommerce-customers";
import {
  createRateLimiter,
  getClientIp,
  isAllowedOrigin,
  readJsonBody,
} from "@/lib/request-guards";
import {
  attachRazorpayOrder,
  cancelOrder,
  createOrder,
  isWooOrdersConfigured,
  WooOrderError,
} from "@/lib/woocommerce-orders";

const MAX_BODY_SIZE = 20_000;
const isRateLimited = createRateLimiter(10, 60_000);

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

function orderFailure(cause: unknown) {
  if (cause instanceof WooOrderError && cause.code?.includes("coupon")) {
    return error("This coupon can't be used on this order. Remove it and try again.", 409);
  }
  // WooCommerce rejects unknown/unpurchasable products with a 400.
  if (cause instanceof WooOrderError && cause.status === 400) {
    return error(
      "Some items in your bag are no longer available. Please review your bag.",
      409,
    );
  }

  return error("We couldn't place your order. Please try again.", 502);
}

/**
 * Remembers the checkout details on the logged-in customer's WooCommerce
 * profile for next time. Never blocks or fails the order.
 */
function rememberCustomerDetails(
  customerId: number | null,
  request: CheckoutRequest,
) {
  if (!customerId) return;
  // after(): runs once the response is sent, so it doesn't slow down checkout.
  after(() =>
    saveCheckoutDetailsToCustomer(customerId, request.customer).catch((cause) => {
      console.error("[checkout] could not save customer details", cause);
    }),
  );
}

/** Cash on Delivery: no payment step, the order is placed straight away. */
async function placeCodOrder(
  request: CheckoutRequest,
  customerId: number | null,
  orderOptions: Parameters<typeof createOrder>[2],
) {
  try {
    const order = await createOrder(request, customerId, orderOptions);
    rememberCustomerDetails(customerId, request);
    const body: CodOrderResult = {
      kind: "cod",
      redirectUrl: getOrderConfirmationPath(order.id, order.order_key),
    };
    return NextResponse.json(body, { status: 201 });
  } catch (cause) {
    console.error("[checkout] could not place COD order", cause);
    return orderFailure(cause);
  }
}

/**
 * Starts a payment: creates a pending WooCommerce order (WooCommerce prices
 * it), then a Razorpay order for exactly that total, and returns what the
 * browser needs to open Razorpay Checkout.
 */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return error("Checkout was not allowed.", 403);
  if (isRateLimited(getClientIp(request))) {
    return error("Too many attempts. Please wait a minute and try again.", 429);
  }

  if (!isWooOrdersConfigured()) {
    return error("Checkout is not available right now.", 503);
  }

  const parsedBody = await readJsonBody(request, MAX_BODY_SIZE);
  if (!parsedBody.ok) return error("The order could not be read.", parsedBody.status);

  const result = checkoutRequestSchema.safeParse(parsedBody.body);
  if (!result.success) {
    return error(result.error.issues[0]?.message ?? "Invalid order details.", 400);
  }

  const customerId = (await getSessionUser())?.customerId ?? null;

  const shipping = await getShippingRules({
    state: result.data.customer.state,
    postcode: result.data.customer.postcode,
  });

  // Re-check the coupon here: the browser's preview is only a preview.
  let freeShippingCoupon = false;
  if (result.data.couponCode) {
    try {
      const coupon = await checkCoupon(
        result.data.couponCode,
        result.data.items,
        result.data.customer.email,
      );
      if (!coupon.ok) return error(coupon.message, 409);
      freeShippingCoupon = coupon.freeShipping;
    } catch (cause) {
      console.error("[checkout] could not check coupon", cause);
      return error("We couldn't check your coupon. Please try again.", 502);
    }
  }

  if (result.data.paymentMethod === "cod") {
    // Cash on Delivery without an advance is only for our local delivery area.
    if (!isLocalCodPin(result.data.customer.postcode)) {
      return error(
        `Cash on Delivery without advance is only for PIN code ${LOCAL_COD_PINCODES.join(", ")}. Choose Cash on Delivery with ₹${COD_ADVANCE_AMOUNT} advance, or pay online.`,
        400,
      );
    }
    return placeCodOrder(result.data, customerId, { shipping, freeShippingCoupon });
  }

  const razorpay = getRazorpayConfig();
  if (!razorpay) {
    return error("Online payment is not available right now. Please try again later.", 503);
  }

  const isCodAdvance = result.data.paymentMethod === "cod_advance";

  let wcOrderId: number | null = null;
  try {
    const order = await createOrder(result.data, customerId, { shipping, freeShippingCoupon });
    wcOrderId = order.id;
    rememberCustomerDetails(customerId, result.data);

    const orderTotal = Number(order.total);
    if (!Number.isFinite(orderTotal) || toMinorUnits(order.total) < 100) {
      // Razorpay's minimum is ₹1; a zero/NaN total means a product didn't price.
      throw new Error(`Unexpected order total "${order.total}"`);
    }
    // COD with advance: Razorpay collects only the advance, the rest is cash.
    const codAdvance = isCodAdvance ? getCodAdvance(orderTotal) : null;
    const amount = toMinorUnits(codAdvance !== null ? codAdvance.toFixed(2) : order.total);

    const razorpayOrder = await createRazorpayOrder(razorpay, {
      amount,
      currency: order.currency,
      wcOrderId: order.id,
      wcOrderNumber: order.number,
    });
    await attachRazorpayOrder(order.id, razorpayOrder.id, codAdvance);

    const session: CheckoutSession = {
      kind: "razorpay",
      keyId: razorpay.keyId,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      wcOrderId: order.id,
      orderKey: order.order_key,
      isCodAdvance: codAdvance !== null,
    };

    return NextResponse.json(session, { status: 201 });
  } catch (cause) {
    console.error("[checkout] could not start payment", cause);

    if (wcOrderId !== null) {
      await cancelOrder(wcOrderId).catch(() => undefined);
    }

    return orderFailure(cause);
  }
}
