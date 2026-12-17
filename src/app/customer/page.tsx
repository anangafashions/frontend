"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AnangaHeader from "@/components/AnangaHeader";
import {
  clearAuth,
  getStoredAuth,
  logoutUser,
  refreshAuthSession,
  StoredAuth,
} from "@/lib/auth";
import { trackEvent } from "@/lib/analytics";
import styles from "./page.module.css";

const ORDER_API_BASE =
  process.env.NEXT_PUBLIC_ORDER_API_BASE_URL || "http://localhost:8083";

type OrderItemSummary = {
  orderItemId: number;
  variantId: number;
  productNameSnapshot: string;
  skuSnapshot: string;
  sizeSnapshot: string;
  colorSnapshot: string;
  unitPrice: number;
  quantityOrdered: number;
  quantityCancelled: number;
  quantityFulfilled: number;
  discountAmount: number;
};

type ReturnSummary = {
  returnId: number;
  returnNumber: string;
  returnStatus: string;
  reason: string;
  requestedAt: string | null;
  totalRefundAmount: number;
};

type DeliveryAddress = {
  fullName: string;
  phone?: string | null;
  buildingName: string;
  houseNo: string;
  area: string;
  landmark?: string | null;
  city: string;
  district: string;
  state: string;
  pincode: string;
};

type CustomerOrder = {
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  currencyCode: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  grandTotal: number;
  placedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  canCancel: boolean;
  canReturn: boolean;
  payment: {
    gatewayProvider: string;
    gatewayOrderId: string;
    gatewayPaymentId: string | null;
    paymentStatus: string;
    verifiedAt: string | null;
  } | null;
  deliveryAddress: DeliveryAddress | null;
  items: OrderItemSummary[];
  returns: ReturnSummary[];
};

function formatINR(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function formatLandmark(landmark: string): string {
  const trimmed = landmark.trim();
  if (/^near\b/i.test(trimmed)) {
    return `(${trimmed})`;
  }
  return `(Near ${trimmed})`;
}

function computeCancelledRefund(order: CustomerOrder): number {
  let total = 0;
  for (const item of order.items) {
    const ordered = item.quantityOrdered || 0;
    const cancelled = item.quantityCancelled || 0;
    if (ordered <= 0 || cancelled <= 0) continue;
    const grossLine = Number(item.unitPrice || 0) * ordered;
    let discount = Number(item.discountAmount || 0);
    if (discount <= 0 && Number(order.discountTotal || 0) > 0 && Number(order.subtotal || 0) > 0) {
      discount = (Number(order.discountTotal) * grossLine) / Number(order.subtotal);
    }
    const netLine = Math.max(0, grossLine - discount);
    total += (netLine * cancelled) / ordered;
  }
  return Math.round(total * 100) / 100;
}

function statusPillClass(status: string): string {
  const s = (status || "").toUpperCase();
  if (s === "PAID" || s === "DELIVERED" || s === "FULFILLED") return styles.statusPaid;
  if (s === "CANCELLED" || s === "PAYMENT_FAILED") return styles.statusCancelled;
  if (s === "REFUNDED" || s === "PARTIALLY_REFUNDED") return styles.statusRefunded;
  return styles.statusPending;
}

export default function CustomerPage() {
  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Cancel form state
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSelectedIds, setCancelSelectedIds] = useState<Record<number, boolean>>({});
  const [cancelQuantities, setCancelQuantities] = useState<Record<number, number>>({});
  const [submittingAction, setSubmittingAction] = useState(false);

  // Return form state
  const [returningOrderId, setReturningOrderId] = useState<number | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnQuantities, setReturnQuantities] = useState<Record<number, number>>({});

  async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
    let current = getStoredAuth();
    if (!current) throw new Error("Please sign in to continue.");

    const doFetch = (token: string) =>
      fetch(`${ORDER_API_BASE}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(init.headers || {}),
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

    let res = await doFetch(current.accessToken);
    if (res.status === 401) {
      const refreshed = await refreshAuthSession();
      if (refreshed) {
        setAuth(refreshed);
        res = await doFetch(refreshed.accessToken);
      }
    }
    return res;
  }

  async function loadMyOrders() {
    setLoadingOrders(true);
    try {
      const res = await authedFetch("/api/orders/my");
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message || err?.error || `Failed to load orders (HTTP ${res.status})`);
      }
      const data: CustomerOrder[] = await res.json();
      setOrders(data);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not load your orders.",
      });
    } finally {
      setLoadingOrders(false);
    }
  }

  useEffect(() => {
    const current = getStoredAuth();
    if (!current) {
      window.location.replace("/login");
      return;
    }
    if (current.role !== "CUSTOMER") {
      window.location.replace(current.role === "ADMIN" ? "/admin" : "/login");
      return;
    }
    setAuth(current);
    setReady(true);
    void loadMyOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      clearAuth();
    }
    window.location.assign("/");
  }

  function openCancelForm(order: CustomerOrder) {
    setReturningOrderId(null);
    setCancellingOrderId(order.orderId);
    setCancelReason("");
    const sel: Record<number, boolean> = {};
    const qty: Record<number, number> = {};
    for (const item of order.items) {
      const cancellable = Math.max(
        0,
        item.quantityOrdered - (item.quantityFulfilled || 0) - (item.quantityCancelled || 0),
      );
      if (cancellable > 0) {
        sel[item.orderItemId] = false;
        qty[item.orderItemId] = cancellable;
      }
    }
    setCancelSelectedIds(sel);
    setCancelQuantities(qty);
  }

  function toggleSelectAllCancel(order: CustomerOrder, checked: boolean) {
    const nextSel: Record<number, boolean> = {};
    for (const item of order.items) {
      const cancellable = Math.max(
        0,
        item.quantityOrdered - (item.quantityFulfilled || 0) - (item.quantityCancelled || 0),
      );
      if (cancellable > 0) {
        nextSel[item.orderItemId] = checked;
      }
    }
    setCancelSelectedIds(nextSel);
  }

  async function submitCancelOrder(order: CustomerOrder) {
    const selectedItems = order.items
      .filter((item) => cancelSelectedIds[item.orderItemId])
      .map((item) => {
        const cancellable = Math.max(
          0,
          item.quantityOrdered - (item.quantityFulfilled || 0) - (item.quantityCancelled || 0),
        );
        const q = Math.max(1, Math.min(cancellable, cancelQuantities[item.orderItemId] || cancellable));
        return { orderItemId: item.orderItemId, quantityToCancel: q };
      });

    if (selectedItems.length === 0) {
      setFeedback({ type: "error", text: "Select at least one item (or Select All) to cancel." });
      return;
    }
    if (!cancelReason.trim()) {
      setFeedback({ type: "error", text: "Please enter a reason for cancelling." });
      return;
    }
    setSubmittingAction(true);
    setFeedback(null);
    try {
      const res = await authedFetch(`/api/orders/${order.orderId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason.trim(), items: selectedItems }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || data?.error || "Could not cancel selected items.");
      }
      const refunded = data.refundAmount ?? data.refundableAmount ?? 0;
      trackEvent({
        eventType: "CANCELLATION",
        orderId: order.orderId,
        amount: Number(refunded || 0),
        placement: "customer_orders",
      });
      setFeedback({
        type: "success",
        text: `Order ${data.orderNumber} updated (${data.orderStatus.replace(/_/g, " ")}). ${data.unitsRestocked} unit(s) restocked; refundable amount ${formatINR(refunded)}.`,
      });
      setCancellingOrderId(null);
      setCancelReason("");
      await loadMyOrders();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Cancellation failed.",
      });
    } finally {
      setSubmittingAction(false);
    }
  }

  function openReturnForm(order: CustomerOrder) {
    setCancellingOrderId(null);
    setReturningOrderId(order.orderId);
    setReturnReason("");
    const defaults: Record<number, number> = {};
    for (const item of order.items) {
      const activeQty = Math.max(0, item.quantityOrdered - (item.quantityCancelled || 0));
      if (activeQty > 0) {
        defaults[item.orderItemId] = 1;
      }
    }
    setReturnQuantities(defaults);
  }

  async function submitReturnRequest(order: CustomerOrder) {
    const selectedItems = Object.entries(returnQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, quantityRequested]) => ({
        orderItemId: Number(orderItemId),
        quantityRequested,
      }));

    if (selectedItems.length === 0) {
      setFeedback({ type: "error", text: "Select at least one item quantity to return." });
      return;
    }
    if (!returnReason.trim()) {
      setFeedback({ type: "error", text: "Please enter a reason for the return request." });
      return;
    }

    setSubmittingAction(true);
    setFeedback(null);
    try {
      const res = await authedFetch(`/api/orders/${order.orderId}/returns`, {
        method: "POST",
        body: JSON.stringify({
          reason: returnReason.trim(),
          items: selectedItems,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || data?.error || "Could not submit return request.");
      }
      setFeedback({
        type: "success",
        text: `Return request ${data.returnNumber} submitted for order ${order.orderNumber}.`,
      });
      setReturningOrderId(null);
      setReturnReason("");
      await loadMyOrders();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Return request failed.",
      });
    } finally {
      setSubmittingAction(false);
    }
  }

  if (!ready || !auth) {
    return (
      <main className={styles.page}>
        <AnangaHeader />
        <div className={styles.container}>
          <p>Loading your account…</p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <AnangaHeader />
      <div className={styles.container}>
        <section className={styles.profileBanner}>
          <div>
            <p className={styles.eyebrow}>CUSTOMER ACCOUNT</p>
            <h1 className={styles.title}>Welcome, {auth.fullName}</h1>
            <p className={styles.subtext}>
              Signed in as <strong>{auth.email}</strong>
            </p>
          </div>
          <div className={styles.bannerActions}>
            <Link href="/" className={styles.primaryBtn}>
              Continue Shopping
            </Link>
            <button type="button" className={styles.secondaryBtn} onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </section>

        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>My Orders ({orders.length})</h2>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void loadMyOrders()}
            disabled={loadingOrders}
          >
            {loadingOrders ? "Refreshing…" : "Refresh Orders"}
          </button>
        </div>

        {feedback && (
          <div
            className={`${styles.feedbackBanner} ${
              feedback.type === "success" ? styles.feedbackSuccess : styles.feedbackError
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loadingOrders ? (
          <div className={styles.emptyState}>
            <p>Loading your orders…</p>
          </div>
        ) : orders.length === 0 ? (
          <div className={styles.emptyState}>
            <p>You have not placed any orders yet.</p>
            <Link href="/t-shirts" className={styles.primaryBtn}>
              Explore T-Shirts Studio
            </Link>
          </div>
        ) : (
          <div className={styles.orderList}>
            {orders.map((order) => (
              <article key={order.orderId} className={styles.orderCard}>
                <div className={styles.orderTop}>
                  <div className={styles.orderMeta}>
                    <div className={styles.metaGroup}>
                      <span className={styles.metaLabel}>Order Number</span>
                      <span className={styles.metaValue}>{order.orderNumber}</span>
                    </div>
                    <div className={styles.metaGroup}>
                      <span className={styles.metaLabel}>Placed</span>
                      <span className={styles.metaValue}>{formatDate(order.placedAt)}</span>
                    </div>
                    <div className={styles.metaGroup}>
                      <span className={styles.metaLabel}>Total</span>
                      <span className={styles.metaValue}>{formatINR(order.grandTotal)}</span>
                    </div>
                    {order.payment?.gatewayPaymentId && (
                      <div className={styles.metaGroup}>
                        <span className={styles.metaLabel}>Payment ID</span>
                        <span className={styles.metaValue}>{order.payment.gatewayPaymentId}</span>
                      </div>
                    )}
                  </div>
                  <span className={`${styles.statusPill} ${statusPillClass(order.orderStatus)}`}>
                    {order.orderStatus.replace(/_/g, " ")}
                  </span>
                </div>

                <div className={styles.orderBody}>
                  <div>
                    <div className={styles.itemsList}>
                      {order.items.map((item) => {
                        const fullyCancelled =
                          (item.quantityCancelled || 0) >= (item.quantityOrdered || 0);
                        return (
                          <div
                            key={item.orderItemId}
                            className={styles.itemRow}
                            style={fullyCancelled ? { opacity: 0.65 } : undefined}
                          >
                            <div>
                              <p
                                className={styles.itemName}
                                style={
                                  fullyCancelled
                                    ? { textDecoration: "line-through", color: "#7c7267" }
                                    : undefined
                                }
                              >
                                {item.productNameSnapshot}
                                {fullyCancelled && (
                                  <span
                                    style={{
                                      marginLeft: "0.5rem",
                                      fontSize: "0.7rem",
                                      fontWeight: 700,
                                      color: "#b42318",
                                      background: "#fef3f2",
                                      padding: "0.12rem 0.45rem",
                                      borderRadius: "999px",
                                      textDecoration: "none",
                                      display: "inline-block",
                                    }}
                                  >
                                    CANCELLED
                                  </span>
                                )}
                              </p>
                              <p className={styles.itemMeta}>
                                {item.colorSnapshot} · Size {item.sizeSnapshot} · Qty{" "}
                                {item.quantityOrdered}
                                {item.quantityCancelled > 0
                                  ? ` (${item.quantityCancelled} cancelled)`
                                  : ""}
                                {" · "}SKU {item.skuSnapshot}
                              </p>
                            </div>
                            <div
                              className={styles.itemPrice}
                              style={
                                fullyCancelled
                                  ? { textDecoration: "line-through", color: "#7c7267" }
                                  : undefined
                              }
                            >
                              {formatINR(item.unitPrice * item.quantityOrdered)}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {order.returns && order.returns.length > 0 && (
                      <div className={styles.returnBadgeBox}>
                        <strong>Return Requests:</strong>
                        {order.returns.map((ret) => (
                          <div key={ret.returnId} style={{ marginTop: "0.3rem" }}>
                            {ret.returnNumber} — <strong>{ret.returnStatus}</strong>
                            {ret.totalRefundAmount > 0
                              ? ` · Refund ${formatINR(ret.totalRefundAmount)}`
                              : ""}
                            {" · "}
                            {ret.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={styles.summaryBox}>
                    <div className={styles.summaryLine}>
                      <span>Subtotal</span>
                      <span>{formatINR(order.subtotal)}</span>
                    </div>
                    {order.discountTotal > 0 && (
                      <div className={styles.summaryLine} style={{ color: "#067647" }}>
                        <span>Coupon Discount</span>
                        <span>-{formatINR(order.discountTotal)}</span>
                      </div>
                    )}
                    <div className={styles.summaryLine}>
                      <span>Shipping</span>
                      <span>
                        {order.shippingTotal > 0 ? formatINR(order.shippingTotal) : "FREE"}
                      </span>
                    </div>
                    <div className={styles.summaryTotal}>
                      <span>Original Total</span>
                      <span>{formatINR(order.grandTotal)}</span>
                    </div>
                    {(() => {
                      const cancelledRefund = computeCancelledRefund(order);
                      if (cancelledRefund <= 0) return null;
                      const activeBalance = Math.max(
                        0,
                        Math.round((Number(order.grandTotal || 0) - cancelledRefund) * 100) / 100,
                      );
                      return (
                        <>
                          <div className={styles.summaryLine} style={{ color: "#b42318", fontWeight: 600 }}>
                            <span>Cancelled / Refundable</span>
                            <span>-{formatINR(cancelledRefund)}</span>
                          </div>
                          <div className={styles.summaryTotal}>
                            <span>Active Order Balance</span>
                            <span>{formatINR(activeBalance)}</span>
                          </div>
                        </>
                      );
                    })()}

                    {order.deliveryAddress && (
                      <div className={styles.addressBlock}>
                        <div className={styles.addressTitle}>Delivery Address</div>
                        <div>
                          <strong>{order.deliveryAddress.fullName}</strong>
                          {order.deliveryAddress.phone ? ` · ${order.deliveryAddress.phone}` : ""}
                        </div>
                        <div>
                          {order.deliveryAddress.houseNo}, {order.deliveryAddress.buildingName},{" "}
                          {order.deliveryAddress.area}
                          {order.deliveryAddress.landmark
                            ? ` ${formatLandmark(order.deliveryAddress.landmark)}`
                            : ""}
                        </div>
                        <div>
                          {order.deliveryAddress.city}, {order.deliveryAddress.district},{" "}
                          {order.deliveryAddress.state} - {order.deliveryAddress.pincode}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className={styles.orderFooter}>
                  <span className={styles.subtext}>
                    {order.cancellationReason
                      ? order.orderStatus === "PARTIALLY_CANCELLED"
                        ? `Partial cancellation reason: ${order.cancellationReason}`
                        : `Cancelled: ${order.cancellationReason}`
                      : `Payment: ${order.payment?.paymentStatus || "N/A"}`}
                  </span>
                  <div className={styles.actionRow}>
                    {order.canCancel && (
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() =>
                          cancellingOrderId === order.orderId
                            ? setCancellingOrderId(null)
                            : openCancelForm(order)
                        }
                      >
                        Cancel Items / Order
                      </button>
                    )}
                    {order.canReturn && (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() =>
                          returningOrderId === order.orderId
                            ? setReturningOrderId(null)
                            : openReturnForm(order)
                        }
                      >
                        Request Return
                      </button>
                    )}
                  </div>
                </div>

                {cancellingOrderId === order.orderId && (() => {
                  const cancellableItems = order.items.filter(
                    (it) =>
                      it.quantityOrdered - (it.quantityFulfilled || 0) - (it.quantityCancelled || 0) > 0,
                  );
                  const allSelected =
                    cancellableItems.length > 0 &&
                    cancellableItems.every((it) => Boolean(cancelSelectedIds[it.orderItemId]));

                  return (
                    <div className={styles.inlineForm}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                        <h3 className={styles.formTitle}>Select Items to Cancel ({order.orderNumber})</h3>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.84rem", fontWeight: 700, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={(e) => toggleSelectAllCancel(order, e.target.checked)}
                          />
                          Select All ({cancellableItems.length})
                        </label>
                      </div>

                      <div className={styles.returnItemsGrid}>
                        {cancellableItems.map((item) => {
                          const maxCancellable = Math.max(
                            0,
                            item.quantityOrdered - (item.quantityFulfilled || 0) - (item.quantityCancelled || 0),
                          );
                          const isChecked = Boolean(cancelSelectedIds[item.orderItemId]);
                          return (
                            <div key={item.orderItemId} className={styles.returnCheckRow}>
                              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem", cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setCancelSelectedIds((prev) => ({
                                      ...prev,
                                      [item.orderItemId]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>
                                  <strong>{item.productNameSnapshot}</strong> ({item.colorSnapshot} · Size{" "}
                                  {item.sizeSnapshot})
                                </span>
                              </label>
                              <label style={{ fontSize: "0.82rem" }}>
                                Qty:{" "}
                                <input
                                  type="number"
                                  min={1}
                                  max={maxCancellable}
                                  disabled={!isChecked}
                                  value={cancelQuantities[item.orderItemId] ?? maxCancellable}
                                  onChange={(e) =>
                                    setCancelQuantities((prev) => ({
                                      ...prev,
                                      [item.orderItemId]: Math.max(
                                        1,
                                        Math.min(maxCancellable, Number(e.target.value) || 1),
                                      ),
                                    }))
                                  }
                                  style={{ width: "60px", padding: "0.25rem 0.4rem" }}
                                />{" "}
                                / {maxCancellable}
                              </label>
                            </div>
                          );
                        })}
                      </div>

                      <textarea
                        className={styles.textarea}
                        rows={2}
                        placeholder="Tell us why you want to cancel the selected item(s)..."
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                      />
                      <div className={styles.actionRow}>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={submittingAction}
                          onClick={() => void submitCancelOrder(order)}
                        >
                          {submittingAction ? "Cancelling…" : "Confirm Cancellation"}
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setCancellingOrderId(null)}
                        >
                          Keep Items
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {returningOrderId === order.orderId && (
                  <div className={styles.inlineForm}>
                    <h3 className={styles.formTitle}>Request Return for {order.orderNumber}</h3>
                    <div className={styles.returnItemsGrid}>
                      {order.items.map((item) => {
                        const maxReturnable = Math.max(
                          0,
                          item.quantityOrdered - (item.quantityCancelled || 0),
                        );
                        if (maxReturnable <= 0) return null;
                        return (
                          <div key={item.orderItemId} className={styles.returnCheckRow}>
                            <span>
                              <strong>{item.productNameSnapshot}</strong> ({item.colorSnapshot} /{" "}
                              {item.sizeSnapshot})
                            </span>
                            <label>
                              Qty:{" "}
                              <input
                                type="number"
                                min={0}
                                max={maxReturnable}
                                value={returnQuantities[item.orderItemId] ?? 0}
                                onChange={(e) =>
                                  setReturnQuantities((prev) => ({
                                    ...prev,
                                    [item.orderItemId]: Math.max(
                                      0,
                                      Math.min(maxReturnable, Number(e.target.value) || 0),
                                    ),
                                  }))
                                }
                                style={{ width: "64px", padding: "0.25rem 0.4rem" }}
                              />{" "}
                              / {maxReturnable}
                            </label>
                          </div>
                        );
                      })}
                    </div>
                    <textarea
                      className={styles.textarea}
                      rows={2}
                      placeholder="Reason for return (e.g., Size fit issue, colour difference, damaged item)..."
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                    />
                    <div className={styles.actionRow}>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={submittingAction}
                        onClick={() => void submitReturnRequest(order)}
                      >
                        {submittingAction ? "Submitting…" : "Submit Return Request"}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setReturningOrderId(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
