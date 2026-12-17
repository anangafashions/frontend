import { trackEvent } from "./analytics";

export type CartItem = {
  variantId: number;
  productId: number;
  productName: string;
  colorId: number;
  colorName?: string;
  fitLabel?: string;
  categoryCode?: string;
  sizeId: number;
  sizeCode: string;
  imageId: number;
  imageUrl: string;
  unitPrice?: number;
  maxQuantity?: number;
  quantity: number;
};

export type AppliedCoupon = {
  couponCode: string;
  promotionName: string;
  discountAmount: number;
};

const CART_STORAGE_KEY = "ananga.cart";
const COUPON_STORAGE_KEY = "ananga.cart.coupon";
const CART_CHANGED_EVENT = "ananga-cart-changed";
const BAG_OPEN_EVENT = "ananga-bag-open";

const DEFAULT_FALLBACK_PRICE_BY_PRODUCT: Record<number, number> = {
  1: 1299,
  2: 1499,
  3: 2499,
};

export function resolveItemUnitPrice(item: CartItem): number {
  if (typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice) && item.unitPrice > 0) {
    return item.unitPrice;
  }
  return DEFAULT_FALLBACK_PRICE_BY_PRODUCT[item.productId] ?? 1299;
}

function saveCartItems(items: CartItem[]): CartItem[] {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CART_CHANGED_EVENT));
  } catch (error) {
    console.error("Unable to save ANANGA cart:", error);
    throw new Error("Your cart could not be updated. Please try again.");
  }
  return items;
}

export function getCartItems(): CartItem[] {
  if (typeof window === "undefined") return [];

  try {
    const storedValue = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!storedValue) return [];

    const parsed: unknown = JSON.parse(storedValue);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function getCartCount(): number {
  return getCartItems().reduce(
    (total, item) => total + Math.max(0, Number(item.quantity) || 0),
    0
  );
}

export function addToCart(
  item: Omit<CartItem, "quantity">
): CartItem[] {
  const items = getCartItems();
  const existingItem = items.find(
    (cartItem) => cartItem.variantId === item.variantId
  );

  let updatedItems: CartItem[];

  if (existingItem) {
    const nextQty = existingItem.quantity + 1;
    const clampedQty =
      typeof item.maxQuantity === "number" && item.maxQuantity > 0
        ? Math.min(item.maxQuantity, nextQty)
        : nextQty;

    updatedItems = items.map((cartItem) =>
      cartItem.variantId === item.variantId
        ? { ...cartItem, ...item, quantity: clampedQty }
        : cartItem
    );
  } else {
    updatedItems = [...items, { ...item, quantity: 1 }];
  }

  trackEvent({
    eventType: "ADD_TO_CART",
    productId: item.productId,
    categoryCode: item.categoryCode ?? null,
    quantity: 1,
    amount: resolveItemUnitPrice({ ...item, quantity: 1 }),
    placement: "storefront_bag",
  });

  return saveCartItems(updatedItems);
}

export function updateCartItemQuantity(
  variantId: number,
  delta: number
): CartItem[] {
  const items = getCartItems();
  const updatedItems: CartItem[] = [];

  for (const item of items) {
    if (item.variantId !== variantId) {
      updatedItems.push(item);
      continue;
    }

    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      continue;
    }

    const clampedQty =
      typeof item.maxQuantity === "number" && item.maxQuantity > 0
        ? Math.min(item.maxQuantity, nextQty)
        : nextQty;

    updatedItems.push({ ...item, quantity: clampedQty });
  }

  return saveCartItems(updatedItems);
}

export function removeCartItem(variantId: number): CartItem[] {
  const items = getCartItems().filter((item) => item.variantId !== variantId);
  return saveCartItems(items);
}

export function clearCart(): CartItem[] {
  clearAppliedCoupon();
  return saveCartItems([]);
}

export function getAppliedCoupon(): AppliedCoupon | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COUPON_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppliedCoupon;
    if (!parsed || typeof parsed.couponCode !== "string") return null;
    return {
      couponCode: parsed.couponCode,
      promotionName: parsed.promotionName || parsed.couponCode,
      discountAmount: Number(parsed.discountAmount) || 0,
    };
  } catch {
    return null;
  }
}

export function saveAppliedCoupon(coupon: AppliedCoupon): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(coupon));
    window.dispatchEvent(new Event(CART_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

export function clearAppliedCoupon(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(COUPON_STORAGE_KEY);
    window.dispatchEvent(new Event(CART_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

export function openBagDrawer(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(BAG_OPEN_EVENT));
}

export const CART_CHANGED_EVENT_NAME = CART_CHANGED_EVENT;
export const BAG_OPEN_EVENT_NAME = BAG_OPEN_EVENT;
