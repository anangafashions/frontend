"use client";

/* Frames are canvas-generated data URLs or S3 presigned URLs, so next/image optimisation does not apply. */
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ShoppingBag, RotateCw } from "lucide-react";
import { addToCart, openBagDrawer } from "@/lib/cart";
import { trackEvent } from "@/lib/analytics";
import {
  DRAG_STEP_PX,
  LOGO_ANCHOR,
  SPIN_STEP_MS,
  STUDIO_ANGLES,
  STUDIO_COLOURS,
  STUDIO_PRODUCT,
  computeLoupeBackground,
  formatPrice,
  wrapAngleIndex,
  type StudioColour,
} from "./studioConfig";
import { useStudioFrames } from "./useStudioFrames";
import "./AnangaPedestalStudio.css";

const PRODUCT_API_BASE_URL =
  process.env.NEXT_PUBLIC_PRODUCT_API_URL || "http://localhost:8082";

export type ShowroomCategorySlug = "t-shirts" | "hoodies" | "polos";

type ShowroomStyleOption = {
  productStyleId: number;
  styleId: number;
  styleCode: string;
  styleName: string;
};

type ResolvedImageDto = {
  imageId: number | null;
  s3Key: string | null;
  imageUrl: string | null;
  source: string;
  sourceVariantId: number | null;
  altText: string | null;
  displayOrder: number | null;
  isPrimary: boolean | null;
  placeholder: boolean;
};

type ShowroomSizeOption = {
  variantId: number;
  sku: string;
  sizeId: number;
  sizeCode: string;
  sizeName: string;
  availableQuantity: number;
  selectable: boolean;
};

type ShowroomColorOption = {
  colorId: number;
  colorName: string;
  colorCode: string;
  hexCode: string | null;
  displayImages: ResolvedImageDto[];
  sizes: ShowroomSizeOption[];
};

type ShowroomPrice = {
  price: number;
  originalPrice: number | null;
  currencyCode: string;
  currencySymbol: string | null;
};

type ShowroomResponse = {
  productId: number;
  productName: string;
  slug: string;
  description: string | null;
  fabricComposition: string | null;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  price: ShowroomPrice | null;
  availableStyles: ShowroomStyleOption[];
  selectedStyle: ShowroomStyleOption;
  colors: ShowroomColorOption[];
};

type LensPoint = { x: number; y: number };
type CartStatus = "idle" | "added" | "error";

const CATEGORY_TITLES: Record<ShowroomCategorySlug, string> = {
  "t-shirts": "T-SHIRT STUDIO",
  hoodies: "HOODIE STUDIO",
  polos: "POLO STUDIO",
};

const FABRIC_CALIBRATED_HEX: Record<string, string> = {
  BLK: "#1e1f21",
  WHT: "#f2f1ed",
  NVY: "#1f3050",
  OLV: "#556838",
  GRY: "#a6abb2",
  BEI: "#dfcba9",
  MRN: "#6e1826",
  SKY: "#5ea6e6",
  ORG: "#e8540d",
  SAG: "#8ea57d",
  PUR: "#5b2a84",
  TEG: "#0d7a78",
};

function resolveFabricHex(color: ShowroomColorOption): string {
  const codeKey = color.colorCode?.trim().toUpperCase();
  if (codeKey && FABRIC_CALIBRATED_HEX[codeKey]) {
    return FABRIC_CALIBRATED_HEX[codeKey];
  }
  if (color.hexCode && /^#[0-9a-f]{6}$/i.test(color.hexCode)) {
    return color.hexCode;
  }
  return "#1e1f21";
}

function formatStyleLabel(style: ShowroomStyleOption): string {
  const code = style.styleCode.toUpperCase();
  if (code === "REGULAR") return "Regular Fit";
  if (code === "SLIM") return "Slim Fit";
  return style.styleName;
}

type AnangaPedestalStudioProps = {
  category?: ShowroomCategorySlug;
};

export default function AnangaPedestalStudio({
  category = "t-shirts",
}: AnangaPedestalStudioProps) {
  const [showroom, setShowroom] = useState<ShowroomResponse | null>(null);
  const [requestedStyleCode, setRequestedStyleCode] = useState<string | null>(null);
  const [loadingShowroom, setLoadingShowroom] = useState(true);
  const [showroomError, setShowroomError] = useState("");
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedSizeCode, setSelectedSizeCode] = useState<string | null>(null);

  /* Optional locked single-variant query params (e.g. when opened from New Arrivals) */
  const [lockedParams, setLockedParams] = useState<{
    locked: boolean;
    variantId: number | null;
    colorId: number | null;
    sizeCode: string | null;
  }>({ locked: false, variantId: null, colorId: null, sizeCode: null });
  const [paramsReady, setParamsReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const locked = params.get("locked") === "1" || params.get("locked") === "true";
    const parsedVariantId = Number(params.get("variantId"));
    const parsedColorId = Number(params.get("colorId"));
    const sizeCodeParam = params.get("sizeCode");

    setLockedParams({
      locked,
      variantId: Number.isFinite(parsedVariantId) && parsedVariantId > 0 ? parsedVariantId : null,
      colorId: Number.isFinite(parsedColorId) && parsedColorId > 0 ? parsedColorId : null,
      sizeCode: sizeCodeParam && sizeCodeParam.trim() ? sizeCodeParam.trim().toUpperCase() : null,
    });
    setParamsReady(true);
  }, []);

  const [angle, setAngle] = useState(0);

  useEffect(() => {
    if (!showroom?.productId) return;
    trackEvent({
      eventType: "PRODUCT_VIEW",
      productId: showroom.productId,
      categoryCode: showroom.categoryCode,
      placement: lockedParams.locked ? "new_arrivals_showroom" : "category_showroom",
    });
  }, [showroom?.productId, showroom?.categoryCode, lockedParams.locked]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverLens, setHoverLens] = useState<LensPoint | null>(null);
  const [cartStatus, setCartStatus] = useState<CartStatus>("idle");

  const modelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; lastX: number } | null>(null);
  const spinStepsRef = useRef(0);
  const cartTimerRef = useRef<number | null>(null);

  /* ── Load style-specific showroom & S3 images from product-service ── */
  useEffect(() => {
    if (!paramsReady) return;
    const controller = new AbortController();

    async function fetchShowroomForStyle(styleCode: string | null): Promise<ShowroomResponse> {
      const query = styleCode ? `?styleCode=${encodeURIComponent(styleCode)}` : "";
      const response = await fetch(
        `${PRODUCT_API_BASE_URL}/api/products/category/${category}/showroom${query}`,
        { signal: controller.signal, cache: "no-store" }
      );
      if (!response.ok) {
        throw new Error(`Showroom API returned ${response.status}`);
      }
      return response.json();
    }

    async function loadShowroom() {
      try {
        setLoadingShowroom(true);
        setShowroomError("");

        let data = await fetchShowroomForStyle(requestedStyleCode);

        // If opened for a specific New Arrival variant/colour and it belongs to another style
        // (e.g. Purple Hoodie under SLIM instead of REGULAR), automatically locate its style.
        if (lockedParams.locked && (lockedParams.variantId || lockedParams.colorId) && !requestedStyleCode) {
          const matchesTarget = (res: ShowroomResponse) =>
            res.colors.some((c) => {
              if (lockedParams.variantId && c.sizes.some((s) => s.variantId === lockedParams.variantId)) {
                return true;
              }
              return lockedParams.colorId !== null && c.colorId === lockedParams.colorId;
            });

          if (!matchesTarget(data)) {
            const currentCode = data.selectedStyle?.styleCode?.toUpperCase();
            for (const altStyle of data.availableStyles) {
              if (altStyle.styleCode.toUpperCase() === currentCode) continue;
              const altData = await fetchShowroomForStyle(altStyle.styleCode);
              if (matchesTarget(altData)) {
                data = altData;
                break;
              }
            }
          }
        }

        // In locked single-variant mode, show ONLY the selected variant's colour & style
        if (lockedParams.locked && (lockedParams.variantId || lockedParams.colorId)) {
          const matchedColor =
            data.colors.find(
              (c) =>
                lockedParams.variantId !== null &&
                c.sizes.some((s) => s.variantId === lockedParams.variantId)
            ) ??
            data.colors.find((c) => c.colorId === lockedParams.colorId) ??
            data.colors[0];

          if (matchedColor) {
            data = {
              ...data,
              availableStyles: data.selectedStyle ? [data.selectedStyle] : data.availableStyles,
              colors: [matchedColor],
            };
          }
        }

        setShowroom(data);

        setSelectedColorId((prevColorId) => {
          if (lockedParams.locked && data.colors[0]) {
            return data.colors[0].colorId;
          }
          if (
            prevColorId !== null &&
            data.colors.some((c) => c.colorId === prevColorId)
          ) {
            return prevColorId;
          }
          return data.colors[0]?.colorId ?? null;
        });

        if (lockedParams.locked && lockedParams.sizeCode) {
          setSelectedSizeCode(lockedParams.sizeCode);
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error(`Failed to load ANANGA ${category} showroom:`, error);
        setShowroomError(
          "Unable to load showroom products from server. Please ensure product-service is running."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingShowroom(false);
        }
      }
    }

    loadShowroom();
    return () => controller.abort();
  }, [category, requestedStyleCode, lockedParams, paramsReady]);

  const selectedColor: ShowroomColorOption | null = useMemo(() => {
    if (!showroom || showroom.colors.length === 0) return null;
    return (
      showroom.colors.find((c) => c.colorId === selectedColorId) ??
      showroom.colors[0]
    );
  }, [showroom, selectedColorId]);

  /* Keep selected size aligned with available (selectable) sizes on colour/style change */
  useEffect(() => {
    if (!selectedColor) {
      setSelectedSizeCode(null);
      return;
    }
    const currentStillSelectable = selectedColor.sizes.find(
      (s) => s.sizeCode === selectedSizeCode && s.selectable
    );
    if (currentStillSelectable) return;

    const firstSelectable = selectedColor.sizes.find((s) => s.selectable);
    setSelectedSizeCode(firstSelectable?.sizeCode ?? null);
  }, [selectedColor, selectedSizeCode]);

  const activeStyleCode = showroom?.selectedStyle?.styleCode?.toUpperCase() ?? "REGULAR";
  const isSlimFit = activeStyleCode === "SLIM";

  /* Calibrated fabric hex matching the real S3 garment swatches */
  const avatarColour: StudioColour = useMemo(() => {
    if (!selectedColor) return STUDIO_COLOURS[0];
    return {
      id: selectedColor.colorId,
      name: selectedColor.colorName,
      label: selectedColor.colorName,
      hex: resolveFabricHex(selectedColor),
      teeImage: selectedColor.displayImages[0]?.imageUrl ?? "",
    };
  }, [selectedColor]);

  const garmentKind =
    category === "hoodies" ? "hoodie" : category === "polos" ? "polo" : "tshirt";
  const hasMultiAngleAvatar = true;
  const { frames, isReady, hasFrames, failed } = useStudioFrames(
    avatarColour,
    isSlimFit ? "slim" : "regular",
    garmentKind
  );

  const selectedS3ImageUrl =
    selectedColor?.displayImages.find((img) => !img.placeholder && img.imageUrl)
      ?.imageUrl ?? null;

  const rotate = useCallback((direction: number) => {
    setAngle((current) => wrapAngleIndex(current + direction));
  }, []);

  /* ── One-click 360° spin ── */
  useEffect(() => {
    if (!isSpinning) return;
    spinStepsRef.current = 0;
    const timer = window.setInterval(() => {
      spinStepsRef.current += 1;
      setAngle((current) => wrapAngleIndex(current + 1));
      if (spinStepsRef.current >= STUDIO_ANGLES.length) {
        setIsSpinning(false);
      }
    }, SPIN_STEP_MS);
    return () => window.clearInterval(timer);
  }, [isSpinning]);

  useEffect(
    () => () => {
      if (cartTimerRef.current) window.clearTimeout(cartTimerRef.current);
    },
    []
  );

  const startSpin = () => {
    if (isSpinning) {
      setIsSpinning(false);
      return;
    }
    setAngle(0);
    setIsSpinning(true);
  };

  const selectColour = (colorId: number) => {
    setSelectedColorId(colorId);
    setIsSpinning(false);
    setAngle(0);
  };

  const selectStyle = (styleCode: string) => {
    if (styleCode.toUpperCase() === activeStyleCode) return;
    setRequestedStyleCode(styleCode.toUpperCase());
    setIsSpinning(false);
    setAngle(0);
  };

  /* ── Pointer: drag to rotate, hover to inspect fabric ── */
  const updateHoverLens = (clientX: number, clientY: number) => {
    const box = modelRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const x = (clientX - box.left) / box.width;
    const y = (clientY - box.top) / box.height;
    const onGarment = x > 0.22 && x < 0.78 && y > 0.12 && y < 0.92;
    setHoverLens(onGarment ? { x, y } : null);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    dragRef.current = { pointerId: event.pointerId, lastX: event.clientX };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsSpinning(false);
    setIsDragging(true);
    setHoverLens(null);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const delta = event.clientX - drag.lastX;
      if (Math.abs(delta) >= DRAG_STEP_PX) {
        rotate(delta > 0 ? 1 : -1);
        drag.lastX = event.clientX;
      }
      return;
    }
    if (event.pointerType === "mouse" && !isSpinning) {
      updateHoverLens(event.clientX, event.clientY);
    }
  };

  const endDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setIsDragging(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setIsSpinning(false);
      rotate(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setIsSpinning(false);
      rotate(-1);
    } else if (event.key === " " || event.key === "Enter") {
      if (event.target === event.currentTarget) {
        event.preventDefault();
        startSpin();
      }
    }
  };

  /* ── Cart (uses authoritative variantId + S3 image from backend) ── */
  const selectedSizeObj =
    selectedColor?.sizes.find((s) => s.sizeCode === selectedSizeCode) ?? null;

  const handleAddToBag = () => {
    if (!showroom || !selectedColor || !selectedSizeObj || !selectedSizeObj.selectable) {
      return;
    }

    const fitLabel = showroom.selectedStyle
      ? formatStyleLabel(showroom.selectedStyle)
      : "Regular Fit";
    const primaryImg = selectedColor.displayImages[0];

    try {
      addToCart({
        variantId: selectedSizeObj.variantId,
        productId: showroom.productId,
        productName: showroom.productName,
        colorId: selectedColor.colorId,
        colorName: selectedColor.colorName,
        fitLabel,
        categoryCode: showroom.categoryName,
        sizeId: selectedSizeObj.sizeId,
        sizeCode: selectedSizeObj.sizeCode,
        imageId: primaryImg?.imageId ?? selectedColor.colorId,
        imageUrl: primaryImg?.imageUrl ?? "",
        unitPrice: showroom.price?.price ?? STUDIO_PRODUCT.price,
        maxQuantity: selectedSizeObj.availableQuantity,
      });
      setCartStatus("added");
      openBagDrawer();
    } catch (error) {
      console.error("ANANGA studio: unable to add to bag", error);
      setCartStatus("error");
    }

    if (cartTimerRef.current) window.clearTimeout(cartTimerRef.current);
    cartTimerRef.current = window.setTimeout(() => setCartStatus("idle"), 2400);
  };

  /* ── Derived stage state ── */
  const currentAngle = STUDIO_ANGLES[angle];
  const stageImage = hasMultiAngleAvatar
    ? frames[angle]
    : currentAngle.degrees === 90 && frames[1]
      ? frames[1]
      : (frames[0] ?? selectedS3ImageUrl);
  const stageReady = hasMultiAngleAvatar ? isReady : Boolean(frames[0] && isReady);
  const lens: LensPoint | null =
    hoverLens ?? (angle === 0 && !isSpinning && !isDragging ? LOGO_ANCHOR : null);
  const showLoupe = Boolean(lens && stageImage && stageReady);
  const loupeBg = lens ? computeLoupeBackground(lens.x, lens.y) : null;
  const displayPrice = showroom?.price?.price ?? STUDIO_PRODUCT.price;
  const fitLabel = showroom?.selectedStyle
    ? formatStyleLabel(showroom.selectedStyle)
    : "Regular Fit";

  const garmentTurnDeg = hasMultiAngleAvatar ? 0 : ((angle <= 4 ? angle : angle - 8) * 6);
  const hasAnyInStockSize = Boolean(
    selectedColor?.sizes?.some((s) => s.selectable),
  );

  return (
    <main className="ps-root">
      <div className="ps-atelier">
        {/* LEFT: 360° Travertine & Brass Fitting Stage */}
        <section
          className={`ps-stage ${isDragging ? "is-dragging" : ""}`}
          aria-label="360 degree fitting stage. Drag or use the left and right arrow keys to rotate."
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={(event) => {
            if (!dragRef.current) setHoverLens(null);
            else endDrag(event);
          }}
          onKeyDown={handleKeyDown}
        >
          <div className="ps-stage-angle" aria-live="polite">
            <strong>{currentAngle.degrees}°</strong> {currentAngle.label}
          </div>

          <div className="ps-scene">
            <div
              ref={modelRef}
              className={`ps-model ${isSlimFit ? "is-slim" : ""} ${stageReady ? "" : "is-loading"}`}
            >
              {stageImage ? (
                <img
                  src={stageImage}
                  alt={`Model wearing ${showroom?.productName ?? CATEGORY_TITLES[category]} in ${selectedColor?.colorName ?? "selected colour"}, ${fitLabel}, ${currentAngle.label} view`}
                  className="ps-model-img"
                  style={
                    hasMultiAngleAvatar
                      ? undefined
                      : { transform: `perspective(1000px) rotateY(${garmentTurnDeg}deg)` }
                  }
                  draggable={false}
                />
              ) : (
                <div className="ps-model-placeholder" role="status">
                  {loadingShowroom
                    ? "Loading showroom from S3…"
                    : failed
                      ? "The fitting room could not be prepared. Please refresh."
                      : "No S3 image configured for this colour yet."}
                </div>
              )}

              {showLoupe && lens && loupeBg && stageImage && (
                <div className="ps-loupe-layer" aria-hidden="true">
                  <span
                    className="ps-lens"
                    style={{ left: `${lens.x * 100}%`, top: `${lens.y * 100}%` }}
                  />
                  <svg className="ps-loupe-line" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <line
                      x1={lens.x * 100}
                      y1={lens.y * 100}
                      x2={98}
                      y2={28}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <span
                    className="ps-loupe"
                    style={{
                      backgroundImage: `url("${stageImage}")`,
                      backgroundSize: loupeBg.size,
                      backgroundPosition: loupeBg.position,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Warm Travertine & Brushed-Brass Turntable Podium */}
            <div className={`ps-pedestal ${isSpinning || isDragging ? "is-turning" : ""}`} aria-hidden="true">
              <span className="ps-pedestal-shadow" />
              <span className="ps-pedestal-base" />
              <span className="ps-pedestal-top">
                <span className="ps-sheen-wrap">
                  <span className="ps-sheen" />
                </span>
                <span className="ps-ring ps-ring-1" />
                <span className="ps-ring ps-ring-2" />
                <span className="ps-ring ps-ring-3" />
              </span>
            </div>

            {/* 360° Spin Pill anchored at bottom of podium */}
            <button
              type="button"
              className={`ps-spin ${isSpinning ? "is-active" : ""}`}
              onClick={startSpin}
              aria-pressed={isSpinning}
              aria-label={isSpinning ? "Stop 360 degree view" : "Play 360 degree view"}
            >
              <RotateCw size={15} strokeWidth={2} className="ps-spin-icon" />
              <span>360°</span>
            </button>
          </div>
        </section>

        {/* RIGHT: Luxury Product Configuration Panel */}
        <aside className="ps-panel" aria-label="Product configuration">
          <div className="ps-panel-inner">
            <header className="ps-panel-head">
              <p className="ps-panel-eyebrow">
                ANANGA · {CATEGORY_TITLES[category]}
              </p>
              <h1 className="ps-panel-title">
                {showroom?.productName ?? CATEGORY_TITLES[category]}
              </h1>
              <div className="ps-panel-price-row">
                <span className="ps-panel-price">{formatPrice(displayPrice)}</span>
                <span className="ps-panel-tax">
                  Inclusive of all taxes ·{" "}
                  <strong className={hasAnyInStockSize ? "ps-in-stock" : "ps-out-stock"}>
                    {hasAnyInStockSize ? "In Stock" : "Out of Stock"}
                  </strong>
                </span>
              </div>
            </header>

            {showroomError && (
              <p className="ps-status-banner" role="alert">
                {showroomError}
              </p>
            )}

            <hr className="ps-divider" />

            {/* Style / Fit toggle driven by product_styles */}
            {showroom && showroom.availableStyles.length > 0 && (
              <div className="ps-group">
                <span className="ps-group-label">Fit</span>
                <div className="ps-fit" role="radiogroup" aria-label="Choose your fit">
                  {showroom.availableStyles.map((styleOption) => {
                    const isSelected =
                      styleOption.styleCode.toUpperCase() === activeStyleCode;
                    return (
                      <button
                        key={styleOption.productStyleId}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={isSelected ? "is-active" : ""}
                        onClick={() => selectStyle(styleOption.styleCode)}
                      >
                        {formatStyleLabel(styleOption)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* S3 Colour grid (style-specific) */}
            <div className="ps-group">
              <span className="ps-group-label">
                Colour: <strong>{selectedColor?.colorName ?? "—"}</strong>
              </span>
              <div className="ps-dock" role="radiogroup" aria-label="Choose a colour">
                {loadingShowroom && !showroom && (
                  <span className="ps-dock-status">Loading styles and colours from S3…</span>
                )}
                {showroom?.colors.map((option) => {
                  const thumbUrl =
                    option.displayImages.find((img) => !img.placeholder && img.imageUrl)
                      ?.imageUrl ?? null;
                  const isSelected = selectedColor?.colorId === option.colorId;
                  return (
                    <button
                      key={option.colorId}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={`ps-swatch ${isSelected ? "is-active" : ""}`}
                      onClick={() => selectColour(option.colorId)}
                    >
                      {thumbUrl ? (
                        <img src={thumbUrl} alt="" className="ps-swatch-img" />
                      ) : (
                        <span
                          className="ps-swatch-img ps-swatch-color-fallback"
                          style={{ backgroundColor: option.hexCode || "#d8d1c7" }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="ps-swatch-text">
                        <span className="ps-swatch-name">{option.colorName}</span>
                        <span className="ps-swatch-price">{formatPrice(displayPrice)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size (Option A: all sizes visible, zero-stock disabled) */}
            <div className="ps-group">
              <span className="ps-group-label">Select Size</span>
              <div className="ps-sizes" role="radiogroup" aria-label="Choose a size">
                {(selectedColor?.sizes ?? []).map((option) => {
                  const isSelected = selectedSizeCode === option.sizeCode && option.selectable;
                  return (
                    <div key={option.variantId} className="ps-size-slot">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-disabled={!option.selectable}
                        disabled={!option.selectable}
                        title={
                          option.selectable
                            ? `${option.sizeName} — In stock (${option.availableQuantity})`
                            : `${option.sizeName} — Out of stock`
                        }
                        className={`${isSelected ? "is-active" : ""} ${!option.selectable ? "is-unavailable" : ""}`}
                        onClick={() => {
                          if (option.selectable) setSelectedSizeCode(option.sizeCode);
                        }}
                      >
                        {option.sizeCode}
                      </button>
                      {!option.selectable && (
                        <span className="ps-size-oos">Out of stock</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Primary Forest Green CTA */}
            <button
              type="button"
              className={`ps-add ${cartStatus === "added" ? "is-added" : ""} ${cartStatus === "error" ? "is-error" : ""}`}
              disabled={!selectedSizeObj || !selectedSizeObj.selectable}
              onClick={handleAddToBag}
            >
              {cartStatus === "added" ? (
                <>
                  <Check size={17} strokeWidth={2.4} /> ADDED TO BAG
                </>
              ) : cartStatus === "error" ? (
                <>TRY AGAIN</>
              ) : !selectedSizeObj ? (
                <>OUT OF STOCK</>
              ) : (
                <>
                  <ShoppingBag size={17} strokeWidth={2} /> ADD TO BAG
                </>
              )}
            </button>
          </div>
        </aside>
      </div>

      <p className="ps-sr-only" aria-live="polite">
        {cartStatus === "added" && showroom && selectedColor && selectedSizeObj
          ? `${showroom.productName} in ${selectedColor.colorName}, ${fitLabel}, size ${selectedSizeObj.sizeCode} added to your bag.`
          : cartStatus === "error"
            ? "Your bag could not be updated. Please try again."
            : ""}
      </p>

      {!hasFrames && !failed && (
        <span className="ps-sr-only">Loading model views</span>
      )}
    </main>
  );
}
