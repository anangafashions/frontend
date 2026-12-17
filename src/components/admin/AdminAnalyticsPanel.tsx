"use client";

import { useEffect, useState } from "react";
import { getStoredAdminAuth, refreshAdminAuthSession } from "@/lib/auth";
import styles from "@/app/admin/page.module.css";

const ADMIN_API_BASE =
  process.env.NEXT_PUBLIC_ADMIN_API_BASE_URL || "http://localhost:8084";

type ReportKey =
  | "geographicAnalytics"
  | "websiteTraffic"
  | "categoryPerformance"
  | "productRevenue"
  | "bestSellers"
  | "productViews"
  | "productClicks"
  | "conversionFunnel"
  | "cartAbandonment"
  | "customerAnalytics";

type AnalyticsPayload = {
  fromDate: string;
  toDate: string;
  timezone: string;
  currency: string;
  freshness: string;
  kpis: {
    uniqueVisitors: number;
    totalSessions: number;
    productViews: number;
    productClicks: number;
    ordersCreated: number;
    ordersPaid: number;
    grossRevenueInr: number;
    netRevenueInr: number;
    purchasingCustomers: number;
    conversionRatePct: number;
  };
  reports: {
    websiteTraffic: {
      date: string;
      uniqueVisitors: number;
      sessions: number;
      newSessions: number;
      returningSessions: number;
    }[];
    productViews: {
      productId: number;
      productName: string;
      categoryName: string;
      views: number;
      uniqueViewers: number;
    }[];
    productClicks: {
      productId: number;
      productName: string;
      categoryName: string;
      clicks: number;
      views: number;
      clickThroughPct: number;
    }[];
    productRevenue: {
      productId: number;
      productName: string;
      categoryName: string;
      unitsSold: number;
      grossRevenueInr: number;
      netRevenueInr: number;
    }[];
    bestSellers: {
      productId: number;
      productName: string;
      categoryName: string;
      unitsSold: number;
      grossRevenueInr: number;
      netRevenueInr: number;
    }[];
    conversionFunnel: {
      sessions: number;
      productViewSessions: number;
      addToCartSessions: number;
      checkoutStartedSessions: number;
      paidOrders: number;
      sessionToOrderPct: number;
    };
    cartAbandonment: {
      cartSessions: number;
      convertedSessions: number;
      abandonedCarts: number;
      abandonmentRatePct: number;
    };
    customerAnalytics: {
      activeBuyers: number;
      newBuyers: number;
      returningBuyers: number;
      repeatRatePct: number;
      averageOrderValueInr: number;
    };
    categoryPerformance: {
      categoryCode: string;
      categoryName: string;
      views: number;
      clicks: number;
      unitsSold: number;
      netRevenueInr: number;
    }[];
    geographicAnalytics: {
      city: string;
      state: string;
      country: string;
      visitors: number;
      sessions: number;
      orders: number;
      revenueInr: number;
    }[];
  };
};

const REPORT_TABS: { key: ReportKey; label: string }[] = [
  { key: "geographicAnalytics", label: "Geographic / Locations" },
  { key: "websiteTraffic", label: "Website Traffic" },
  { key: "categoryPerformance", label: "Category Performance" },
  { key: "productRevenue", label: "Product Revenue" },
  { key: "bestSellers", label: "Best Sellers" },
  { key: "productViews", label: "Product Views" },
  { key: "productClicks", label: "Product Clicks & CTR" },
  { key: "conversionFunnel", label: "Conversion Funnel" },
  { key: "cartAbandonment", label: "Cart Abandonment" },
  { key: "customerAnalytics", label: "Customer Analytics" },
];

function formatINR(value: number | null | undefined): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export default function AdminAnalyticsPanel() {
  const [rangePreset, setRangePreset] = useState<"7" | "30" | "90" | "365">("30");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [activeReport, setActiveReport] = useState<ReportKey>("geographicAnalytics");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function authedGet(path: string): Promise<Response> {
    const current = getStoredAdminAuth();
    if (!current) throw new Error("Admin session expired.");
    const call = (token: string) =>
      fetch(`${ADMIN_API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    let res = await call(current.accessToken);
    if (res.status === 401) {
      const refreshed = await refreshAdminAuthSession();
      if (refreshed) {
        res = await call(refreshed.accessToken);
      }
    }
    return res;
  }

  async function loadAnalytics() {
    setLoading(true);
    setError(null);
    try {
      const to = isoDateDaysAgo(0);
      const from = isoDateDaysAgo(Number(rangePreset) - 1);
      const qs = new URLSearchParams({ from, to, categoryCode: categoryFilter });
      const res = await authedGet(`/api/admin/analytics/dashboard?${qs.toString()}`);
      if (!res.ok) {
        throw new Error(`Analytics API returned ${res.status}. Restart admin-service (8084) if just updated.`);
      }
      setData((await res.json()) as AnalyticsPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }

  async function handleExportCsv() {
    try {
      const to = isoDateDaysAgo(0);
      const from = isoDateDaysAgo(Number(rangePreset) - 1);
      const qs = new URLSearchParams({
        report: activeReport,
        from,
        to,
        categoryCode: categoryFilter,
      });
      const res = await authedGet(`/api/admin/analytics/export?${qs.toString()}`);
      if (!res.ok) throw new Error("CSV export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ananga-${activeReport}-${from}-to-${to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to export CSV.");
    }
  }

  useEffect(() => {
    void loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangePreset, categoryFilter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Filter & Freshness Bar */}
      <section className={styles.card}>
        <div
          className={styles.cardHeader}
          style={{ flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}
        >
          <div>
            <h2 className={styles.cardTitle}>Business Analytics &amp; Reports</h2>
            <p style={{ fontSize: "0.8rem", color: "#5e6a65", marginTop: 4 }}>
              {data
                ? `${data.fromDate} → ${data.toDate} · ${data.timezone} · ${data.currency} · ${data.freshness}`
                : "Asia/Kolkata · INR · Real-time"}
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <select
              className={styles.input}
              value={rangePreset}
              onChange={(e) => setRangePreset(e.target.value as "7" | "30" | "90" | "365")}
              aria-label="Date range"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
            </select>
            <select
              className={styles.input}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Category filter"
            >
              <option value="ALL">All Categories</option>
              <option value="TSHIRT">T-Shirts</option>
              <option value="HOODIE">Hoodies</option>
              <option value="POLO">Polo T-Shirts</option>
            </select>
            <button type="button" className={styles.secondaryBtn} onClick={() => void loadAnalytics()}>
              {loading ? "Loading…" : "Refresh"}
            </button>
            <button type="button" className={styles.primaryBtn} onClick={() => void handleExportCsv()}>
              Export CSV
            </button>
          </div>
        </div>

        {error && (
          <div className={`${styles.feedback} ${styles.feedbackError}`} style={{ marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        {/* 6 Live KPI Cards (§5) */}
        {data && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
              gap: "0.85rem",
              marginTop: "0.5rem",
            }}
          >
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Website Visitors</div>
              <div className={styles.kpiValue}>{data.kpis.uniqueVisitors}</div>
              <div className={styles.kpiSub}>{data.kpis.totalSessions} total sessions</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Product Views</div>
              <div className={styles.kpiValue}>{data.kpis.productViews}</div>
              <div className={styles.kpiSub}>360° showroom views</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Product Clicks</div>
              <div className={styles.kpiValue}>{data.kpis.productClicks}</div>
              <div className={styles.kpiSub}>Card &amp; link clicks</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Orders</div>
              <div className={styles.kpiValue}>{data.kpis.ordersPaid}</div>
              <div className={styles.kpiSub}>{data.kpis.ordersCreated} created · paid reconciled</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Net Revenue</div>
              <div className={styles.kpiValue}>{formatINR(data.kpis.netRevenueInr)}</div>
              <div className={styles.kpiSub}>Gross {formatINR(data.kpis.grossRevenueInr)}</div>
            </div>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Conversion Rate</div>
              <div className={styles.kpiValue}>{data.kpis.conversionRatePct}%</div>
              <div className={styles.kpiSub}>{data.kpis.purchasingCustomers} purchasing visitors</div>
            </div>
          </div>
        )}
      </section>

      {/* Report Selector + Table/Metrics */}
      {data && (
        <section className={styles.card}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "1rem" }}>
            {REPORT_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveReport(t.key)}
                className={activeReport === t.key ? styles.primaryBtn : styles.secondaryBtn}
                style={{ fontSize: "0.78rem", padding: "0.45rem 0.8rem" }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeReport === "geographicAnalytics" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>City</th>
                    <th>State</th>
                    <th>Country</th>
                    <th>Visitors</th>
                    <th>Sessions</th>
                    <th>Orders</th>
                    <th>Revenue (INR)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.geographicAnalytics.length === 0 ? (
                    <tr><td colSpan={7}>No location data recorded in this period yet.</td></tr>
                  ) : (
                    data.reports.geographicAnalytics.map((row, idx) => (
                      <tr key={`${row.city}-${row.state}-${idx}`}>
                        <td><strong>{row.city}</strong></td>
                        <td>{row.state}</td>
                        <td>{row.country}</td>
                        <td>{row.visitors}</td>
                        <td>{row.sessions}</td>
                        <td>{row.orders}</td>
                        <td><strong>{formatINR(row.revenueInr)}</strong></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === "websiteTraffic" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Date (IST)</th>
                    <th>Unique Visitors</th>
                    <th>Sessions</th>
                    <th>New Sessions</th>
                    <th>Returning Sessions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.websiteTraffic.length === 0 ? (
                    <tr><td colSpan={5}>No storefront visits recorded yet. Browse localhost:3000 to generate live traffic.</td></tr>
                  ) : (
                    data.reports.websiteTraffic.map((row) => (
                      <tr key={row.date}>
                        <td><strong>{row.date}</strong></td>
                        <td>{row.uniqueVisitors}</td>
                        <td>{row.sessions}</td>
                        <td>{row.newSessions}</td>
                        <td>{row.returningSessions}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === "categoryPerformance" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Views</th>
                    <th>Clicks</th>
                    <th>Units Sold</th>
                    <th>Net Revenue (INR)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.categoryPerformance.map((row) => (
                    <tr key={row.categoryCode}>
                      <td><strong>{row.categoryName}</strong></td>
                      <td>{row.views}</td>
                      <td>{row.clicks}</td>
                      <td>{row.unitsSold}</td>
                      <td><strong>{formatINR(row.netRevenueInr)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(activeReport === "productRevenue" || activeReport === "bestSellers") && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Units Sold</th>
                    <th>Gross Revenue</th>
                    <th>Net Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {(activeReport === "bestSellers"
                    ? data.reports.bestSellers
                    : data.reports.productRevenue
                  ).map((row, idx) => (
                    <tr key={row.productId}>
                      <td>#{idx + 1}</td>
                      <td><strong>{row.productName}</strong></td>
                      <td>{row.categoryName}</td>
                      <td>{row.unitsSold}</td>
                      <td>{formatINR(row.grossRevenueInr)}</td>
                      <td><strong>{formatINR(row.netRevenueInr)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === "productViews" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Total Views</th>
                    <th>Unique Viewers</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.productViews.map((row) => (
                    <tr key={row.productId}>
                      <td><strong>{row.productName}</strong></td>
                      <td>{row.categoryName}</td>
                      <td>{row.views}</td>
                      <td>{row.uniqueViewers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === "productClicks" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Clicks</th>
                    <th>Showroom Views</th>
                    <th>Click / View Ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.productClicks.map((row) => (
                    <tr key={row.productId}>
                      <td><strong>{row.productName}</strong></td>
                      <td>{row.categoryName}</td>
                      <td>{row.clicks}</td>
                      <td>{row.views}</td>
                      <td>{row.clickThroughPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === "conversionFunnel" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.85rem" }}>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>1. Sessions</div>
                <div className={styles.kpiValue}>{data.reports.conversionFunnel.sessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>2. Product Views</div>
                <div className={styles.kpiValue}>{data.reports.conversionFunnel.productViewSessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>3. Add to Cart</div>
                <div className={styles.kpiValue}>{data.reports.conversionFunnel.addToCartSessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>4. Checkout Started</div>
                <div className={styles.kpiValue}>{data.reports.conversionFunnel.checkoutStartedSessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>5. Paid Orders</div>
                <div className={styles.kpiValue}>{data.reports.conversionFunnel.paidOrders}</div>
                <div className={styles.kpiSub}>{data.reports.conversionFunnel.sessionToOrderPct}% session conversion</div>
              </div>
            </div>
          )}

          {activeReport === "cartAbandonment" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.85rem" }}>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Cart / Checkout Sessions</div>
                <div className={styles.kpiValue}>{data.reports.cartAbandonment.cartSessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Converted Sessions</div>
                <div className={styles.kpiValue}>{data.reports.cartAbandonment.convertedSessions}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Abandoned Carts</div>
                <div className={styles.kpiValue}>{data.reports.cartAbandonment.abandonedCarts}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Abandonment Rate</div>
                <div className={styles.kpiValue}>{data.reports.cartAbandonment.abandonmentRatePct}%</div>
              </div>
            </div>
          )}

          {activeReport === "customerAnalytics" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.85rem" }}>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Active Buyers</div>
                <div className={styles.kpiValue}>{data.reports.customerAnalytics.activeBuyers}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>New Buyers</div>
                <div className={styles.kpiValue}>{data.reports.customerAnalytics.newBuyers}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Returning Buyers</div>
                <div className={styles.kpiValue}>{data.reports.customerAnalytics.returningBuyers}</div>
                <div className={styles.kpiSub}>{data.reports.customerAnalytics.repeatRatePct}% repeat rate</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Average Order Value</div>
                <div className={styles.kpiValue}>{formatINR(data.reports.customerAnalytics.averageOrderValueInr)}</div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
