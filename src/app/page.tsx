
"use client";

import { useEffect, useState } from "react";
import styles from "./page.module.css";
import AnangaHeader from "@/components/AnangaHeader";
import { addToCart, openBagDrawer } from "@/lib/cart";
import { trackEvent } from "@/lib/analytics";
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



export default function Home() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [newArrivals, setNewArrivals] = useState<NewArrival[]>([]);
  const [loadingArrivals, setLoadingArrivals] = useState(true);
  const [arrivalError, setArrivalError] = useState("");
  const [categoryHighlights, setCategoryHighlights] = useState<CategoryHighlight[]>([]);
  const [loadingCategoryHighlights, setLoadingCategoryHighlights] = useState(true);
  const [categoryHighlightError, setCategoryHighlightError] = useState("");
  const [activeHangerIndex, setActiveHangerIndex] = useState(1);
  const [footerLogoUrl, setFooterLogoUrl] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadFooterLogo() {
      try {
        const response = await fetch(
          `${PRODUCT_API_BASE_URL}/api/products/brand-logo-url`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!response.ok) throw new Error(`Brand logo API returned ${response.status}`);
        const data: { imageUrl?: string } = await response.json();
        if (data.imageUrl) setFooterLogoUrl(data.imageUrl);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Failed to load ANANGA footer logo:", error);
      }
    }

    loadFooterLogo();
    return () => controller.abort();
  }, []);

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



  return (
    <main className={styles.site}>
      <div className={styles.announcement} hidden>
        FRESH FITS. FRESH ENERGY. &nbsp; <strong>DISCOVER THE NEW DROP →</strong>
      </div>

      <AnangaHeader />

      <section id="categories" className={styles.hangerShowcase} aria-label="Shop ANANGA categories">
        <div className={styles.showcaseBrand}>
          <span className={styles.showcaseWordmark}>SHOP BY CATEGORY</span>
          <span className={styles.showcaseTagline}>SELECT A GARMENT TO EXPLORE IN 360°</span>
        </div>

        <div className={styles.hangerContent}>
          <div className={styles.hangerCopy}>
            <span className={styles.hangerEyebrow}>THE ANANGA EDIT</span>
            <h1>EVERYDAY<br />ESSENTIALS<br /><span>ELEVATED.</span></h1>
            <p>Premium comfort, modern fits and timeless styles for the contemporary man.</p>
            <button
              type="button"
              className={styles.hangerExploreButton}
              onClick={() => {
                const selectedCategory = categories[activeHangerIndex];
                const route =
                  selectedCategory?.categoryCode === "HOODIES"
                    ? "/hoodies"
                    : selectedCategory?.categoryCode === "TSHIRTS"
                    ? "/t-shirts"
                    : "/polos";
                window.location.assign(route);
              }}
            >
              EXPLORE NOW <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className={styles.hangerDisplay}>
            <div className={styles.hangerRail} aria-hidden="true"><span /></div>

            {loadingCategoryHighlights && (
              <p className={styles.showcaseStatus} role="status">Loading ANANGA products...</p>
            )}
            {!loadingCategoryHighlights && categoryHighlightError && (
              <p className={styles.showcaseStatus} role="alert">{categoryHighlightError}</p>
            )}
            {!loadingCategoryHighlights && !categoryHighlightError && (
              <>
                <button
                  type="button"
                  className={`${styles.hangerNav} ${styles.hangerNavPrevious}`}
                  aria-label="Previous category"
                  onClick={() => setActiveHangerIndex((current) => (current + categories.length - 1) % categories.length)}
                >‹</button>

                <div className={styles.hangerStage}>
                  {categories.map((category, index) => {
                    const categoryRoute =
                      category.categoryCode === "HOODIES"
                        ? "/hoodies"
                        : category.categoryCode === "TSHIRTS"
                        ? "/t-shirts"
                        : "/polos";

                    return (
                      <button
                        type="button"
                        key={category.categoryCode}
                        className={`${styles.hangerGarment} ${index === activeHangerIndex ? styles.hangerGarmentActive : ""}`}
                        onClick={() => {
                          setActiveHangerIndex(index);
                          const prodId =
                            category.categoryCode === "TSHIRTS"
                              ? 1
                              : category.categoryCode === "POLOS"
                              ? 2
                              : 3;
                          trackEvent({
                            eventType: "PRODUCT_CLICK",
                            productId: prodId,
                            categoryCode: category.categoryCode,
                            placement: "homepage_hanger",
                          });
                          window.location.assign(categoryRoute);
                        }}
                        aria-label={`Open ${category.name} showroom${category.highlight?.colorName ? ` featuring ${category.highlight.colorName}` : ""}`}
                        aria-pressed={index === activeHangerIndex}
                      >
                        <span className={styles.hangerHook} aria-hidden="true" />
                        <span className={styles.hangerShape} aria-hidden="true" />
                        {category.highlight?.imageUrl ? (
                          <img
                            src={category.highlight.imageUrl}
                            alt={`${category.name}${category.highlight.colorName ? ` - ${category.highlight.colorName}` : ""}`}
                            loading="eager"
                          />
                        ) : (
                          <span className={styles.hangerImageFallback}>{category.name}</span>
                        )}
                        <span className={styles.hangerCategoryName}>{category.name}</span>
                        {category.highlight?.colorName && (
                          <span className={styles.hangerColorName}>{category.highlight.colorName}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className={`${styles.hangerNav} ${styles.hangerNavNext}`}
                  aria-label="Next category"
                  onClick={() => setActiveHangerIndex((current) => (current + 1) % categories.length)}
                >›</button>
                <div className={styles.hangerDots} aria-label="Selected category">
                  {categories.map((category, index) => (
                    <button
                      type="button"
                      key={category.categoryCode}
                      className={index === activeHangerIndex ? styles.hangerDotActive : ""}
                      aria-label={`Show ${category.name}`}
                      aria-pressed={index === activeHangerIndex}
                      onClick={() => setActiveHangerIndex(index)}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className={styles.trustStrip} aria-label="ANANGA shopping benefits">
        <div><span aria-hidden="true">◇</span><div><h3>PREMIUM FABRICS</h3><p>Soft, breathable and durable</p></div></div>
        <div><span aria-hidden="true">▱</span><div><h3>THOUGHTFUL DESIGN</h3><p>Modern fits, everyday style</p></div></div>
        <div><span aria-hidden="true">↺</span><div><h3>EASY RETURNS</h3><p>Hassle-free shopping</p></div></div>
        <div><span aria-hidden="true">♢</span><div><h3>SECURE PAYMENTS</h3><p>Shop with confidence</p></div></div>
      </section>

      <section id="new-arrivals" className={`${styles.section} ${styles.newArrivalsSection}`}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>JUST LANDED</span>
            <h2>NEW <span>ARRIVALS.</span></h2>
            <p>The latest styles, fresh for this season.</p>
          </div>
          {!loadingArrivals && !arrivalError && newArrivals.length > 4 && (
            <div className={styles.carouselControls}>
              <button type="button" onClick={() => setActiveSlide((current) => (current + newArrivals.length - 1) % newArrivals.length)} aria-label="Previous arrivals">←</button>
              <span>{String(activeSlide + 1).padStart(2, "0")}<i> / {String(newArrivals.length).padStart(2, "0")}</i></span>
              <button type="button" onClick={() => setActiveSlide((current) => (current + 1) % newArrivals.length)} aria-label="Next arrivals">→</button>
            </div>
          )}
        </div>

        {loadingArrivals && <p role="status" className={styles.arrivalMessage}>Loading the latest ANANGA products...</p>}
        {!loadingArrivals && arrivalError && <p role="alert" className={styles.arrivalMessage}>{arrivalError}</p>}
        {!loadingArrivals && !arrivalError && newArrivals.length === 0 && <p className={styles.arrivalMessage}>No new arrivals available right now.</p>}

        {!loadingArrivals && !arrivalError && newArrivals.length > 0 && (
          <>
            <div
              className={styles.arrivalViewport}
              onMouseEnter={() => setIsCarouselPaused(true)}
              onMouseLeave={() => setIsCarouselPaused(false)}
              onFocusCapture={() => setIsCarouselPaused(true)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsCarouselPaused(false);
              }}
            >
              <div className={styles.arrivalGrid}>
                {visibleArrivals.map((product) => {
                  const category = product.productId === 1 ? "T-SHIRTS" : product.productId === 2 ? "POLOS" : product.productId === 3 ? "HOODIES" : "ANANGA";
                  const showroomBaseRoute =
                    product.productId === 1
                      ? "/t-shirts"
                      : product.productId === 2
                      ? "/polos"
                      : product.productId === 3
                      ? "/hoodies"
                      : "/t-shirts";
                  const showroomUrl = `${showroomBaseRoute}?variantId=${product.variantId}&colorId=${product.colorId}&sizeCode=${encodeURIComponent(product.sizeCode)}&locked=1`;

                  return (
                    <article
                      className={styles.productCard}
                      key={product.variantId}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        trackEvent({
                          eventType: "PRODUCT_CLICK",
                          productId: product.productId,
                          categoryCode: category,
                          placement: "homepage_new_arrivals",
                        });
                        window.location.assign(showroomUrl);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          window.location.assign(showroomUrl);
                        }
                      }}
                      tabIndex={0}
                      role="link"
                      aria-label={`View ${product.productName} in ${category} interactive showroom`}
                    >
                      <div className={styles.productImage}>
                        <img src={product.imageUrl} alt={`${product.productName} - ${category}`} loading="lazy" />
                        <span className={styles.newBadge}>NEW</span>
                        <button
                          type="button"
                          className={styles.arrivalAddButton}
                          aria-label={`Add ${product.productName}, size ${product.sizeCode}, to bag`}
                          title="Add to Bag"
                          onClick={(event) => {
                            event.stopPropagation();
                            try {
                              addToCart({
                                variantId: product.variantId,
                                productId: product.productId,
                                productName: product.productName,
                                colorId: product.colorId,
                                categoryCode: category,
                                sizeId: product.sizeId,
                                sizeCode: product.sizeCode,
                                imageId: product.imageId,
                                imageUrl: product.imageUrl,
                              });
                              openBagDrawer();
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
                        <div><span className={styles.productCategory}>{category}</span><h3>{product.productName}</h3></div>
                        <strong>Size {product.sizeCode}</strong>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            <div className={styles.carouselFooter}>
              <span>SHOWING {visibleArrivals.length} OF {newArrivals.length} ARRIVALS</span>
              <span>DISCOVER THE LATEST FROM ANANGA</span>
            </div>
          </>
        )}
      </section>

      <section className={styles.brandStory} aria-labelledby="brand-story-title">
        <div className={styles.brandStoryImage}>
          <img
            src="/images/ananga-story-banner.jpg"
            alt="ANANGA everyday menswear lifestyle"
            loading="lazy"
          />
        </div>
        <div className={styles.brandStoryCopy}>
          <span className={styles.eyebrow}>THE ANANGA STORY</span>
          <h2 id="brand-story-title">More than Clothing</h2>
          <p>
            ANANGA is a modern men&apos;s brand that blends superior comfort,
            refined design and everyday versatility — crafted for those who
            choose to wear the unseen.
          </p>
          <a href="/about" className={styles.storyButton}>
            OUR STORY <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <a href="/" className={styles.footerBrandLockup} aria-label="ANANGA home">
            {footerLogoUrl && (
              <img src={footerLogoUrl} alt="" className={styles.footerEmblem} />
            )}
            <span className={styles.footerBrandText}>
              <strong>ANANGA<sup>®</sup></strong>
              <small>WEAR THE UNSEEN</small>
            </span>
          </a>
          <p>Premium men&apos;s apparel crafted for comfort, style and everyday confidence.</p>
          <div className={styles.footerSocials} aria-label="Social media">
            <span className={styles.socialBrandMark} aria-hidden="true">◎</span>
            <span className={styles.socialBrandMark} aria-hidden="true">▶</span>
            <span className={styles.socialBrandMark} aria-hidden="true">f</span>
            <span className={styles.socialBrandMark} aria-hidden="true">in</span>
          </div>
        </div>

        <div className={styles.footerColumn}>
          <h3>SHOP</h3>
          <a href="/new-arrivals">New Arrivals</a>
          <a href="/hoodies">Hoodies</a>
          <a href="/t-shirts">T-Shirts</a>
          <a href="/polos">Polos</a>
        </div>

        <div className={styles.footerColumn}>
          <h3>HELP</h3>
          <a href="/track-order">Track Your Order</a>
          <a href="/returns">Returns &amp; Refunds</a>
          <a href="/shipping-policy">Shipping Information</a>
          <a href="/contact">Contact Us</a>
        </div>

        <div className={styles.footerColumn}>
          <h3>POLICIES</h3>
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/returns">Return Policy</a>
          <a href="/cancellation-policy">Cancellation Policy</a>
        </div>

        <div className={styles.footerNewsletter}>
          <h3>STAY IN THE LOOP</h3>
          <p>Get updates on new drops, offers and ANANGA stories.</p>
          <a href="/contact" className={styles.footerContactLink}>GET IN TOUCH <span aria-hidden="true">→</span></a>
        </div>

        <div className={styles.footerBottom}>
          <span>ANANGA · MEN&apos;S EVERYDAY ESSENTIALS</span>
          <span>© 2026 ANANGA. ALL RIGHTS RESERVED.</span>
        </div>
      </footer>
    </main>
  );
}
