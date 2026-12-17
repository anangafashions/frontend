
"use client";

import { useEffect, useState } from "react";
import styles from "./page.module.css";
import AnangaHeader from "@/components/AnangaHeader";
import { addToCart } from "@/lib/cart";
import { ShoppingBag, Plus } from "lucide-react";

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

const PRODUCT_API_BASE_URL =
  process.env.NEXT_PUBLIC_PRODUCT_API_URL || "http://localhost:8082";

const arrivals = [
  { name: "Essential Hoodie", price: 1499, category: "HOODIES", color: "#171717", image: "photo-1556821840-3a63f95609a7" },
  { name: "Classic Crew Neck", price: 799, category: "T-SHIRTS", color: "#eee9e2", image: "photo-1521572163474-6864f9cf17ab" },
  { name: "Oversized Tee", price: 999, category: "T-SHIRTS", color: "#c9dfe8", image: "photo-1503341504253-dff4815485f1" },
  { name: "Signature Polo", price: 1199, category: "POLOS", color: "#17253c", image: "/images/signature-polo.jpg" },
  { name: "Street Hoodie", price: 1599, category: "HOODIES", color: "#c65b40", image: "photo-1556821840-3a63f95609a7" },
  { name: "Everyday Tee", price: 699, category: "T-SHIRTS", color: "#272727", image: "photo-1521572163474-6864f9cf17ab" },
];



const categoryMetadata = [
  {
    categoryCode: "HOODIES",
    name: "Hoodies",
    subtitle: "Stay cozy. Stay you.",
    color: "#f5c4b7",
  },
  {
    categoryCode: "TSHIRTS",
    name: "T-Shirts",
    subtitle: "Everyday essentials.",
    color: "#f6d9aa",
  },
  {
    categoryCode: "POLOS",
    name: "Polos",
    subtitle: "Smart casual, always.",
    color: "#c7d8f0",
  },
];

type CategoryHighlight = {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  productId: number;
  productName: string;
  slug: string;
  imageId: number;
  colorId: number;
  colorName: string;
  variantId: number | null;
  imageScope: string;
  imageUrl: string;
};


// function photo(id: string, width = 700) {
//   return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
// }

function photo(id: string, width = 700) {
  if (id.startsWith("/")) {
    return id;
  }

  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
}



export default function Home() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [newArrivals, setNewArrivals] = useState<NewArrival[]>([]);
  const [loadingArrivals, setLoadingArrivals] = useState(true);
  const [arrivalError, setArrivalError] = useState("");
  const [categoryHighlights, setCategoryHighlights] = useState<CategoryHighlight[]>([]);
  const [loadingCategoryHighlights, setLoadingCategoryHighlights] = useState(true);
  const [categoryHighlightError, setCategoryHighlightError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadNewArrivals() {
      try {
        setLoadingArrivals(true);
        setArrivalError("");

        const response = await fetch(
          `${PRODUCT_API_BASE_URL}/api/products/new-arrivals`,
          { signal: controller.signal, cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error(`New Arrivals API returned ${response.status}`);
        }

        const data: NewArrival[] = await response.json();
        setNewArrivals(Array.isArray(data) ? data : []);
        setActiveSlide(0);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Failed to load ANANGA New Arrivals:", error);
        setArrivalError("New arrivals are temporarily unavailable. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoadingArrivals(false);
        }
      }
    }

    loadNewArrivals();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategoryHighlights() {
      try {
        setLoadingCategoryHighlights(true);
        setCategoryHighlightError("");

        const response = await fetch(
          `${PRODUCT_API_BASE_URL}/api/products/category-highlights`,
          { signal: controller.signal, cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error(`Category highlights API returned ${response.status}`);
        }

        const data: CategoryHighlight[] = await response.json();
        setCategoryHighlights(Array.isArray(data) ? data : []);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Failed to load ANANGA category highlights:", error);
        setCategoryHighlightError("Category images are temporarily unavailable.");
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCategoryHighlights(false);
        }
      }
    }

    loadCategoryHighlights();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (isCarouselPaused || newArrivals.length <= 4) return;

    const intervalId = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % newArrivals.length);
    }, 2000);

    return () => window.clearInterval(intervalId);
  }, [isCarouselPaused, newArrivals.length]);

  const visibleArrivals = Array.from(
    { length: Math.min(4, newArrivals.length) },
    (_, index) => newArrivals[(activeSlide + index) % newArrivals.length]
  );

  const categories = categoryMetadata.map((metadata) => ({
    ...metadata,
    highlight: categoryHighlights.find(
      (highlight) => highlight.categoryCode === metadata.categoryCode
    ),
  }));

  const filteredProducts =
    categoryFilter === "ALL"
      ? arrivals.slice(0, 4)
      : arrivals.filter((product) => product.category === categoryFilter);

  return (
    <main className={styles.site}>
      <div className={styles.announcement}>
        FRESH FITS. FRESH ENERGY. &nbsp; <strong>DISCOVER THE NEW DROP →</strong>
      </div>

      <AnangaHeader />

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>THE NEW MENSWEAR EDIT</span>
          <h1>EVERYDAY<br />STYLE.<br /><span>STRONGER YOU.</span></h1>
          <p>Premium men&apos;s essentials for every version of you.</p>
          <a href="#featured" className={styles.primaryButton}>SHOP THE COLLECTION <span>↗</span></a>
          <div className={styles.heroNote}>MADE FOR YOUR EVERYDAY</div>
        </div>
        <div className={styles.heroImage} role="img" aria-label="Men's streetwear campaign">
          <img src={photo("photo-1556821840-3a63f95609a7", 1200)} alt="Men's hoodie fashion" />
          <div className={styles.heroSticker}>YOUR<br />STYLE.<br /><b>YOUR<br />RULES.</b></div>
          <span className={styles.heroIndex}>01 / 03</span>
        </div>
        <div className={styles.heroSideText}>ANANGA · MENSWEAR · EST. 2026</div>
      </section>

      <section id="new-arrivals" className={styles.section}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>JUST LANDED</span>
            <h2>NEW <span>ARRIVALS.</span></h2>
            <p>The latest looks. First dibs are yours.</p>
          </div>

          {!loadingArrivals && !arrivalError && newArrivals.length > 4 && (
            <div className={styles.carouselControls}>
              <button
                onClick={() =>
                  setActiveSlide((current) =>
                    (current + newArrivals.length - 1) % newArrivals.length
                  )
                }
                aria-label="Previous arrivals"
              >
                ←
              </button>
              <span>
                {String(activeSlide + 1).padStart(2, "0")}
                <i> / {String(newArrivals.length).padStart(2, "0")}</i>
              </span>
              <button
                onClick={() =>
                  setActiveSlide((current) => (current + 1) % newArrivals.length)
                }
                aria-label="Next arrivals"
              >
                →
              </button>
            </div>
          )}
        </div>

        {loadingArrivals && (
          <p role="status">Loading the latest collection...</p>
        )}

        {!loadingArrivals && arrivalError && (
          <p role="alert">{arrivalError}</p>
        )}

        {!loadingArrivals && !arrivalError && newArrivals.length === 0 && (
          <p>No new arrivals available right now.</p>
        )}

        {!loadingArrivals && !arrivalError && newArrivals.length > 0 && (
          <>
            <div
              className={styles.arrivalGrid}
              onMouseEnter={() => setIsCarouselPaused(true)}
              onMouseLeave={() => setIsCarouselPaused(false)}
              onFocusCapture={() => setIsCarouselPaused(true)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsCarouselPaused(false);
                }
              }}
            >
              {visibleArrivals.map((product) => {
                const category =
                  product.productId === 1
                    ? "T-SHIRTS"
                    : product.productId === 2
                    ? "POLOS"
                    : product.productId === 3
                    ? "HOODIES"
                    : "COLLECTION";

                return (
                  <article className={styles.productCard} key={product.variantId}>
                    <div className={styles.productImage}>
                      <img
                        src={product.imageUrl}
                        alt={`${product.productName} - ${category}`}
                        loading="lazy"
                      />
                      <span className={styles.newBadge}>NEW DROP</span>
                      <button
                        type="button"
                        className={styles.arrivalAddButton}
                        aria-label={`Add ${product.productName}, size ${product.sizeCode}, to bag`}
                        title="Add to Bag"
                        onClick={() => {
                          try {
                            addToCart({
                              variantId: product.variantId,
                              productId: product.productId,
                              productName: product.productName,
                              colorId: product.colorId,
                              sizeId: product.sizeId,
                              sizeCode: product.sizeCode,
                              imageId: product.imageId,
                              imageUrl: product.imageUrl,
                            });
                          } catch (error) {
                            console.error("Unable to add variant to cart:", error);
                            window.alert("Unable to add this item to your cart. Please try again.");
                          }
                        }}
                      >
                        <ShoppingBag size={19} strokeWidth={1.8} />
                        <Plus size={11} strokeWidth={2.8} className={styles.addBagPlus} />
                      </button>
                    </div>

                    <div className={styles.productInfo}>
                      <div>
                        <span className={styles.productCategory}>{category}</span>
                        <h3>{product.productName}</h3>
                      </div>
                      <strong>Size {product.sizeCode}</strong>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className={styles.carouselFooter}>
              <span>
                SHOWING {visibleArrivals.length} OF {newArrivals.length} ARRIVALS
              </span>
              <a href="#featured">VIEW FEATURED COLLECTION ↗</a>
            </div>
          </>
        )}
      </section>

      <section id="categories" className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>FIND YOUR FIT</span><h2>SHOP BY <span>CATEGORY.</span></h2></div>
          <p>Good clothes. Great days.</p>
        </div>
        {loadingCategoryHighlights && (
          <p role="status">Loading category collections...</p>
        )}

        {!loadingCategoryHighlights && categoryHighlightError && (
          <p role="alert">{categoryHighlightError}</p>
        )}

        {!loadingCategoryHighlights && !categoryHighlightError && (
          <div className={styles.categoryGrid}>
            {categories.map((category, index) => (
              <a
                className={styles.categoryCard}
                href="#featured"
                key={category.categoryCode}
                style={{ backgroundColor: category.color }}
              >
                {category.highlight?.imageUrl ? (
                  <img
                    src={category.highlight.imageUrl}
                    alt={`${category.name} - ${category.highlight.colorName}`}
                    loading="lazy"
                  />
                ) : (
                  <div
                    role="img"
                    aria-label={`${category.name} image unavailable`}
                    style={{ position: "absolute", inset: 0, backgroundColor: category.color }}
                  />
                )}
                <span className={styles.categoryNumber}>0{index + 1} / COLLECTION</span>
                <div className={styles.categoryCopy}>
                  <h3>{category.name}</h3>
                  <p>{category.subtitle}</p>
                  {category.highlight?.colorName && (
                    <p>{category.highlight.colorName}</p>
                  )}
                  <span className={styles.categoryArrow}>↗</span>
                </div>
              </a>
            ))}
          </div>
        )}
        <div className={styles.subcategories}>
          <span>EXPLORE T-SHIRTS</span>
          <button onClick={() => { setCategoryFilter("T-SHIRTS"); document.getElementById("featured")?.scrollIntoView({ behavior: "smooth" }); }}>CREW NECK ↗</button>
          <button onClick={() => { setCategoryFilter("T-SHIRTS"); document.getElementById("featured")?.scrollIntoView({ behavior: "smooth" }); }}>NORMAL FIT ↗</button>
        </div>
      </section>

      <section id="featured" className={styles.section}>
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>THE ANANGA EDIT</span><h2>FEATURED <span>COLLECTION.</span></h2></div>
          <div className={styles.filterButtons}>
            {["ALL", "HOODIES", "T-SHIRTS", "POLOS"].map((filter) => (
              <button className={categoryFilter === filter ? styles.activeFilter : ""} key={filter} onClick={() => setCategoryFilter(filter)}>{filter}</button>
            ))}
          </div>
        </div>
        <div className={styles.featuredGrid}>
          {filteredProducts.map((product) => (
            <article className={styles.productCard} key={product.name}>
              <div className={styles.productImage}>
                <img src={photo(product.image, 600)} alt={product.name} />
                <button className={styles.heart} aria-label={`Save ${product.name}`}>♡</button>
              </div>
              <div className={styles.productInfo}>
                <div><span className={styles.productCategory}>{product.category}</span><h3>{product.name}</h3></div>
                <strong>₹{product.price.toLocaleString("en-IN")}</strong>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.promoBanner}>
        <div><span className={styles.eyebrow}>THE COMFORT CLUB</span><h2>COMFORT MEETS<br /><span>CONFIDENCE.</span></h2><p>Everyday essentials. Extraordinary energy.</p><a href="#featured" className={styles.primaryButton}>EXPLORE THE DROP ↗</a></div>
        <img src={photo("photo-1503341504253-dff4815485f1", 900)} alt="Men's everyday fashion" />
        <span className={styles.promoMark}>A<br />BETTER<br /><b>BASIC.</b></span>
      </section>

      <section className={styles.trustStrip}>
        <div><span>✳</span><h3>QUALITY FIRST</h3><p>Comfort in every detail.</p></div>
        <div><span>↺</span><h3>EASY RETURNS</h3><p>Hassle-free shopping.</p></div>
        <div><span>▣</span><h3>SECURE PAYMENTS</h3><p>Checkout with confidence.</p></div>
        <div><span>♧</span><h3>FREE SHIPPING</h3><p>On eligible orders.</p></div>
      </section>

      <footer className={styles.footer}>
        <a href="#" className={styles.logo}>ANANGA<span>®</span></a>
        <p>MADE FOR YOUR EVERYDAY. BUILT FOR YOUR STYLE.</p>
        <span>© 2026 ANANGA. ALL RIGHTS RESERVED.</span>
      </footer>
    </main>
  );
}
