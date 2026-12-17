"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  checkAdminAccess,
  clearAdminAuth,
  getStoredAdminAuth,
  logoutAdminUser,
  refreshAdminAuthSession,
  StoredAuth,
} from "@/lib/auth";
import styles from "./page.module.css";
import AdminAnalyticsPanel from "@/components/admin/AdminAnalyticsPanel";
import PaginationBar from "@/components/admin/PaginationBar";

const ADMIN_API_BASE =
  process.env.NEXT_PUBLIC_ADMIN_API_BASE_URL || "http://localhost:8084";

type AdminTab =
  | "readiness"
  | "analytics"
  | "orders"
  | "inventory"
  | "products"
  | "styles"
  | "mapping"
  | "coupons"
  | "returns"
  | "customers";

type AdminStyle = {
  styleId: number;
  styleCode: string;
  styleName: string;
  active: boolean;
  mappedProductCount: number;
};

type MappedStyleItem = {
  productStyleId: number | null;
  styleId: number;
  styleCode: string;
  styleName: string;
  styleMasterActive: boolean;
  mappedActive: boolean;
  activeVariantCount: number;
  inStockVariantCount: number;
};

type ProductStyleMapping = {
  productId: number;
  productName: string;
  slug: string;
  categoryCode: string;
  categoryName: string;
  styles: MappedStyleItem[];
};

type ProductReadiness = {
  productId: number;
  productName: string;
  slug: string;
  categoryCode: string;
  categoryName: string;
  productActive: boolean;
  hasActivePrice: boolean;
  activeInrPrice: number | null;
  activeStyleCount: number;
  activeVariantCount: number;
  inStockVariantCount: number;
  imageCount: number;
  readyForStorefront: boolean;
  issues: string[];
};

type AdminProduct = {
  productId: number;
  productName: string;
  slug: string;
  description: string | null;
  fabricComposition: string | null;
  newArrival: boolean;
  active: boolean;
  categoryCode: string;
  categoryName: string;
  activeInrPrice: number | null;
};

type AdminInventoryItem = {
  variantId: number;
  sku: string;
  productId: number;
  productName: string;
  categoryCode: string;
  categoryName: string;
  styleName: string | null;
  colorName: string;
  sizeCode: string;
  onHand: number;
  reserved: number;
  sellable: number;
  reorderLevel: number;
  active: boolean;
};

type AdminCoupon = {
  couponId: number;
  couponCode: string;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  maxRedemptions: number | null;
  maxRedemptionsPerCustomer: number | null;
  promotionId: number;
  promotionName: string;
  promotionStatus: string;
  typeCode: string;
  benefitConfig: string | null;
  redemptionsUsed: number;
};

type AdminOrder = {
  orderId: number;
  orderNumber: string;
  customerId: string;
  orderStatus: string;
  currencyCode: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  placedAt: string | null;
  cancellationReason: string | null;
  payment: {
    gatewayProvider: string;
    gatewayPaymentId: string | null;
    paymentStatus: string;
  } | null;
  deliveryAddress: {
    fullName: string;
    phone?: string | null;
    houseNo: string;
    buildingName: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
  } | null;
  items: {
    orderItemId: number;
    productNameSnapshot: string;
    skuSnapshot: string;
    colorSnapshot: string;
    sizeSnapshot: string;
    unitPrice: number;
    quantityOrdered: number;
    quantityCancelled: number;
  }[];
};

type AdminReturnItem = {
  returnItemId: number;
  orderItemId: number;
  productNameSnapshot: string;
  skuSnapshot: string;
  sizeSnapshot: string;
  colorSnapshot: string;
  quantityRequested: number;
  quantityAccepted: number | null;
  quantityRestockable: number | null;
  refundAmount: number | null;
  inspectionNote: string | null;
};

type AdminReturn = {
  returnId: number;
  orderId: number;
  orderNumber: string;
  returnNumber: string;
  returnStatus: string;
  reason: string;
  requestedAt: string | null;
  totalRefundAmount: number;
  items: AdminReturnItem[];
};

type AdminCustomer = {
  userId: number;
  fullName: string;
  email: string;
  role: string;
  enabled: boolean;
  createdAt: string | null;
  orderCount?: number;
  totalSpend?: number;
};

function formatINR(value: number | null | undefined): string {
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

export default function AdminPage() {
  const [auth, setAuth] = useState<StoredAuth | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("readiness");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Core Data States
  const [readinessList, setReadinessList] = useState<ProductReadiness[]>([]);
  const [ordersList, setOrdersList] = useState<AdminOrder[]>([]);
  const [inventoryList, setInventoryList] = useState<AdminInventoryItem[]>([]);
  const [productsList, setProductsList] = useState<AdminProduct[]>([]);
  const [stylesList, setStylesList] = useState<AdminStyle[]>([]);
  const [couponsList, setCouponsList] = useState<AdminCoupon[]>([]);
  const [returnsList, setReturnsList] = useState<AdminReturn[]>([]);
  const [customersList, setCustomersList] = useState<AdminCustomer[]>([]);

  // Orders filters & expand
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL");
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);

  // Inventory filters & restock
  const [invCatFilter, setInvCatFilter] = useState("ALL");
  const [invStockFilter, setInvStockFilter] = useState("ALL");
  const [invSearch, setInvSearch] = useState("");
  const [adjustDrafts, setAdjustDrafts] = useState<Record<number, number>>({});

  // Products edit
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [prodDraft, setProdDraft] = useState<{
    productName: string;
    fabricComposition: string;
    description: string;
    activeInrPrice: string;
    newArrival: boolean;
    active: boolean;
  }>({
    productName: "",
    fabricComposition: "",
    description: "",
    activeInrPrice: "",
    newArrival: false,
    active: true,
  });

  // Styles
  const [newStyleCode, setNewStyleCode] = useState("");
  const [newStyleName, setNewStyleName] = useState("");
  const [editingStyleId, setEditingStyleId] = useState<number | null>(null);
  const [editStyleCode, setEditStyleCode] = useState("");
  const [editStyleName, setEditStyleName] = useState("");

  // Mapping
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [productMapping, setProductMapping] = useState<ProductStyleMapping | null>(null);
  const [selectedStyleIds, setSelectedStyleIds] = useState<number[]>([]);

  // Coupons create form
  const [couponCode, setCouponCode] = useState("");
  const [promoName, setPromoName] = useState("");
  const [couponType, setCouponType] = useState<"PERCENTAGE" | "FIXED_AMOUNT">("PERCENTAGE");
  const [couponValue, setCouponValue] = useState("10");
  const [couponMinSubtotal, setCouponMinSubtotal] = useState("999");
  const [couponMaxDiscount, setCouponMaxDiscount] = useState("500");

  // Returns
  const [returnFilter, setReturnFilter] = useState("ALL");
  const [inspectDrafts, setInspectDrafts] = useState<
    Record<number, { accepted: number; restockable: number; note: string }>
  >({});

  // Pagination states across all list tables
  const [ordersPage, setOrdersPage] = useState(0);
  const [ordersPageSize, setOrdersPageSize] = useState(10);
  const [invPage, setInvPage] = useState(0);
  const [invPageSize, setInvPageSize] = useState(20);
  const [couponsPage, setCouponsPage] = useState(0);
  const [couponsPageSize, setCouponsPageSize] = useState(10);
  const [returnsPage, setReturnsPage] = useState(0);
  const [returnsPageSize, setReturnsPageSize] = useState(10);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customersPage, setCustomersPage] = useState(0);
  const [customersPageSize, setCustomersPageSize] = useState(10);

  async function authedFetch(baseUrl: string, path: string, init: RequestInit = {}): Promise<Response> {
    const current = getStoredAdminAuth();
    if (!current) throw new Error("Admin session expired. Please sign in again.");

    const doFetch = (token: string) =>
      fetch(`${baseUrl}${path}`, {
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
      const refreshed = await refreshAdminAuthSession();
      if (refreshed) {
        setAuth(refreshed);
        res = await doFetch(refreshed.accessToken);
      }
    }
    return res;
  }

  async function loadAllAdminData() {
    setLoadingData(true);
    try {
      const results = await Promise.allSettled([
        authedFetch(ADMIN_API_BASE, "/api/admin/products/readiness"),
        authedFetch(ADMIN_API_BASE, "/api/admin/orders"),
        authedFetch(ADMIN_API_BASE, "/api/admin/inventory"),
        authedFetch(ADMIN_API_BASE, "/api/admin/products"),
        authedFetch(ADMIN_API_BASE, "/api/admin/styles"),
        authedFetch(ADMIN_API_BASE, "/api/admin/coupons"),
        authedFetch(ADMIN_API_BASE, "/api/admin/returns"),
        authedFetch(ADMIN_API_BASE, "/api/admin/customers"),
      ]);

      const getOk = (idx: number) =>
        results[idx].status === "fulfilled" && results[idx].value.ok
          ? results[idx].value
          : null;

      const readinessRes = getOk(0);
      const ordersRes = getOk(1);
      const inventoryRes = getOk(2);
      const productsRes = getOk(3);
      const stylesRes = getOk(4);
      const couponsRes = getOk(5);
      const returnsRes = getOk(6);
      const customersRes = getOk(7);

      if (readinessRes) {
        const data: ProductReadiness[] = await readinessRes.json();
        setReadinessList(data);
        if (data.length > 0 && selectedProductId === null) {
          setSelectedProductId(data[0].productId);
        }
      }
      if (ordersRes) setOrdersList(await ordersRes.json());
      if (inventoryRes) setInventoryList(await inventoryRes.json());
      if (productsRes) setProductsList(await productsRes.json());
      if (stylesRes) setStylesList(await stylesRes.json());
      if (couponsRes) setCouponsList(await couponsRes.json());
      if (customersRes) setCustomersList(await customersRes.json());
      if (returnsRes) {
        const rets: AdminReturn[] = await returnsRes.json();
        setReturnsList(rets);
        const drafts: Record<number, { accepted: number; restockable: number; note: string }> = {};
        for (const r of rets) {
          for (const it of r.items) {
            drafts[it.returnItemId] = {
              accepted: it.quantityAccepted ?? it.quantityRequested,
              restockable: it.quantityRestockable ?? it.quantityRequested,
              note: it.inspectionNote ?? "Inspected and approved",
            };
          }
        }
        setInspectDrafts(drafts);
      }

      const failedCount = results.filter(
        (r) => r.status === "rejected" || (r.status === "fulfilled" && !r.value.ok),
      ).length;
      if (failedCount === results.length) {
        setFeedback({
          type: "error",
          text: "Could not reach admin-service on port 8084. Please ensure AdminServiceApplication is running.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load admin data.",
      });
    } finally {
      setLoadingData(false);
    }
  }

  async function loadProductMapping(productId: number) {
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/products/${productId}/styles`);
      if (!res.ok) return;
      const data: ProductStyleMapping = await res.json();
      setProductMapping(data);
      setSelectedStyleIds(data.styles.filter((s) => s.mappedActive).map((s) => s.styleId));
    } catch {
      /* handled by top refresh */
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function verify() {
      let current = getStoredAdminAuth();
      if (!current) {
        window.location.replace("/admin/login");
        return;
      }
      if (current.role !== "ADMIN") {
        window.location.replace("/admin/login");
        return;
      }
      try {
        let allowed = await checkAdminAccess(current.accessToken);
        if (!allowed) {
          const refreshed = await refreshAdminAuthSession();
          if (refreshed) {
            current = refreshed;
            allowed = await checkAdminAccess(refreshed.accessToken);
          }
        }
        if (cancelled) return;
        if (!allowed) {
          setAuthError("Administrator access was not authorized. Please sign in again.");
          setReady(true);
          return;
        }
        setAuth(current);
        setReady(true);
        await loadAllAdminData();
      } catch {
        if (cancelled) return;
        setAuthError("Could not reach auth-service on port 8081.");
        setReady(true);
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setFeedback(null);
  }, [activeTab]);

  useEffect(() => {
    if (feedback?.type === "success") {
      const timer = setTimeout(() => setFeedback(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [feedback]);

  useEffect(() => {
    if (ready && auth && selectedProductId !== null) {
      void loadProductMapping(selectedProductId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProductId, ready, auth]);

  async function handleLogout() {
    try {
      await logoutAdminUser();
    } catch {
      clearAdminAuth();
    }
    window.location.assign("/admin/login");
  }

  /* ── Handlers ── */
  async function handleOrderStatusChange(orderId: number, orderStatus: string) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ orderStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update order status.");
      setFeedback({ type: "success", text: `Order ${data.orderNumber} updated to ${data.orderStatus}.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Update failed." });
    }
  }

  async function handleAdjustStock(variantId: number, sku: string, delta: number) {
    if (!delta) return;
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/inventory/${variantId}/adjust`, {
        method: "POST",
        body: JSON.stringify({
          quantityDelta: delta,
          reason: delta > 0 ? "Admin restock via dashboard" : "Admin stock deduction",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to adjust stock.");
      setFeedback({
        type: "success",
        text: `SKU ${sku} adjusted by ${delta > 0 ? `+${delta}` : delta}. Sellable stock is now ${data.sellable}.`,
      });
      setAdjustDrafts((prev) => ({ ...prev, [variantId]: 0 }));
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Stock update failed." });
    }
  }

  async function handleSaveProduct(productId: number) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/products/${productId}`, {
        method: "PATCH",
        body: JSON.stringify({
          productName: prodDraft.productName,
          fabricComposition: prodDraft.fabricComposition,
          description: prodDraft.description,
          newArrival: prodDraft.newArrival,
          active: prodDraft.active,
          activeInrPrice: prodDraft.activeInrPrice ? Number(prodDraft.activeInrPrice) : null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update product.");
      setEditingProductId(null);
      setFeedback({ type: "success", text: `Updated "${data.productName}" (₹${data.activeInrPrice}).` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Product save failed." });
    }
  }

  async function handleCreateStyle(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!newStyleCode.trim() || !newStyleName.trim()) {
      setFeedback({ type: "error", text: "Style code and style name are required." });
      return;
    }
    try {
      const res = await authedFetch(ADMIN_API_BASE, "/api/admin/styles", {
        method: "POST",
        body: JSON.stringify({ styleCode: newStyleCode.trim(), styleName: newStyleName.trim(), active: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to create style.");
      setNewStyleCode("");
      setNewStyleName("");
      setFeedback({ type: "success", text: `Style "${data.styleName}" created.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Create failed." });
    }
  }

  async function handleSaveEditStyle(styleId: number) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/styles/${styleId}`, {
        method: "PUT",
        body: JSON.stringify({ styleCode: editStyleCode.trim(), styleName: editStyleName.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update style.");
      setEditingStyleId(null);
      setFeedback({ type: "success", text: `Style "${data.styleName}" updated.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Update failed." });
    }
  }

  async function handleToggleStyleStatus(style: AdminStyle) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/styles/${style.styleId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !style.active }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update style status.");
      setFeedback({ type: "success", text: `Style "${data.styleName}" is now ${data.active ? "ACTIVE" : "INACTIVE"}.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Toggle failed." });
    }
  }

  async function handleSaveProductMapping() {
    if (selectedProductId === null) return;
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/products/${selectedProductId}/styles`, {
        method: "PUT",
        body: JSON.stringify({ activeStyleIds: selectedStyleIds }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update style mapping.");
      setProductMapping(data);
      setFeedback({ type: "success", text: `Saved style mapping for ${data.productName}.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Save failed." });
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!couponCode.trim() || !promoName.trim()) {
      setFeedback({ type: "error", text: "Coupon code and promotion name are required." });
      return;
    }
    try {
      const res = await authedFetch(ADMIN_API_BASE, "/api/admin/coupons", {
        method: "POST",
        body: JSON.stringify({
          couponCode: couponCode.trim(),
          promotionName: promoName.trim(),
          typeCode: couponType,
          value: Number(couponValue),
          minSubtotal: couponMinSubtotal ? Number(couponMinSubtotal) : null,
          maxDiscount: couponType === "PERCENTAGE" && couponMaxDiscount ? Number(couponMaxDiscount) : null,
          maxRedemptions: 500,
          maxRedemptionsPerCustomer: 3,
          validDays: 90,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to create coupon.");
      setCouponCode("");
      setPromoName("");
      setFeedback({ type: "success", text: `Coupon "${data.couponCode}" created and activated.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Create coupon failed." });
    }
  }

  async function handleToggleCoupon(c: AdminCoupon) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/coupons/${c.couponId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !c.active }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to toggle coupon.");
      setFeedback({ type: "success", text: `Coupon ${data.couponCode} is now ${data.active ? "ACTIVE" : "INACTIVE"}.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Toggle failed." });
    }
  }

  async function handleInspectReturn(ret: AdminReturn) {
    setFeedback(null);
    const items = ret.items.map((it) => {
      const draft = inspectDrafts[it.returnItemId] || {
        accepted: it.quantityRequested,
        restockable: it.quantityRequested,
        note: "Inspected and approved",
      };
      return {
        returnItemId: it.returnItemId,
        quantityAccepted: draft.accepted,
        quantityRestockable: Math.min(draft.accepted, draft.restockable),
        inspectionNote: draft.note,
      };
    });
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/returns/${ret.returnId}/inspect`, {
        method: "POST",
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Inspection failed.");
      setFeedback({
        type: "success",
        text: `Return ${data.returnNumber} processed (${data.returnStatus}). Refund: ${formatINR(data.totalRefundAmount)}.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Inspection failed." });
    }
  }

  async function handleToggleCustomer(c: AdminCustomer) {
    setFeedback(null);
    try {
      const res = await authedFetch(ADMIN_API_BASE, `/api/admin/customers/${c.userId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !c.enabled }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update account status.");
      setFeedback({
        type: "success",
        text: `Account ${data.email} is now ${data.enabled ? "ENABLED" : "DISABLED"}.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Update failed." });
    }
  }

  /* ── Derived Metrics & Filtered Views ── */
  const paidRevenue = useMemo(
    () =>
      ordersList
        .filter((o) => !["CANCELLED", "PAYMENT_FAILED", "PAYMENT_PENDING"].includes(o.orderStatus.toUpperCase()))
        .reduce((sum, o) => sum + Number(o.grandTotal || 0), 0),
    [ordersList],
  );
  const lowOrOosCount = useMemo(
    () => inventoryList.filter((i) => i.sellable <= i.reorderLevel).length,
    [inventoryList],
  );
  const openReturnsCount = useMemo(
    () => returnsList.filter((r) => r.returnStatus === "REQUESTED" || r.returnStatus === "APPROVED").length,
    [returnsList],
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return ordersList.filter((o) => {
      if (orderStatusFilter !== "ALL" && o.orderStatus.toUpperCase() !== orderStatusFilter) return false;
      if (q && !o.orderNumber.toLowerCase().includes(q) && !o.customerId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ordersList, orderSearch, orderStatusFilter]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventoryList.filter((item) => {
      if (invCatFilter !== "ALL" && item.categoryCode.toUpperCase() !== invCatFilter) return false;
      if (invStockFilter === "OUT" && item.sellable > 0) return false;
      if (invStockFilter === "LOW" && (item.sellable === 0 || item.sellable > item.reorderLevel)) return false;
      if (
        q &&
        !item.sku.toLowerCase().includes(q) &&
        !item.colorName.toLowerCase().includes(q) &&
        !item.productName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [inventoryList, invCatFilter, invStockFilter, invSearch]);

  const filteredReturns = useMemo(
    () =>
      returnFilter === "ALL"
        ? returnsList
        : returnsList.filter((r) => r.returnStatus.toUpperCase() === returnFilter),
    [returnsList, returnFilter],
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customersList;
    return customersList.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q),
    );
  }, [customersList, customerSearch]);

  useEffect(() => { setOrdersPage(0); }, [orderSearch, orderStatusFilter, ordersPageSize]);
  useEffect(() => { setInvPage(0); }, [invCatFilter, invStockFilter, invSearch, invPageSize]);
  useEffect(() => { setReturnsPage(0); }, [returnFilter, returnsPageSize]);
  useEffect(() => { setCustomersPage(0); }, [customerSearch, customersPageSize]);
  useEffect(() => { setCouponsPage(0); }, [couponsPageSize]);

  const paginatedOrders = useMemo(
    () => filteredOrders.slice(ordersPage * ordersPageSize, (ordersPage + 1) * ordersPageSize),
    [filteredOrders, ordersPage, ordersPageSize],
  );
  const paginatedInventory = useMemo(
    () => filteredInventory.slice(invPage * invPageSize, (invPage + 1) * invPageSize),
    [filteredInventory, invPage, invPageSize],
  );
  const paginatedCoupons = useMemo(
    () => couponsList.slice(couponsPage * couponsPageSize, (couponsPage + 1) * couponsPageSize),
    [couponsList, couponsPage, couponsPageSize],
  );
  const paginatedReturns = useMemo(
    () => filteredReturns.slice(returnsPage * returnsPageSize, (returnsPage + 1) * returnsPageSize),
    [filteredReturns, returnsPage, returnsPageSize],
  );
  const paginatedCustomers = useMemo(
    () => filteredCustomers.slice(customersPage * customersPageSize, (customersPage + 1) * customersPageSize),
    [filteredCustomers, customersPage, customersPageSize],
  );

  if (!ready) {
    return <div className={styles.loadingScreen}>Verifying administrator access…</div>;
  }

  if (authError || !auth) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.card} style={{ maxWidth: 460 }}>
          <h2 className={styles.cardTitle}>Admin Access Required</h2>
          <p>{authError || "Not authorized."}</p>
          <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
            <Link href="/admin/login" className={styles.primaryBtn}>
              Sign In
            </Link>
            <Link href="/" className={styles.secondaryBtn}>
              Back to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div>
          <div className={styles.brandBlock}>
            <Link href="/admin" className={styles.brandName}>
              <img
                src="/ananga-phoenix-logo.png"
                alt="ANANGA Phoenix Emblem"
                className={styles.brandLogo}
              />
              <span>ANANGA®</span>
            </Link>
            <div className={styles.brandSub}>Admin Operations Console</div>
          </div>

          <div className={styles.navSectionLabel}>Operations</div>
          <nav className={styles.navList}>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "readiness" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("readiness")}
            >
              <span>Overview &amp; Readiness</span>
              <span className={styles.navBadge}>{readinessList.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "analytics" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("analytics")}
            >
              <span>Analytics &amp; Reports</span>
              <span className={styles.navBadge}>10</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "orders" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("orders")}
            >
              <span>Orders &amp; Fulfillment</span>
              <span className={styles.navBadge}>{ordersList.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "returns" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("returns")}
            >
              <span>Returns &amp; Refunds</span>
              <span className={styles.navBadge}>{openReturnsCount}</span>
            </button>
          </nav>

          <div className={styles.navSectionLabel}>Catalogue &amp; Stock</div>
          <nav className={styles.navList}>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "inventory" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("inventory")}
            >
              <span>Inventory &amp; Stock</span>
              <span className={styles.navBadge}>{lowOrOosCount}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "products" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("products")}
            >
              <span>Products &amp; Pricing</span>
              <span className={styles.navBadge}>{productsList.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "styles" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("styles")}
            >
              <span>Style Management</span>
              <span className={styles.navBadge}>{stylesList.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "mapping" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("mapping")}
            >
              <span>Product-Style Mapping</span>
            </button>
          </nav>

          <div className={styles.navSectionLabel}>Growth &amp; Users</div>
          <nav className={styles.navList}>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "coupons" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("coupons")}
            >
              <span>Coupons &amp; Discounts</span>
              <span className={styles.navBadge}>{couponsList.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${activeTab === "customers" ? styles.navItemActive : ""}`}
              onClick={() => setActiveTab("customers")}
            >
              <span>Customers</span>
              <span className={styles.navBadge}>{customersList.length}</span>
            </button>
          </nav>
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.adminIdentity}>
            <strong>{auth.fullName}</strong>
            <div>{auth.email}</div>
          </div>
          <Link href="/" className={styles.sidebarBtn}>
            Open Storefront ↗
          </Link>
          <button type="button" className={styles.sidebarBtn} onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.topBar}>
          <div>
            <p className={styles.pageEyebrow}>ANANGA OPERATIONS · ASIA/KOLKATA · INR</p>
            <h1 className={styles.pageTitle}>
              {activeTab === "readiness" && "Overview & Storefront Readiness"}
              {activeTab === "analytics" && "Analytics & Business Reports"}
              {activeTab === "orders" && "Orders & Fulfillment"}
              {activeTab === "inventory" && "Inventory & Stock Ledger"}
              {activeTab === "products" && "Products & INR Pricing"}
              {activeTab === "styles" && "Master Style Management"}
              {activeTab === "mapping" && "Product-to-Style Mapping"}
              {activeTab === "coupons" && "Coupons & Promotional Codes"}
              {activeTab === "returns" && "Returns Inspection & Refund Queue"}
              {activeTab === "customers" && "Registered Customers Directory"}
            </h1>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => void loadAllAdminData()}
            disabled={loadingData}
          >
            {loadingData ? "Refreshing…" : "Refresh All"}
          </button>
        </div>

        <section className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Active Order Revenue</div>
            <div className={styles.kpiValue}>{formatINR(paidRevenue)}</div>
            <div className={styles.kpiSub}>Across {ordersList.length} total orders</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Low / Out of Stock SKUs</div>
            <div className={styles.kpiValue}>{lowOrOosCount}</div>
            <div className={styles.kpiSub}>Of {inventoryList.length} tracked variants</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Open Returns</div>
            <div className={styles.kpiValue}>{openReturnsCount}</div>
            <div className={styles.kpiSub}>{returnsList.length} total return requests</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Registered Users</div>
            <div className={styles.kpiValue}>{customersList.length}</div>
            <div className={styles.kpiSub}>Active accounts in auth-service</div>
          </div>
        </section>

        {feedback && (
          <div
            className={`${styles.feedback} ${
              feedback.type === "success" ? styles.feedbackSuccess : styles.feedbackError
            }`}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setFeedback(null)}
              style={{
                background: "transparent",
                border: "none",
                color: "inherit",
                cursor: "pointer",
                fontSize: "1.1rem",
                lineHeight: 1,
                padding: "0 0.25rem",
              }}
            >
              ×
            </button>
          </div>
        )}

        {/* 1B. ANALYTICS & REPORTS (PHASE 6) */}
        {activeTab === "analytics" && <AdminAnalyticsPanel />}

        {/* 1. OVERVIEW & READINESS */}
        {activeTab === "readiness" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Storefront Readiness Matrix</h2>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>INR Price</th>
                    <th>Active Styles</th>
                    <th>In-Stock Variants</th>
                    <th>S3 Images</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {readinessList.map((item) => (
                    <tr key={item.productId}>
                      <td>
                        <strong>{item.productName}</strong>
                        <div style={{ fontSize: "0.75rem", color: "#7c7267" }}>/{item.slug}</div>
                      </td>
                      <td>{item.categoryName}</td>
                      <td>{item.activeInrPrice != null ? formatINR(item.activeInrPrice) : "Missing"}</td>
                      <td>{item.activeStyleCount}</td>
                      <td>
                        {item.inStockVariantCount} / {item.activeVariantCount}
                      </td>
                      <td>{item.imageCount}</td>
                      <td>
                        {item.readyForStorefront ? (
                          <span className={`${styles.pill} ${styles.pillGreen}`}>Ready</span>
                        ) : (
                          <div>
                            <span className={`${styles.pill} ${styles.pillAmber}`}>Needs Fix</span>
                            <div style={{ fontSize: "0.75rem", color: "#b42318", marginTop: 4 }}>
                              {item.issues.join(" · ")}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 2. ORDERS & FULFILLMENT */}
        {activeTab === "orders" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>All Customer Orders ({filteredOrders.length})</h2>
              <div className={styles.toolbarRow}>
                <input
                  className={styles.input}
                  placeholder="Search order # or email…"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                <select
                  className={styles.select}
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PAID">Paid</option>
                  <option value="PROCESSING">Processing</option>
                  <option value="SHIPPED">Shipped</option>
                  <option value="DELIVERED">Delivered</option>
                  <option value="PARTIALLY_CANCELLED">Partially Cancelled</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="REFUNDED">Refunded</option>
                </select>
              </div>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Customer</th>
                    <th>Placed</th>
                    <th>Items</th>
                    <th>Grand Total</th>
                    <th>Status</th>
                    <th>Update Fulfillment</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedOrders.map((order) => {
                    const locked = ["CANCELLED", "REFUNDED", "PAYMENT_FAILED"].includes(
                      order.orderStatus.toUpperCase(),
                    );
                    const isExpanded = expandedOrderId === order.orderId;
                    return (
                      <tr key={order.orderId}>
                        <td>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() =>
                              setExpandedOrderId(isExpanded ? null : order.orderId)
                            }
                          >
                            {order.orderNumber} {isExpanded ? "▲" : "▼"}
                          </button>
                          {isExpanded && (
                            <div style={{ marginTop: 8, fontSize: "0.78rem", color: "#5c534a" }}>
                              {order.items.map((it) => (
                                <div key={it.orderItemId}>
                                  • {it.productNameSnapshot} ({it.colorSnapshot} / {it.sizeSnapshot}) ×{" "}
                                  {it.quantityOrdered}
                                  {it.quantityCancelled > 0 ? ` (${it.quantityCancelled} cancelled)` : ""}
                                </div>
                              ))}
                              {order.deliveryAddress && (
                                <div style={{ marginTop: 6 }}>
                                  <strong>Ship to:</strong> {order.deliveryAddress.fullName},{" "}
                                  {order.deliveryAddress.houseNo}, {order.deliveryAddress.area},{" "}
                                  {order.deliveryAddress.city} - {order.deliveryAddress.pincode}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td>{order.customerId}</td>
                        <td>{formatDate(order.placedAt)}</td>
                        <td>{order.items.reduce((s, i) => s + i.quantityOrdered, 0)}</td>
                        <td>
                          <strong>{formatINR(order.grandTotal)}</strong>
                          {order.discountTotal > 0 && (
                            <div style={{ fontSize: "0.72rem", color: "#067647" }}>
                              Saved {formatINR(order.discountTotal)}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`${styles.pill} ${
                              order.orderStatus === "DELIVERED" || order.orderStatus === "PAID"
                                ? styles.pillGreen
                                : order.orderStatus === "CANCELLED"
                                  ? styles.pillRed
                                  : styles.pillAmber
                            }`}
                          >
                            {order.orderStatus.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td>
                          {locked ? (
                            <span style={{ fontSize: "0.76rem", color: "#8c8276" }}>Closed</span>
                          ) : (
                            <select
                              className={styles.select}
                              value={order.orderStatus}
                              onChange={(e) =>
                                void handleOrderStatusChange(order.orderId, e.target.value)
                              }
                            >
                              <option value="PAID">Paid</option>
                              <option value="PROCESSING">Processing</option>
                              <option value="SHIPPED">Shipped</option>
                              <option value="FULFILLED">Fulfilled</option>
                              <option value="DELIVERED">Delivered</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={7}>No orders match your filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={ordersPage}
              size={ordersPageSize}
              totalElements={filteredOrders.length}
              totalPages={Math.ceil(filteredOrders.length / ordersPageSize)}
              onPageChange={setOrdersPage}
              onSizeChange={setOrdersPageSize}
            />
          </section>
        )}

        {/* 3. INVENTORY & STOCK */}
        {activeTab === "inventory" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>
                Live Variant Stock ({filteredInventory.length} SKUs)
              </h2>
              <div className={styles.toolbarRow}>
                <input
                  className={styles.input}
                  placeholder="Search SKU or colour…"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                />
                <select
                  className={styles.select}
                  value={invCatFilter}
                  onChange={(e) => setInvCatFilter(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  <option value="TSHIRTS">T-Shirts</option>
                  <option value="HOODIES">Hoodies</option>
                  <option value="POLOS">Polos</option>
                </select>
                <select
                  className={styles.select}
                  value={invStockFilter}
                  onChange={(e) => setInvStockFilter(e.target.value)}
                >
                  <option value="ALL">All Stock Levels</option>
                  <option value="LOW">Low Stock (≤ Reorder)</option>
                  <option value="OUT">Out of Stock (0)</option>
                </select>
              </div>
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product &amp; Style</th>
                    <th>Colour / Size</th>
                    <th>On Hand</th>
                    <th>Reserved</th>
                    <th>Sellable</th>
                    <th>Restock / Adjust</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedInventory.map((item) => {
                    const draft = adjustDrafts[item.variantId] ?? 10;
                    return (
                      <tr key={item.variantId}>
                        <td><code>{item.sku}</code></td>
                        <td>
                          <strong>{item.productName}</strong>
                          <div style={{ fontSize: "0.74rem", color: "#7c7267" }}>
                            {item.categoryName} · {item.styleName || "Standard"}
                          </div>
                        </td>
                        <td>
                          {item.colorName} · <strong>{item.sizeCode}</strong>
                        </td>
                        <td>{item.onHand}</td>
                        <td>{item.reserved}</td>
                        <td>
                          <span
                            className={`${styles.pill} ${
                              item.sellable === 0
                                ? styles.pillRed
                                : item.sellable <= item.reorderLevel
                                  ? styles.pillAmber
                                  : styles.pillGreen
                            }`}
                          >
                            {item.sellable}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                            <input
                              type="number"
                              className={styles.input}
                              style={{ width: 72 }}
                              value={draft}
                              onChange={(e) =>
                                setAdjustDrafts((prev) => ({
                                  ...prev,
                                  [item.variantId]: Number(e.target.value) || 0,
                                }))
                              }
                            />
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              onClick={() => void handleAdjustStock(item.variantId, item.sku, draft)}
                            >
                              Apply
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={invPage}
              size={invPageSize}
              totalElements={filteredInventory.length}
              totalPages={Math.ceil(filteredInventory.length / invPageSize)}
              onPageChange={setInvPage}
              onSizeChange={setInvPageSize}
              sizeOptions={[10, 20, 50, 100]}
            />
          </section>
        )}

        {/* 4. PRODUCTS & PRICING */}
        {activeTab === "products" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Products, Fabric Specs &amp; INR Pricing</h2>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Fabric Composition</th>
                    <th>INR Price</th>
                    <th>Flags</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {productsList.map((p) => {
                    const isEditing = editingProductId === p.productId;
                    return (
                      <tr key={p.productId}>
                        <td>
                          {isEditing ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              <input
                                className={styles.input}
                                value={prodDraft.productName}
                                onChange={(e) =>
                                  setProdDraft((prev) => ({ ...prev, productName: e.target.value }))
                                }
                              />
                              <textarea
                                className={styles.textarea}
                                rows={2}
                                value={prodDraft.description}
                                onChange={(e) =>
                                  setProdDraft((prev) => ({ ...prev, description: e.target.value }))
                                }
                              />
                            </div>
                          ) : (
                            <>
                              <strong>{p.productName}</strong>
                              <div style={{ fontSize: "0.75rem", color: "#7c7267" }}>
                                {p.description || "—"}
                              </div>
                            </>
                          )}
                        </td>
                        <td>{p.categoryName}</td>
                        <td>
                          {isEditing ? (
                            <input
                              className={styles.input}
                              value={prodDraft.fabricComposition}
                              onChange={(e) =>
                                setProdDraft((prev) => ({
                                  ...prev,
                                  fabricComposition: e.target.value,
                                }))
                              }
                            />
                          ) : (
                            p.fabricComposition || "—"
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              type="number"
                              className={styles.input}
                              style={{ width: 100 }}
                              value={prodDraft.activeInrPrice}
                              onChange={(e) =>
                                setProdDraft((prev) => ({
                                  ...prev,
                                  activeInrPrice: e.target.value,
                                }))
                              }
                            />
                          ) : (
                            <strong>{formatINR(p.activeInrPrice)}</strong>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.78rem" }}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={prodDraft.active}
                                  onChange={(e) =>
                                    setProdDraft((prev) => ({ ...prev, active: e.target.checked }))
                                  }
                                />{" "}
                                Active
                              </label>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={prodDraft.newArrival}
                                  onChange={(e) =>
                                    setProdDraft((prev) => ({
                                      ...prev,
                                      newArrival: e.target.checked,
                                    }))
                                  }
                                />{" "}
                                New Arrival
                              </label>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <span
                                className={`${styles.pill} ${
                                  p.active ? styles.pillGreen : styles.pillRed
                                }`}
                              >
                                {p.active ? "Active" : "Inactive"}
                              </span>
                              {p.newArrival && (
                                <span className={`${styles.pill} ${styles.pillBlue}`}>New</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                type="button"
                                className={styles.primaryBtn}
                                onClick={() => void handleSaveProduct(p.productId)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                onClick={() => setEditingProductId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => {
                                setEditingProductId(p.productId);
                                setProdDraft({
                                  productName: p.productName,
                                  fabricComposition: p.fabricComposition || "",
                                  description: p.description || "",
                                  activeInrPrice: p.activeInrPrice != null ? String(p.activeInrPrice) : "",
                                  newArrival: p.newArrival,
                                  active: p.active,
                                });
                              }}
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 5. STYLE MANAGEMENT */}
        {activeTab === "styles" && (
          <>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Add New Style</h2>
              </div>
              <form className={styles.formRow} onSubmit={handleCreateStyle}>
                <div className={styles.field}>
                  <label className={styles.label}>Style Code</label>
                  <input
                    className={styles.input}
                    placeholder="e.g. OVERSIZED"
                    value={newStyleCode}
                    onChange={(e) => setNewStyleCode(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Style Name</label>
                  <input
                    className={styles.input}
                    placeholder="e.g. Oversized Fit"
                    value={newStyleName}
                    onChange={(e) => setNewStyleName(e.target.value)}
                  />
                </div>
                <button type="submit" className={styles.primaryBtn}>
                  Create Style
                </button>
              </form>
            </section>

            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Master Styles</h2>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Mapped Products</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stylesList.map((st) => (
                      <tr key={st.styleId}>
                        <td>#{st.styleId}</td>
                        <td>
                          {editingStyleId === st.styleId ? (
                            <input
                              className={styles.input}
                              value={editStyleCode}
                              onChange={(e) => setEditStyleCode(e.target.value)}
                            />
                          ) : (
                            <code>{st.styleCode}</code>
                          )}
                        </td>
                        <td>
                          {editingStyleId === st.styleId ? (
                            <input
                              className={styles.input}
                              value={editStyleName}
                              onChange={(e) => setEditStyleName(e.target.value)}
                            />
                          ) : (
                            <strong>{st.styleName}</strong>
                          )}
                        </td>
                        <td>{st.mappedProductCount}</td>
                        <td>
                          <span
                            className={`${styles.pill} ${
                              st.active ? styles.pillGreen : styles.pillRed
                            }`}
                          >
                            {st.active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.5rem" }}>
                            {editingStyleId === st.styleId ? (
                              <>
                                <button
                                  type="button"
                                  className={styles.primaryBtn}
                                  onClick={() => void handleSaveEditStyle(st.styleId)}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  className={styles.secondaryBtn}
                                  onClick={() => setEditingStyleId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={styles.secondaryBtn}
                                  onClick={() => {
                                    setEditingStyleId(st.styleId);
                                    setEditStyleCode(st.styleCode);
                                    setEditStyleName(st.styleName);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className={styles.secondaryBtn}
                                  onClick={() => void handleToggleStyleStatus(st)}
                                >
                                  {st.active ? "Deactivate" : "Activate"}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* 6. PRODUCT-STYLE MAPPING */}
        {activeTab === "mapping" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Assign Styles to Product</h2>
              <select
                className={styles.select}
                value={selectedProductId ?? ""}
                onChange={(e) => setSelectedProductId(Number(e.target.value))}
              >
                {readinessList.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.productName} ({p.categoryName})
                  </option>
                ))}
              </select>
            </div>

            {productMapping ? (
              <>
                <div className={styles.mappingGrid}>
                  {productMapping.styles.map((ms) => {
                    const checked = selectedStyleIds.includes(ms.styleId);
                    return (
                      <label
                        key={ms.styleId}
                        className={`${styles.mappingTile} ${
                          checked ? styles.mappingTileActive : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedStyleIds((prev) =>
                                prev.includes(ms.styleId) ? prev : [...prev, ms.styleId],
                              );
                            } else {
                              setSelectedStyleIds((prev) =>
                                prev.filter((id) => id !== ms.styleId),
                              );
                            }
                          }}
                        />
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {ms.styleName} <code>({ms.styleCode})</code>
                          </div>
                          <div style={{ fontSize: "0.78rem", color: "#6b6258", marginTop: 4 }}>
                            {ms.inStockVariantCount} / {ms.activeVariantCount} variants in stock
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => void handleSaveProductMapping()}
                >
                  Save Product-Style Mapping
                </button>
              </>
            ) : (
              <p>Select a product to view its style mappings.</p>
            )}
          </section>
        )}

        {/* 7. COUPONS & DISCOUNTS */}
        {activeTab === "coupons" && (
          <>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Create Promotional Coupon</h2>
              </div>
              <form className={styles.formGrid} onSubmit={handleCreateCoupon}>
                <div className={styles.field}>
                  <label className={styles.label}>Coupon Code</label>
                  <input
                    className={styles.input}
                    placeholder="e.g. WELCOME15"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Promotion Name</label>
                  <input
                    className={styles.input}
                    placeholder="e.g. Welcome 15% Off"
                    value={promoName}
                    onChange={(e) => setPromoName(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Discount Type</label>
                  <select
                    className={styles.select}
                    value={couponType}
                    onChange={(e) =>
                      setCouponType(e.target.value as "PERCENTAGE" | "FIXED_AMOUNT")
                    }
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED_AMOUNT">Flat Amount (₹)</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>
                    {couponType === "PERCENTAGE" ? "Percent (%)" : "Amount (₹)"}
                  </label>
                  <input
                    type="number"
                    className={styles.input}
                    value={couponValue}
                    onChange={(e) => setCouponValue(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Min Subtotal (₹)</label>
                  <input
                    type="number"
                    className={styles.input}
                    value={couponMinSubtotal}
                    onChange={(e) => setCouponMinSubtotal(e.target.value)}
                  />
                </div>
                {couponType === "PERCENTAGE" && (
                  <div className={styles.field}>
                    <label className={styles.label}>Max Discount (₹)</label>
                    <input
                      type="number"
                      className={styles.input}
                      value={couponMaxDiscount}
                      onChange={(e) => setCouponMaxDiscount(e.target.value)}
                    />
                  </div>
                )}
                <button type="submit" className={styles.primaryBtn}>
                  Create Coupon
                </button>
              </form>
            </section>

            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>Active &amp; Past Coupons ({couponsList.length})</h2>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Promotion</th>
                      <th>Type &amp; Rule</th>
                      <th>Redemptions</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedCoupons.map((c) => (
                      <tr key={c.couponId}>
                        <td><code><strong>{c.couponCode}</strong></code></td>
                        <td>{c.promotionName}</td>
                        <td>
                          <div>{c.typeCode}</div>
                          <code style={{ fontSize: "0.74rem", color: "#6b6258" }}>
                            {c.benefitConfig}
                          </code>
                        </td>
                        <td>
                          {c.redemptionsUsed} / {c.maxRedemptions ?? "∞"}
                        </td>
                        <td>
                          <span
                            className={`${styles.pill} ${
                              c.active ? styles.pillGreen : styles.pillRed
                            }`}
                          >
                            {c.active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => void handleToggleCoupon(c)}
                          >
                            {c.active ? "Deactivate" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={couponsPage}
                size={couponsPageSize}
                totalElements={couponsList.length}
                totalPages={Math.ceil(couponsList.length / couponsPageSize)}
                onPageChange={setCouponsPage}
                onSizeChange={setCouponsPageSize}
              />
            </section>
          </>
        )}

        {/* 8. RETURNS & REFUNDS */}
        {activeTab === "returns" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Customer Return Requests</h2>
              <select
                className={styles.select}
                value={returnFilter}
                onChange={(e) => setReturnFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="REQUESTED">Requested</option>
                <option value="REFUNDED">Refunded</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>

            {filteredReturns.length === 0 ? (
              <p style={{ color: "#6b6258" }}>No return requests match this filter.</p>
            ) : (
              paginatedReturns.map((ret) => {
                const isOpen =
                  ret.returnStatus === "REQUESTED" || ret.returnStatus === "APPROVED";
                return (
                  <div key={ret.returnId} className={styles.returnCard}>
                    <div className={styles.returnHeader}>
                      <div>
                        <strong>{ret.returnNumber}</strong> · Order{" "}
                        <strong>{ret.orderNumber}</strong>
                        <div style={{ fontSize: "0.82rem", color: "#6b6258", marginTop: 2 }}>
                          Reason: {ret.reason}
                        </div>
                      </div>
                      <span
                        className={`${styles.pill} ${
                          ret.returnStatus === "REFUNDED"
                            ? styles.pillGreen
                            : ret.returnStatus === "REJECTED"
                              ? styles.pillRed
                              : styles.pillAmber
                        }`}
                      >
                        {ret.returnStatus}
                        {ret.totalRefundAmount > 0 ? ` · ${formatINR(ret.totalRefundAmount)}` : ""}
                      </span>
                    </div>

                    <div className={styles.inspectGrid}>
                      {ret.items.map((it) => {
                        const draft = inspectDrafts[it.returnItemId] || {
                          accepted: it.quantityRequested,
                          restockable: it.quantityRequested,
                          note: "",
                        };
                        return (
                          <div key={it.returnItemId} className={styles.inspectRow}>
                            <div>
                              <strong>{it.productNameSnapshot}</strong>
                              <div style={{ fontSize: "0.76rem", color: "#6b6258" }}>
                                {it.colorSnapshot} / {it.sizeSnapshot} · Requested:{" "}
                                {it.quantityRequested}
                              </div>
                            </div>
                            <label style={{ fontSize: "0.76rem" }}>
                              Accept Qty
                              <input
                                type="number"
                                className={styles.input}
                                style={{ width: "100%", marginTop: 2 }}
                                min={0}
                                max={it.quantityRequested}
                                disabled={!isOpen}
                                value={draft.accepted}
                                onChange={(e) =>
                                  setInspectDrafts((prev) => ({
                                    ...prev,
                                    [it.returnItemId]: {
                                      ...draft,
                                      accepted: Math.max(
                                        0,
                                        Math.min(it.quantityRequested, Number(e.target.value) || 0),
                                      ),
                                    },
                                  }))
                                }
                              />
                            </label>
                            <label style={{ fontSize: "0.76rem" }}>
                              Restock Qty
                              <input
                                type="number"
                                className={styles.input}
                                style={{ width: "100%", marginTop: 2 }}
                                min={0}
                                max={draft.accepted}
                                disabled={!isOpen}
                                value={draft.restockable}
                                onChange={(e) =>
                                  setInspectDrafts((prev) => ({
                                    ...prev,
                                    [it.returnItemId]: {
                                      ...draft,
                                      restockable: Math.max(
                                        0,
                                        Math.min(draft.accepted, Number(e.target.value) || 0),
                                      ),
                                    },
                                  }))
                                }
                              />
                            </label>
                            <label style={{ fontSize: "0.76rem" }}>
                              Inspection Note
                              <input
                                className={styles.input}
                                style={{ width: "100%", marginTop: 2 }}
                                disabled={!isOpen}
                                value={draft.note}
                                onChange={(e) =>
                                  setInspectDrafts((prev) => ({
                                    ...prev,
                                    [it.returnItemId]: { ...draft, note: e.target.value },
                                  }))
                                }
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>

                    {isOpen && (
                      <div style={{ marginTop: "0.85rem" }}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => void handleInspectReturn(ret)}
                        >
                          Approve Inspection, Restock &amp; Issue Refund
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <PaginationBar
              page={returnsPage}
              size={returnsPageSize}
              totalElements={filteredReturns.length}
              totalPages={Math.ceil(filteredReturns.length / returnsPageSize)}
              onPageChange={setReturnsPage}
              onSizeChange={setReturnsPageSize}
            />
          </section>
        )}

        {/* 9. CUSTOMERS DIRECTORY */}
        {activeTab === "customers" && (
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Registered Accounts ({filteredCustomers.length})</h2>
              <input
                type="search"
                className={styles.input}
                placeholder="Search name or email…"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                style={{ minWidth: 220 }}
              />
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Full Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Orders</th>
                    <th>Total Spend</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCustomers.map((u) => (
                    <tr key={u.userId}>
                      <td>#{u.userId}</td>
                      <td><strong>{u.fullName}</strong></td>
                      <td>{u.email}</td>
                      <td>
                        <span
                          className={`${styles.pill} ${
                            u.role === "ADMIN" ? styles.pillBlue : styles.pillAmber
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td>{u.orderCount ?? 0}</td>
                      <td>{formatINR(u.totalSpend)}</td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>
                        <span
                          className={`${styles.pill} ${
                            u.enabled ? styles.pillGreen : styles.pillRed
                          }`}
                        >
                          {u.enabled ? "Enabled" : "Disabled"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          disabled={u.email.toLowerCase() === auth.email.toLowerCase()}
                          onClick={() => void handleToggleCustomer(u)}
                        >
                          {u.enabled ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={customersPage}
              size={customersPageSize}
              totalElements={filteredCustomers.length}
              totalPages={Math.ceil(filteredCustomers.length / customersPageSize)}
              onPageChange={setCustomersPage}
              onSizeChange={setCustomersPageSize}
            />
          </section>
        )}
      </main>
    </div>
  );
}
