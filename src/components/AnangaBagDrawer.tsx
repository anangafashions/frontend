"use client";

/* Product thumbnails are S3 presigned URLs, so next/image optimisation does not apply. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { ShoppingBag, Trash2, X } from "lucide-react";
import {
  BAG_OPEN_EVENT_NAME,
  CART_CHANGED_EVENT_NAME,
  clearAppliedCoupon,
  getAppliedCoupon,
  getCartItems,
  removeCartItem,
  resolveItemUnitPrice,
  saveAppliedCoupon,
  updateCartItemQuantity,
  type AppliedCoupon,
  type CartItem,
} from "@/lib/cart";
import "./AnangaBagDrawer.css";

const PRODUCT_API_BASE_URL =
  process.env.NEXT_PUBLIC_PRODUCT_API_URL || "http://localhost:8082";
const FREE_SHIPPING_THRESHOLD = 2999;
const STANDARD_SHIPPING_FEE = 149;

type AppliedCouponState = {
  couponCode: string;
  promotionName: string;
  discountAmount: number;
};

function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

type AnangaBagDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function AnangaBagDrawer({
  isOpen,
  onClose,
}: AnangaBagDrawerProps) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [couponInput, setCouponInput] = useState("");
  const [couponNotice, setCouponNotice] = useState("");
  const [couponIsError, setCouponIsError] = useState(false);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState("");

  useEffect(() => {
    const sync = () => {
      setItems(getCartItems());
      const storedCoupon = getAppliedCoupon();
      setAppliedCoupon(storedCoupon);
      if (storedCoupon) {
        setCouponInput(storedCoupon.couponCode);
      }
    };
    sync();
    window.addEventListener(CART_CHANGED_EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_CHANGED_EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setCheckoutNotice("");
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalCount = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
    0
  );
  const subtotal = items.reduce(
    (sum, item) => sum + resolveItemUnitPrice(item) * item.quantity,
    0
  );
  const discountAmount = appliedCoupon
    ? Math.min(subtotal, appliedCoupon.discountAmount)
    : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const remainingForFreeShipping = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD - discountedSubtotal
  );
  const shippingPct = Math.min(
    100,
    Math.round(
      ((FREE_SHIPPING_THRESHOLD - remainingForFreeShipping) /
        FREE_SHIPPING_THRESHOLD) *
        100
    )
  );
  const shippingFee =
    discountedSubtotal === 0 || discountedSubtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : STANDARD_SHIPPING_FEE;
  const estimatedTotal = discountedSubtotal + shippingFee;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      clearAppliedCoupon();
      setCouponIsError(true);
      setCouponNotice("Enter a coupon code (e.g. ANANGA10 or FLAT250).");
      return;
    }

    try {
      setApplyingCoupon(true);
      setCouponIsError(false);
      setCouponNotice("");

      const response = await fetch(
        `${PRODUCT_API_BASE_URL}/api/coupons/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            couponCode: code,
            items: items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              quantity: item.quantity,
              unitPrice: resolveItemUnitPrice(item),
            })),
          }),
        }
      );

      const data = await response.json();
      if (!response.ok || !data.valid) {
        setAppliedCoupon(null);
        clearAppliedCoupon();
        setCouponIsError(true);
        setCouponNotice(data.message || "Coupon could not be applied.");
        return;
      }

      const nextCoupon: AppliedCoupon = {
        couponCode: data.couponCode,
        promotionName: data.promotionName,
        discountAmount: Number(data.discountAmount) || 0,
      };
      setAppliedCoupon(nextCoupon);
      saveAppliedCoupon(nextCoupon);
      setCouponIsError(false);
      setCouponNotice(data.message || `${data.couponCode} applied.`);
    } catch (error) {
      console.error("Failed to validate ANANGA coupon:", error);
      setAppliedCoupon(null);
      clearAppliedCoupon();
      setCouponIsError(true);
      setCouponNotice("Unable to validate coupon right now. Please try again.");
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleProceedToCheckout = () => {
    onClose();
    window.location.assign("/checkout");
  };

  return (
    <div
      className="ab-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="ab-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Your ANANGA shopping bag"
      >
        <div className="ab-header">
          <div>
            <h2 className="ab-title">YOUR BAG ({totalCount})</h2>
            <p className="ab-subtitle">Live stock revalidated at checkout</p>
          </div>
          <button
            type="button"
            className="ab-close"
            onClick={onClose}
            aria-label="Close shopping bag"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="ab-shipping">
          <div className="ab-shipping-row">
            <span>
              {remainingForFreeShipping === 0 ? (
                <>
                  <strong>Unlocked!</strong> Free Express Shipping across India
                </>
              ) : (
                <>
                  Add <strong>{formatINR(remainingForFreeShipping)}</strong> more
                  for Free Express Shipping
                </>
              )}
            </span>
            <span className="ab-shipping-pct">{shippingPct}%</span>
          </div>
          <div className="ab-shipping-track" aria-hidden="true">
            <div
              className="ab-shipping-fill"
              style={{ width: `${shippingPct}%` }}
            />
          </div>
        </div>

        <div className="ab-body">
          {items.length === 0 ? (
            <div className="ab-empty">
              <div className="ab-empty-icon">
                <ShoppingBag size={22} strokeWidth={1.8} />
              </div>
              <h3>Your ANANGA bag is empty</h3>
              <p>
                Explore our 360° showrooms to pick your fit, colour, and size.
              </p>
              <div className="ab-empty-links">
                <a href="/t-shirts" onClick={onClose}>
                  T-Shirts
                </a>
                <a href="/hoodies" onClick={onClose}>
                  Hoodies
                </a>
                <a href="/polos" onClick={onClose}>
                  Polos
                </a>
              </div>
            </div>
          ) : (
            items.map((item) => {
              const unitPrice = resolveItemUnitPrice(item);
              const lineTotal = unitPrice * item.quantity;
              const atMaxStock =
                typeof item.maxQuantity === "number" &&
                item.maxQuantity > 0 &&
                item.quantity >= item.maxQuantity;

              const metaParts = [
                item.colorName,
                item.fitLabel,
                `Size ${item.sizeCode}`,
              ].filter(Boolean);

              return (
                <article className="ab-item" key={item.variantId}>
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="ab-thumb"
                    />
                  ) : (
                    <div className="ab-thumb-fallback" aria-hidden="true">
                      ANANGA
                    </div>
                  )}

                  <div className="ab-item-info">
                    <div className="ab-item-top">
                      <div>
                        {item.categoryCode && (
                          <div className="ab-item-category">
                            {item.categoryCode}
                          </div>
                        )}
                        <h3 className="ab-item-name">{item.productName}</h3>
                      </div>
                      <button
                        type="button"
                        className="ab-remove"
                        onClick={() => removeCartItem(item.variantId)}
                        aria-label={`Remove ${item.productName} from bag`}
                        title="Remove"
                      >
                        <Trash2 size={15} strokeWidth={1.9} />
                      </button>
                    </div>

                    <div className="ab-item-meta">{metaParts.join(" · ")}</div>

                    <div className="ab-item-bottom">
                      <div
                        className="ab-stepper"
                        aria-label={`Quantity for ${item.productName}`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItemQuantity(item.variantId, -1)
                          }
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          disabled={atMaxStock}
                          onClick={() =>
                            updateCartItemQuantity(item.variantId, 1)
                          }
                          aria-label="Increase quantity"
                          title={
                            atMaxStock
                              ? "Maximum available stock reached"
                              : "Increase quantity"
                          }
                        >
                          +
                        </button>
                      </div>

                      <span className="ab-line-total">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="ab-footer">
            <div className="ab-coupon-row">
              <input
                type="text"
                className="ab-coupon-input"
                value={couponInput}
                onChange={(event) => setCouponInput(event.target.value)}
                placeholder="Promo / coupon code"
                aria-label="Promo or coupon code"
              />
              <button
                type="button"
                className="ab-coupon-btn"
                disabled={applyingCoupon}
                onClick={handleApplyCoupon}
              >
                {applyingCoupon ? "..." : "APPLY"}
              </button>
            </div>
            {couponNotice && (
              <div
                className="ab-coupon-msg"
                style={{ color: couponIsError ? "#9b3b2f" : "#2c5a37" }}
              >
                {couponNotice}
              </div>
            )}

            <div className="ab-summary">
              <div className="ab-summary-row">
                <span>Subtotal ({totalCount} items)</span>
                <strong>{formatINR(subtotal)}</strong>
              </div>
              {discountAmount > 0 && appliedCoupon && (
                <div className="ab-summary-row" style={{ color: "#2c5a37" }}>
                  <span>Coupon ({appliedCoupon.couponCode})</span>
                  <strong>−{formatINR(discountAmount)}</strong>
                </div>
              )}
              <div className="ab-summary-row">
                <span>Shipping</span>
                <strong>
                  {shippingFee === 0 ? "FREE" : formatINR(shippingFee)}
                </strong>
              </div>
              <div className="ab-summary-row ab-summary-total">
                <span>Estimated Total</span>
                <span>{formatINR(estimatedTotal)}</span>
              </div>
            </div>

            {checkoutNotice && (
              <div className="ab-checkout-note" role="status">
                {checkoutNotice}
              </div>
            )}

            <button
              type="button"
              className="ab-checkout-btn"
              onClick={handleProceedToCheckout}
            >
              PROCEED TO CHECKOUT · {formatINR(estimatedTotal)}
            </button>
            <button
              type="button"
              className="ab-continue-btn"
              onClick={onClose}
            >
              Continue Exploring Showroom
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

export { BAG_OPEN_EVENT_NAME };
