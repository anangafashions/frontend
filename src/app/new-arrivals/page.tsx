"use client";

import { useEffect, useMemo, useState } from "react";
import { ShoppingBag } from "lucide-react";
import AnangaHeader from "@/components/AnangaHeader";
import { addToCart, openBagDrawer } from "@/lib/cart";
import { trackEvent } from "@/lib/analytics";
import styles from "./page.module.css";

const PRODUCT_API_BASE_URL =
  process.env.NEXT_PUBLIC_PRODUCT_API_URL || "http://localhost:8082";

type NewArrival = {
  variantId: number;
  productId: number;
  productName: string;
  colorId: number;
  sizeId: number;
  sizeCode: string;
  createdAt: string;
  imageId: number;
  imageUrl: string;
};

type CategoryFilter = "ALL" | "TSHIRTS" | "HOODIES" | "POLOS";
type SortOption = "newest" | "price-asc" | "price-desc";

function categoryForProductId(productId: number): "TSHIRTS" | "HOODIES" | "POLOS" {
  if (productId === 2) return "POLOS";
  if (productId === 3) return "HOODIES";
  return "TSHIRTS";
}

function categoryLabel(code: "TSHIRTS" | "HOODIES" | "POLOS"): string {
  if (code === "HOODIES") return "HOODIES";
  if (code === "POLOS") return "POLOS";
  return "T-SHIRTS";
}

function showroomRouteForProductId(productId: number): string {
  if (productId === 2) return "/polos";
  if (productId === 3) return "/hoodies";
  return "/t-shirts";
}

function priceForProductId(productId: number): number {
  if (productId === 2) return 1499;
  if (productId === 3) return 2499;
  return 1299;
}

function formatINR(price: number): string {
  return `₹${price.toLocaleString("en-IN")}`;
}

export default function NewArrivalsPage() {
  const [arrivals, setArrivals] = useState<NewArrival[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("newest");

  useEffect(() => {
    const controller = new AbortController();

    async function loadNewArrivals() {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(
          `${PRODUCT_API_BASE_URL}/api/products/new-arrivals`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(`New Arrivals API returned HTTP ${response.status}`);
        }
        const data: NewArrival[] = await response.json();
        setArrivals(Array.isArray(data) ? data : []);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        console.error("Failed to load New Arrivals:", err);
        setError("New arrivals are temporarily unavailable. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadNewArrivals();
    return () => controller.abort();
  }, []);

  const counts = useMemo(() => {
    const c = { ALL: arrivals.length, TSHIRTS: 0, HOODIES: 0, POLOS: 0 };
    for (const item of arrivals) {
      c[categoryForProductId(item.productId)]++;
    }
    return c;
  }, [arrivals]);

  const displayedArrivals = useMemo(() => {
    const filtered =
      categoryFilter === "ALL"
        ? arrivals
        : arrivals.filter(
            (item) => categoryForProductId(item.productId) === categoryFilter,
          );

    const sorted = [...filtered];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => priceForProductId(a.productId) - priceForProductId(b.productId));
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => priceForProductId(b.productId) - priceForProductId(a.productId));
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
          b.variantId - a.variantId,
      );
    }
    return sorted;
  }, [arrivals, categoryFilter, sortBy]);

  return (
    <div className={styles.page}>
      <AnangaHeader />

      <main className={styles.container}>
        <section className={styles.banner}>
          <p className={styles.eyebrow}>JUST LANDED · THE SEASON EDIT</p>
          <h1 className={styles.title}>
            New <span className={styles.titleAccent}>Arrivals.</span>
          </h1>
          <p className={styles.subtitle}>
            Freshly crafted essentials across T-Shirts, Hoodies, and Polos — click any piece
            to inspect the exact colour in our interactive 360° Atelier Showroom.
          </p>
        </section>

        <div className={styles.toolbar}>
          <div className={styles.filterPills} role="tablist" aria-label="Filter by category">
            {(
              [
                ["ALL", `All (${counts.ALL})`],
                ["TSHIRTS", `T-Shirts (${counts.TSHIRTS})`],
                ["HOODIES", `Hoodies (${counts.HOODIES})`],
                ["POLOS", `Polos (${counts.POLOS})`],
              ] as [CategoryFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={categoryFilter === key}
                className={`${styles.filterPill} ${
                  categoryFilter === key ? styles.filterPillActive : ""
                }`}
                onClick={() => setCategoryFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={styles.sortWrap}>
            <select
              className={styles.sortSelect}
              aria-label="Sort new arrivals"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {loading && (
          <div className={styles.statusBox} role="status">
            Loading the latest ANANGA arrivals…
          </div>
        )}

        {!loading && error && (
          <div className={styles.statusBox} role="alert">
            {error}
          </div>
        )}

        {!loading && !error && displayedArrivals.length === 0 && (
          <div className={styles.statusBox}>
            No new arrivals found in this category right now.
          </div>
        )}

        {!loading && !error && displayedArrivals.length > 0 && (
          <>
            <section className={styles.grid} aria-label="New arrivals collection">
              {displayedArrivals.map((product) => {
                const catCode = categoryForProductId(product.productId);
                const catLabel = categoryLabel(catCode);
                const showroomBase = showroomRouteForProductId(product.productId);
                const unitPrice = priceForProductId(product.productId);
                const showroomUrl = `${showroomBase}?variantId=${product.variantId}&colorId=${product.colorId}&sizeCode=${encodeURIComponent(product.sizeCode)}&locked=1`;

                return (
                  <article
                    key={product.variantId}
                    className={styles.card}
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${product.productName} in 360° interactive showroom`}
                    onClick={() => {
                      trackEvent({
                        eventType: "PRODUCT_CLICK",
                        productId: product.productId,
                        categoryCode: catCode,
                        placement: "new_arrivals",
                      });
                      window.location.assign(showroomUrl);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        window.location.assign(showroomUrl);
                      }
                    }}
                  >
                    <div className={styles.imageBox}>
                      <img
                        src={product.imageUrl}
                        alt={`${product.productName} - ${catLabel}`}
                        loading="lazy"
                      />
                      <span className={styles.newBadge}>NEW</span>
                      <span className={styles.badge360}>360°</span>
                      <button
                        type="button"
                        className={styles.quickAddBtn}
                        title="Add to Bag"
                        aria-label={`Add ${product.productName} size ${product.sizeCode} to bag`}
                        onClick={(event) => {
                          event.stopPropagation();
                          addToCart({
                            variantId: product.variantId,
                            productId: product.productId,
                            productName: product.productName,
                            colorId: product.colorId,
                            categoryCode: catLabel,
                            sizeId: product.sizeId,
                            sizeCode: product.sizeCode,
                            imageId: product.imageId,
                            imageUrl: product.imageUrl,
                            unitPrice,
                          });
                          openBagDrawer();
                        }}
                      >
                        <ShoppingBag size={17} strokeWidth={2} />
                      </button>
                    </div>

                    <div className={styles.cardInfo}>
                      <span className={styles.cardCategory}>{catLabel}</span>
                      <h2 className={styles.cardName}>{product.productName}</h2>
                      <p className={styles.cardMeta}>Size {product.sizeCode}</p>
                      <span className={styles.cardPrice}>{formatINR(unitPrice)}</span>
                    </div>
                  </article>
                );
              })}
            </section>

            <div className={styles.footerNote}>
              <span>
                SHOWING {displayedArrivals.length} OF {arrivals.length} NEW ARRIVALS
              </span>
              <span>CLICK ANY PIECE FOR 360° ATELIER VIEW</span>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
