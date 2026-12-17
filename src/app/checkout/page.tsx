"use client";

import { useEffect, useState } from "react";
import AnangaHeader from "@/components/AnangaHeader";
import {
  getStoredAuth,
  refreshAuthSession,
  type StoredAuth,
} from "@/lib/auth";
import {
  clearAppliedCoupon,
  clearCart,
  getAppliedCoupon,
  getCartItems,
  resolveItemUnitPrice,
  saveAppliedCoupon,
  type AppliedCoupon,
  type CartItem,
} from "@/lib/cart";
import styles from "./page.module.css";
import { trackEvent } from "@/lib/analytics";

const ORDER_API_BASE_URL =
  process.env.NEXT_PUBLIC_ORDER_API_URL || "http://localhost:8083";
const PRODUCT_API_BASE_URL =
  process.env.NEXT_PUBLIC_PRODUCT_API_URL || "http://localhost:8082";

type DeliveryAddress = {
  addressId?: number | null;
  fullName: string;
  phone: string;
  buildingName: string;
  houseNo: string;
  area: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
};

type CheckoutOrderSession = {
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  gatewayProvider: string;
  gatewayKeyId: string;
  gatewayOrderId: string;
  amountInPaise: number;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  currencyCode: string;
  mockPaymentId: string | null;
  mockSignature: string | null;
};

type VerifiedPaymentResult = {
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  gatewayProvider: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  grandTotal: number;
  currencyCode: string;
  confirmationEmailTriggered: boolean;
  message: string;
};

type AddressFormMode = "none" | "add" | "edit";

const EMPTY_ADDRESS: DeliveryAddress = {
  addressId: null,
  fullName: "",
  phone: "",
  buildingName: "",
  houseNo: "",
  area: "",
  landmark: "",
  city: "",
  district: "",
  state: "",
  pincode: "",
};

function formatINR(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export default function CheckoutPage() {
  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);
  const [customerEmail, setCustomerEmail] = useState("");

  // Saved addresses (for registered / logged-in customers)
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<number | null>(null);
  const [addressFormMode, setAddressFormMode] = useState<AddressFormMode>("add");
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [saveNewAddress, setSaveNewAddress] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [formAddress, setFormAddress] = useState<DeliveryAddress>(EMPTY_ADDRESS);

  // Coupon state (carried over from Bag Drawer + editable on Checkout)
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponMsg, setCouponMsg] = useState("");
  const [couponIsError, setCouponIsError] = useState(false);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [session, setSession] = useState<CheckoutOrderSession | null>(null);
  const [result, setResult] = useState<VerifiedPaymentResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function fetchWithFreshAuth(
    url: string,
    init: RequestInit = {},
    currentAuth: StoredAuth | null = auth
  ): Promise<Response> {
    const buildHeaders = (token?: string): Record<string, string> => ({
      ...(init.headers as Record<string, string> | undefined),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });

    let res = await fetch(url, {
      ...init,
      headers: buildHeaders(currentAuth?.accessToken),
    });

    if (res.status === 401 && currentAuth?.refreshToken) {
      const refreshed = await refreshAuthSession();
      if (refreshed) {
        setAuth(refreshed);
        res = await fetch(url, {
          ...init,
          headers: buildHeaders(refreshed.accessToken),
        });
      }
    }

    return res;
  }

  useEffect(() => {
    const cartItems = getCartItems();
    setItems(cartItems);

    const storedCoupon = getAppliedCoupon();
    if (storedCoupon) {
      setAppliedCoupon(storedCoupon);
      setCouponInput(storedCoupon.couponCode);
      setCouponMsg(`${storedCoupon.promotionName} applied`);
    }

    const storedAuth = getStoredAuth();
    setAuth(storedAuth);
    if (storedAuth?.email) setCustomerEmail(storedAuth.email);
    if (storedAuth?.fullName) {
      setFormAddress((prev) => ({ ...prev, fullName: storedAuth.fullName }));
    }

    if (storedAuth?.accessToken) {
      setLoadingAddresses(true);
      fetchWithFreshAuth(
        `${ORDER_API_BASE_URL}/api/orders/addresses`,
        { cache: "no-store" },
        storedAuth
      )
        .then((res) => (res.ok ? res.json() : []))
        .then((data: DeliveryAddress[]) => {
          const list = Array.isArray(data) ? data : [];
          setSavedAddresses(list);
          if (list.length > 0 && list[0].addressId != null) {
            setSelectedSavedAddressId(list[0].addressId);
            setAddressFormMode("none");
          } else {
            setAddressFormMode("add");
          }
        })
        .catch(() => {
          setAddressFormMode("add");
        })
        .finally(() => setLoadingAddresses(false));
    } else {
      setAddressFormMode("add");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subtotal = items.reduce(
    (sum, item) => sum + resolveItemUnitPrice(item) * item.quantity,
    0
  );
  const discountAmount = appliedCoupon
    ? Math.min(subtotal, appliedCoupon.discountAmount)
    : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const shipping =
    discountedSubtotal === 0 || discountedSubtotal >= 2999 ? 0 : 149;
  const total = discountedSubtotal + shipping;

  async function handleApplyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      clearAppliedCoupon();
      setCouponIsError(true);
      setCouponMsg("Enter a coupon code (e.g. ANANGA10 or FLAT250).");
      return;
    }

    try {
      setApplyingCoupon(true);
      setCouponIsError(false);
      setCouponMsg("");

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
        setCouponMsg(data.message || "Coupon could not be applied.");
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
      setCouponMsg(data.message || `${data.couponCode} applied.`);
    } catch {
      setCouponIsError(true);
      setCouponMsg("Unable to validate coupon right now.");
    } finally {
      setApplyingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMsg("");
    setCouponIsError(false);
    clearAppliedCoupon();
  }

  function updateField(field: keyof DeliveryAddress, value: string) {
    setFormAddress((prev) => ({ ...prev, [field]: value }));
  }

  function openEditAddress(addr: DeliveryAddress) {
    setError("");
    setEditingAddressId(addr.addressId ?? null);
    setFormAddress({
      addressId: addr.addressId ?? null,
      fullName: addr.fullName || "",
      phone: addr.phone || "",
      buildingName: addr.buildingName || "",
      houseNo: addr.houseNo || "",
      area: addr.area || "",
      landmark: addr.landmark || "",
      city: addr.city || "",
      district: addr.district || "",
      state: addr.state || "",
      pincode: addr.pincode || "",
      isDefault: addr.isDefault,
    });
    setAddressFormMode("edit");
  }

  function openAddAddress() {
    setError("");
    setEditingAddressId(null);
    setFormAddress({
      ...EMPTY_ADDRESS,
      fullName: auth?.fullName || "",
    });
    setAddressFormMode("add");
  }

  function validateAddress(addr: DeliveryAddress | null): string | null {
    if (!addr) return "Please select or enter a delivery address.";
    if (!addr.fullName.trim()) return "Full Name is required.";
    if (!addr.buildingName.trim()) return "Building / House Name is required.";
    if (!addr.houseNo.trim()) return "House No. is required.";
    if (!addr.area.trim()) return "Area / Locality is required.";
    if (!addr.city.trim()) return "City is required.";
    if (!addr.district.trim()) return "District is required.";
    if (!addr.state.trim()) return "State is required.";
    if (!/^[1-9][0-9]{5}$/.test(addr.pincode.trim())) {
      return "Please enter a valid 6-digit Indian Pincode.";
    }
    return null;
  }

  async function handleSaveAddressForm() {
    if (!auth) return;
    const validationError = validateAddress(formAddress);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSavingAddress(true);
      setError("");

      const isEdit = addressFormMode === "edit" && editingAddressId != null;
      const url = isEdit
        ? `${ORDER_API_BASE_URL}/api/orders/addresses/${editingAddressId}`
        : `${ORDER_API_BASE_URL}/api/orders/addresses`;

      const response = await fetchWithFreshAuth(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: formAddress.fullName.trim(),
          phone: formAddress.phone?.trim() || "",
          buildingName: formAddress.buildingName.trim(),
          houseNo: formAddress.houseNo.trim(),
          area: formAddress.area.trim(),
          landmark: formAddress.landmark?.trim() || "",
          city: formAddress.city.trim(),
          district: formAddress.district.trim(),
          state: formAddress.state.trim(),
          pincode: formAddress.pincode.trim(),
          isDefault: formAddress.isDefault ?? false,
        }),
      });

      const saved: DeliveryAddress & { message?: string } = await response.json();
      if (!response.ok) {
        throw new Error(saved.message || "Unable to save address");
      }

      if (isEdit) {
        setSavedAddresses((prev) =>
          prev.map((a) => (a.addressId === saved.addressId ? saved : a))
        );
      } else {
        setSavedAddresses((prev) => [saved, ...prev]);
      }

      setSelectedSavedAddressId(saved.addressId ?? null);
      setEditingAddressId(null);
      setAddressFormMode("none");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save address");
    } finally {
      setSavingAddress(false);
    }
  }

  function resolveDeliveryAddress(): DeliveryAddress | null {
    if (auth && addressFormMode === "none" && selectedSavedAddressId !== null) {
      return (
        savedAddresses.find((a) => a.addressId === selectedSavedAddressId) ??
        null
      );
    }
    return formAddress;
  }

  async function handleStartCheckout() {
    if (!customerEmail.trim() || !customerEmail.includes("@")) {
      setError("Please enter a valid email address for order confirmation.");
      return;
    }
    if (items.length === 0) {
      setError("Your bag is empty.");
      return;
    }

    const deliveryAddress = resolveDeliveryAddress();
    const validationError = validateAddress(deliveryAddress);
    if (validationError || !deliveryAddress) {
      setError(
        validationError || "Please complete all required delivery details."
      );
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const idempotencyKey = `CHK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const response = await fetchWithFreshAuth(
        `${ORDER_API_BASE_URL}/api/orders/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerEmail: customerEmail.trim(),
            couponCode: appliedCoupon?.couponCode ?? null,
            discountAmount: discountAmount > 0 ? discountAmount : 0,
            idempotencyKey,
            saveAddress: Boolean(
              auth && addressFormMode === "add" && saveNewAddress
            ),
            deliveryAddress: {
              addressId:
                addressFormMode === "none"
                  ? (deliveryAddress.addressId ?? null)
                  : null,
              fullName: deliveryAddress.fullName.trim(),
              phone: deliveryAddress.phone?.trim() || "",
              buildingName: deliveryAddress.buildingName.trim(),
              houseNo: deliveryAddress.houseNo.trim(),
              area: deliveryAddress.area.trim(),
              landmark: deliveryAddress.landmark?.trim() || "",
              city: deliveryAddress.city.trim(),
              district: deliveryAddress.district.trim(),
              state: deliveryAddress.state.trim(),
              pincode: deliveryAddress.pincode.trim(),
            },
            items: items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            })),
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Unable to initiate checkout"
        );
      }

      setSession(data);
      trackEvent({
        eventType: "CHECKOUT_STARTED",
        orderId: data.orderId ?? null,
        amount: Number(data.grandTotal || 0),
        placement: "checkout",
        city: deliveryAddress.city?.trim() || null,
        state: deliveryAddress.state?.trim() || null,
        country: "India",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Checkout failed. Ensure order-service (8083) is running."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyPayment(
    outcome: "SUCCESS" | "FAILED" | "CANCELLED"
  ) {
    if (!session) return;

    try {
      setSubmitting(true);
      setError("");

      const response = await fetchWithFreshAuth(
        `${ORDER_API_BASE_URL}/api/payments/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gatewayOrderId: session.gatewayOrderId,
            gatewayPaymentId: session.mockPaymentId,
            gatewaySignature: session.mockSignature,
            outcome,
            failureReason:
              outcome === "SUCCESS"
                ? null
                : `Simulated ${outcome.toLowerCase()}`,
          }),
        }
      );

      const data: VerifiedPaymentResult & { message?: string } =
        await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Payment verification failed");
      }

      setResult(data);
      if (data.paymentStatus === "CAPTURED") {
        trackEvent({
          eventType: "PURCHASE_COMPLETED",
          orderId: session.orderId ?? null,
          amount: Number(session.grandTotal || 0),
          placement: "checkout_verified",
        });
        clearCart();
        setItems([]);
        setAppliedCoupon(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify payment");
    } finally {
      setSubmitting(false);
    }
  }

  const showAddressForm = !auth || addressFormMode !== "none";

  return (
    <>
      <AnangaHeader />
      <main className={styles.page}>
        <div className={styles.container}>
          {result && result.paymentStatus === "CAPTURED" ? (
            <section className={`${styles.card} ${styles.confirmedCard}`}>
              <span className={styles.badge}>✓ ORDER CONFIRMED</span>
              <h1>Thank you for shopping with ANANGA!</h1>
              <p>
                Order <strong>{result.orderNumber}</strong> is paid (
                {formatINR(result.grandTotal)}).
              </p>
              <p>
                {result.confirmationEmailTriggered
                  ? `Order confirmation email has been triggered to ${customerEmail}.`
                  : "Payment verified."}
              </p>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => window.location.assign("/")}
              >
                CONTINUE SHOPPING
              </button>
            </section>
          ) : (
            <>
              <header className={styles.heading}>
                <span className={styles.eyebrow}>ANANGA CHECKOUT</span>
                <h1>Complete Your Order</h1>
                <p>
                  Live stock reservation, verified coupon discount, HMAC-verified
                  payment, and automatic order confirmation email.
                </p>
              </header>

              <div className={styles.grid}>
                <section className={styles.card}>
                  <h2>1. Customer &amp; Delivery Details</h2>

                  <div className={styles.field}>
                    <label htmlFor="checkout-email">
                      Email (for Order Confirmation Mail){" "}
                      <span className={styles.req}>*</span>
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>

                  {/* Registered Customer Saved Addresses with Edit & Add Address links */}
                  {auth && (
                    <div>
                      <div className={styles.addressToolbar}>
                        <div className={styles.subSectionTitle} style={{ margin: 0 }}>
                          {loadingAddresses
                            ? "Loading your saved delivery addresses..."
                            : savedAddresses.length > 0
                              ? `Saved Delivery Addresses (${savedAddresses.length})`
                              : "No saved addresses yet — add your delivery address below"}
                        </div>
                        {savedAddresses.length > 0 && addressFormMode !== "add" && (
                          <button
                            type="button"
                            className={styles.actionLink}
                            onClick={openAddAddress}
                          >
                            + Add Address
                          </button>
                        )}
                      </div>

                      {savedAddresses.length > 0 && (
                        <div className={styles.addressList}>
                          {savedAddresses.map((addr) => {
                            const isSelected =
                              addressFormMode === "none" &&
                              selectedSavedAddressId === addr.addressId;
                            return (
                              <div
                                key={addr.addressId}
                                className={`${styles.addressCard} ${
                                  isSelected ? styles.addressCardSelected : ""
                                }`}
                                onClick={() => {
                                  setSelectedSavedAddressId(
                                    addr.addressId ?? null
                                  );
                                  setAddressFormMode("none");
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {
                                    setSelectedSavedAddressId(
                                      addr.addressId ?? null
                                    );
                                    setAddressFormMode("none");
                                  }}
                                  aria-label={`Select address for ${addr.fullName}`}
                                />
                                <div className={styles.addressBody}>
                                  <div className={styles.addressHeader}>
                                    <strong>{addr.fullName}</strong>
                                    {addr.phone && <span>· {addr.phone}</span>}
                                    {addr.isDefault && (
                                      <span className={styles.defaultPill}>
                                        Default
                                      </span>
                                    )}
                                  </div>
                                  <div>
                                    {addr.houseNo}, {addr.buildingName},{" "}
                                    {addr.area}
                                    {addr.landmark
                                      ? ` (Near ${addr.landmark})`
                                      : ""}
                                  </div>
                                  <div>
                                    {addr.city}, {addr.district}, {addr.state}{" "}
                                    — <strong>{addr.pincode}</strong>
                                  </div>
                                  <div className={styles.addressActions}>
                                    <button
                                      type="button"
                                      className={styles.actionLink}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditAddress(addr);
                                      }}
                                    >
                                      Edit Address
                                    </button>
                                    <button
                                      type="button"
                                      className={styles.actionLink}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openAddAddress();
                                      }}
                                    >
                                      Add Address
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Address Form (Guests always see it; Registered users see it when editing, adding, or when 0 saved) */}
                  {showAddressForm && (
                    <div>
                      <div className={styles.subSectionTitle}>
                        {!auth
                          ? "Delivery Address (Required for Guest Checkout)"
                          : addressFormMode === "edit"
                            ? "Edit Delivery Address"
                            : "Add New Delivery Address"}
                      </div>

                      <div className={styles.twoCol}>
                        <div className={styles.field}>
                          <label htmlFor="addr-name">
                            Full Name <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-name"
                            type="text"
                            value={formAddress.fullName}
                            onChange={(e) =>
                              updateField("fullName", e.target.value)
                            }
                            placeholder="Recipient full name"
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="addr-phone">Mobile Number</label>
                          <input
                            id="addr-phone"
                            type="tel"
                            value={formAddress.phone}
                            onChange={(e) =>
                              updateField("phone", e.target.value)
                            }
                            placeholder="10-digit mobile number"
                          />
                        </div>
                      </div>

                      <div className={styles.twoCol}>
                        <div className={styles.field}>
                          <label htmlFor="addr-house-no">
                            House / Flat No.{" "}
                            <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-house-no"
                            type="text"
                            value={formAddress.houseNo}
                            onChange={(e) =>
                              updateField("houseNo", e.target.value)
                            }
                            placeholder="e.g. Flat 402 / H.No 12-3-45"
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="addr-building">
                            Building / House Name{" "}
                            <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-building"
                            type="text"
                            value={formAddress.buildingName}
                            onChange={(e) =>
                              updateField("buildingName", e.target.value)
                            }
                            placeholder="e.g. Prestige Heights / Villa Name"
                          />
                        </div>
                      </div>

                      <div className={styles.twoCol}>
                        <div className={styles.field}>
                          <label htmlFor="addr-area">
                            Area / Locality{" "}
                            <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-area"
                            type="text"
                            value={formAddress.area}
                            onChange={(e) =>
                              updateField("area", e.target.value)
                            }
                            placeholder="e.g. Jubilee Hills / Madhapur"
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="addr-landmark">Landmark</label>
                          <input
                            id="addr-landmark"
                            type="text"
                            value={formAddress.landmark}
                            onChange={(e) =>
                              updateField("landmark", e.target.value)
                            }
                            placeholder="e.g. Near Metro Station"
                          />
                        </div>
                      </div>

                      <div className={styles.twoCol}>
                        <div className={styles.field}>
                          <label htmlFor="addr-city">
                            City <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-city"
                            type="text"
                            value={formAddress.city}
                            onChange={(e) =>
                              updateField("city", e.target.value)
                            }
                            placeholder="e.g. Hyderabad"
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="addr-district">
                            District <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-district"
                            type="text"
                            value={formAddress.district}
                            onChange={(e) =>
                              updateField("district", e.target.value)
                            }
                            placeholder="e.g. Rangareddy"
                          />
                        </div>
                      </div>

                      <div className={styles.twoCol}>
                        <div className={styles.field}>
                          <label htmlFor="addr-state">
                            State <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-state"
                            type="text"
                            value={formAddress.state}
                            onChange={(e) =>
                              updateField("state", e.target.value)
                            }
                            placeholder="e.g. Telangana"
                          />
                        </div>
                        <div className={styles.field}>
                          <label htmlFor="addr-pincode">
                            Pincode <span className={styles.req}>*</span>
                          </label>
                          <input
                            id="addr-pincode"
                            type="text"
                            maxLength={6}
                            value={formAddress.pincode}
                            onChange={(e) =>
                              updateField(
                                "pincode",
                                e.target.value.replace(/\D/g, "").slice(0, 6)
                              )
                            }
                            placeholder="e.g. 500081"
                          />
                        </div>
                      </div>

                      {auth && addressFormMode === "add" && (
                        <label className={styles.saveCheckbox}>
                          <input
                            type="checkbox"
                            checked={saveNewAddress}
                            onChange={(e) =>
                              setSaveNewAddress(e.target.checked)
                            }
                          />
                          <span>Save this address to my ANANGA account</span>
                        </label>
                      )}

                      {auth && (
                        <div className={styles.formActionRow}>
                          <button
                            type="button"
                            className={styles.saveAddrBtn}
                            disabled={savingAddress}
                            onClick={handleSaveAddressForm}
                          >
                            {savingAddress
                              ? "SAVING..."
                              : addressFormMode === "edit"
                                ? "Save Changes"
                                : "Save Address"}
                          </button>
                          {savedAddresses.length > 0 && (
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => {
                                setAddressFormMode("none");
                                setEditingAddressId(null);
                                setError("");
                              }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!session ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={submitting || items.length === 0}
                      onClick={handleStartCheckout}
                    >
                      {submitting
                        ? "PREPARING PAYMENT..."
                        : `PROCEED TO PAYMENT · ${formatINR(total)}`}
                    </button>
                  ) : (
                    <div className={styles.simBox}>
                      <h3>
                        2. Payment Gateway ({session.gatewayProvider}) —{" "}
                        {session.orderNumber}
                      </h3>
                      <p>
                        Gateway Order ID: <code>{session.gatewayOrderId}</code> ·
                        Amount: <strong>{formatINR(session.grandTotal)}</strong>.
                        Stock is reserved.
                      </p>
                      <div className={styles.simActions}>
                        <button
                          type="button"
                          className={styles.successBtn}
                          disabled={submitting}
                          onClick={() => handleVerifyPayment("SUCCESS")}
                        >
                          {submitting
                            ? "VERIFYING..."
                            : "✓ Pay Now (Simulate Success)"}
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={submitting}
                          onClick={() => handleVerifyPayment("FAILED")}
                        >
                          Simulate Failure
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={submitting}
                          onClick={() => handleVerifyPayment("CANCELLED")}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {result && result.paymentStatus !== "CAPTURED" && (
                    <div className={styles.errorBox}>{result.message}</div>
                  )}
                  {error && <div className={styles.errorBox}>{error}</div>}
                </section>

                <aside className={styles.card}>
                  <h2>Order Summary</h2>
                  {items.length === 0 ? (
                    <p>Your bag is empty.</p>
                  ) : (
                    <>
                      <div className={styles.items}>
                        {items.map((item) => (
                          <div className={styles.itemRow} key={item.variantId}>
                            <div>
                              <strong>{item.productName}</strong>
                              <div className={styles.itemMeta}>
                                {[
                                  item.colorName,
                                  item.fitLabel,
                                  `Size ${item.sizeCode}`,
                                  `Qty ${item.quantity}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            </div>
                            <strong>
                              {formatINR(
                                resolveItemUnitPrice(item) * item.quantity
                              )}
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div className={styles.couponBox}>
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Coupon code (ANANGA10)"
                          aria-label="Coupon code"
                        />
                        <button
                          type="button"
                          className={styles.couponApplyBtn}
                          disabled={applyingCoupon}
                          onClick={handleApplyCoupon}
                        >
                          {applyingCoupon ? "..." : "APPLY"}
                        </button>
                      </div>
                      {couponMsg && (
                        <div
                          className={styles.couponMsg}
                          style={{
                            color: couponIsError ? "#9b3b2f" : "#2c5a37",
                          }}
                        >
                          {couponMsg}
                        </div>
                      )}

                      <div className={styles.summaryRow}>
                        <span>Subtotal</span>
                        <span>{formatINR(subtotal)}</span>
                      </div>

                      {discountAmount > 0 && appliedCoupon && (
                        <div className={styles.discountRow}>
                          <span>
                            Coupon ({appliedCoupon.couponCode})
                            <button
                              type="button"
                              className={styles.couponRemoveBtn}
                              onClick={handleRemoveCoupon}
                            >
                              Remove
                            </button>
                          </span>
                          <span>−{formatINR(discountAmount)}</span>
                        </div>
                      )}

                      <div className={styles.summaryRow}>
                        <span>Shipping</span>
                        <span>
                          {shipping === 0 ? "FREE" : formatINR(shipping)}
                        </span>
                      </div>
                      <div className={styles.summaryTotal}>
                        <span>Total (INR)</span>
                        <span>{formatINR(total)}</span>
                      </div>
                    </>
                  )}
                </aside>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
