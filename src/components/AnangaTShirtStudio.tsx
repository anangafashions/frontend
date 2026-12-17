"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { ShoppingBag, Check } from "lucide-react";
import { processModelFrame } from "@/lib/studioImageProcessor";
import { addToCart } from "@/lib/cart";
import "./AnangaTShirtStudio.css";

type Fit = "regular" | "slim";
type SizeCode = "S" | "M" | "L" | "XL";

type Colour = {
  id: number;
  name: string;
  code: string;
  teeImage: string;
};

const colours: Colour[] = [
  {
    id: 1,
    name: "Black",
    code: "#1e1f21",
    teeImage: "/tshirt-studio/tee-black.png",
  },
  {
    id: 2,
    name: "Olive Green",
    code: "#566b39",
    teeImage: "/tshirt-studio/tee-olive.png",
  },
  {
    id: 3,
    name: "Beige",
    code: "#e4cfa9",
    teeImage: "/tshirt-studio/tee-beige.png",
  },
  {
    id: 4,
    name: "Blue",
    code: "#255e9e",
    teeImage: "/tshirt-studio/tee-navy.png",
  },
];

const sizes: { id: number; code: SizeCode }[] = [
  { id: 1, code: "S" },
  { id: 2, code: "M" },
  { id: 3, code: "L" },
  { id: 4, code: "XL" },
];

const angles = [
  { degrees: 0, label: "Front", file: "0_front" },
  { degrees: 45, label: "Front Right", file: "45_front_right" },
  { degrees: 90, label: "Right", file: "90_right" },
  { degrees: 135, label: "Back Right", file: "135_back_right" },
  { degrees: 180, label: "Back", file: "180_back" },
  { degrees: 225, label: "Back Left", file: "225_back_left" },
  { degrees: 270, label: "Left", file: "270_left" },
  { degrees: 315, label: "Front Left", file: "315_front_left" },
];

const products = [
  { name: "Essential Tee", price: 1299, colorName: "Black" },
  { name: "Essential Tee", price: 1299, colorName: "Olive Green" },
  { name: "Essential Tee", price: 1299, colorName: "Beige" },
  { name: "Essential Tee", price: 1299, colorName: "Blue" },
];

function rawFramePath(angleIndex: number): string {
  return `/model/black/regular/${angles[angleIndex].file}.webp`;
}

export default function AnangaTShirtStudio() {
  const [fit, setFit] = useState<Fit>("regular");
  const [colour, setColour] = useState<Colour>(colours[1]); // Olive Green default
  const [size, setSize] = useState<SizeCode>("M");
  const [angle, setAngle] = useState(0);
  const [isAutoRotating, setIsAutoRotating] = useState(false);
  const [processedFrames, setProcessedFrames] = useState<string[]>([]);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const dragStartX = useRef<number | null>(null);

  const changeAngle = useCallback((direction: number) => {
    setAngle(
      (current) => (current + direction + angles.length) % angles.length
    );
  }, []);

  const selectColour = (selected: Colour) => {
    setColour(selected);
    setAngle(0);
    setIsAutoRotating(false);
  };

  // Process all 8 angle frames whenever the selected colour changes
  useEffect(() => {
    let cancelled = false;

    async function buildFrames() {
      const results = await Promise.all(
        angles.map((_, index) =>
          processModelFrame(rawFramePath(index), colour.name, colour.code).catch(
            () => rawFramePath(index)
          )
        )
      );
      if (!cancelled) {
        setProcessedFrames(results);
      }
    }

    buildFrames();
    return () => {
      cancelled = true;
    };
  }, [colour]);

  // Smooth 360° auto-rotation
  useEffect(() => {
    if (!isAutoRotating) return;
    const timer = window.setInterval(() => changeAngle(1), 360);
    return () => window.clearInterval(timer);
  }, [isAutoRotating, changeAngle]);

  // Drag-to-rotate handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragStartX.current = e.clientX;
    setIsAutoRotating(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const delta = e.clientX - dragStartX.current;
    if (Math.abs(delta) >= 36) {
      changeAngle(delta > 0 ? 1 : -1);
      dragStartX.current = e.clientX;
    }
  };

  const handlePointerUp = () => {
    dragStartX.current = null;
  };

  const handleAddToBag = () => {
    const selectedSizeObj = sizes.find((s) => s.code === size) ?? sizes[1];
    const fitOffset = fit === "slim" ? 100 : 0;
    const variantId = 1000 + fitOffset + colour.id * 10 + selectedSizeObj.id;

    try {
      addToCart({
        variantId,
        productId: 1,
        productName: `Essential Tee (${colour.name}, ${
          fit === "regular" ? "Regular Fit" : "Slim Fit"
        })`,
        colorId: colour.id,
        sizeId: selectedSizeObj.id,
        sizeCode: selectedSizeObj.code,
        imageId: colour.id,
        imageUrl: colour.teeImage,
      });
      setAddedFeedback(true);
      window.setTimeout(() => setAddedFeedback(false), 2200);
    } catch (error) {
      console.error("Failed to add T-shirt to bag:", error);
    }
  };

  const currentAvatarSrc = processedFrames[angle];

  return (
    <main className="ananga-studio">
      {/* ───── HEADING ROW ───── */}
      <div className="studio-heading">
        <h1>
          T-SHIRT <span>STUDIO</span>
        </h1>
        <div className="studio-tagline">WEAR THE UNSEEN</div>
      </div>

      {/* ───── MAIN LAYOUT ───── */}
      <div className="studio-layout">
        {/* ── LEFT SIDEBAR (Fit selector only — colours panel hidden as requested) ── */}
        <aside className="studio-sidebar">
          <h2>CHOOSE YOUR FIT</h2>
          <p className="studio-subheading">SELECT A STYLE</p>

          <button
            className={`fit-card ${fit === "regular" ? "selected" : ""}`}
            onClick={() => setFit("regular")}
          >
            <span className="fit-number">01</span>
            {fit === "regular" && <span className="fit-check">✓</span>}
            <h3>Regular Fit</h3>
            <p>Relaxed everyday comfort</p>
          </button>

          <button
            className={`fit-card ${fit === "slim" ? "selected" : ""}`}
            onClick={() => setFit("slim")}
          >
            <span className="fit-number">02</span>
            {fit === "slim" && <span className="fit-check">✓</span>}
            <h3>Slim Fit</h3>
            <p>A closer, tailored silhouette</p>
          </button>
        </aside>

        {/* ── CENTER VIEWER ── */}
        <section className="studio-main">
          <div
            className="studio-viewer"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          >
            {/* HD Glossy ANANGA Showroom Backdrop */}
            <div className="showroom-arch-backdrop" aria-hidden="true">
              <img
                src="/tshirt-studio/showroom-black.jpg"
                alt=""
                className="showroom-ambient-photo"
              />
              <div className="showroom-wall-glow" />
              <div className="showroom-arch-outer-glow" />
              <div className="showroom-arch-inner" />
              <div className="showroom-arch-ring" />
              <div className="showroom-wordmark">ANANGA</div>
              <div className="showroom-floor" />
              <div className="showroom-gloss-sheen" />
            </div>

            {/* Angle indicator badge */}
            <div className="angle-indicator">
              <strong>{angles[angle].degrees}°</strong>
              <span>{angles[angle].label}</span>
            </div>

            {/* Previous arrow */}
            <button
              className="viewer-arrow viewer-arrow-left"
              onClick={() => {
                setIsAutoRotating(false);
                changeAngle(-1);
              }}
              aria-label="Previous view"
            >
              ‹
            </button>

            {/* Realistic Avatar wearing selected T-shirt */}
            <div
              className={`model-image-container ${
                fit === "slim" ? "fit-slim" : "fit-regular"
              }`}
            >
              {currentAvatarSrc && (
                <img
                  src={currentAvatarSrc}
                  alt={`ANANGA ${fit} fit T-shirt, ${colour.name}, ${angles[angle].label} view`}
                  className="studio-model-image"
                  draggable={false}
                />
              )}
            </div>

            {/* Next arrow */}
            <button
              className="viewer-arrow viewer-arrow-right"
              onClick={() => {
                setIsAutoRotating(false);
                changeAngle(1);
              }}
              aria-label="Next view"
            >
              ›
            </button>

            {/* 4 Floating Glossy Product Cards beside the avatar */}
            <div className="product-cards">
              <div className="product-cards-group product-cards-left">
                {products.slice(0, 2).map((product) => {
                  const productColour = colours.find(
                    (c) => c.name === product.colorName
                  );
                  if (!productColour) return null;
                  const isSelected = productColour.name === colour.name;

                  return (
                    <button
                      className={`floating-product-card ${
                        isSelected ? "product-selected" : ""
                      }`}
                      key={product.colorName}
                      onClick={() => selectColour(productColour)}
                    >
                      <div className="product-card-image">
                        <img
                          src={productColour.teeImage}
                          alt={`${product.name} in ${productColour.name}`}
                          className="product-tee-img"
                        />
                      </div>
                      <div className="product-card-info">
                        <strong>{product.name}</strong>
                        <span>₹{product.price.toLocaleString("en-IN")}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="product-cards-group product-cards-right">
                {products.slice(2, 4).map((product) => {
                  const productColour = colours.find(
                    (c) => c.name === product.colorName
                  );
                  if (!productColour) return null;
                  const isSelected = productColour.name === colour.name;

                  return (
                    <button
                      className={`floating-product-card ${
                        isSelected ? "product-selected" : ""
                      }`}
                      key={product.colorName}
                      onClick={() => selectColour(productColour)}
                    >
                      <div className="product-card-image">
                        <img
                          src={productColour.teeImage}
                          alt={`${product.name} in ${productColour.name}`}
                          className="product-tee-img"
                        />
                      </div>
                      <div className="product-card-info">
                        <strong>{product.name}</strong>
                        <span>₹{product.price.toLocaleString("en-IN")}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive 360° VIEW button/caption */}
            <button
              type="button"
              className={`rotation-caption ${isAutoRotating ? "rotating" : ""}`}
              onClick={() => setIsAutoRotating((prev) => !prev)}
              aria-label={
                isAutoRotating ? "Pause 360° rotation" : "Start 360° rotation"
              }
            >
              <span>{isAutoRotating ? "ROTATING 360°" : "360° VIEW"}</span>
              <svg viewBox="0 0 300 45" aria-hidden="true">
                <path
                  d="M10 10 C80 55 210 55 280 10"
                  fill="none"
                  stroke="white"
                  strokeWidth="3"
                />
                <path
                  d="M266 4 L281 10 L270 22"
                  fill="none"
                  stroke="white"
                  strokeWidth="3"
                />
              </svg>
            </button>
          </div>

          {/* ── BOTTOM ACTION BAR: Selected Tee + Sizes (S, M, L, XL) + Add to Bag ── */}
          <div className="studio-action-bar">
            <div className="action-product-summary">
              <img
                src={colour.teeImage}
                alt={`Essential Tee in ${colour.name}`}
                className="action-product-thumb"
              />
              <div className="action-product-meta">
                <strong>Essential Tee</strong>
                <span>
                  {colour.name} ·{" "}
                  {fit === "regular" ? "Regular Fit" : "Slim Fit"} · ₹1,299
                </span>
              </div>
            </div>

            <div className="action-size-group">
              <span className="action-size-label">SELECT SIZE</span>
              <div className="size-pills" role="radiogroup" aria-label="T-shirt size">
                {sizes.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    role="radio"
                    aria-checked={size === item.code}
                    className={`size-pill ${size === item.code ? "active" : ""}`}
                    onClick={() => setSize(item.code)}
                  >
                    {item.code}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className={`add-to-bag-btn ${addedFeedback ? "added" : ""}`}
              onClick={handleAddToBag}
            >
              {addedFeedback ? (
                <>
                  <Check size={18} strokeWidth={2.4} />
                  <span>ADDED TO BAG</span>
                </>
              ) : (
                <>
                  <ShoppingBag size={18} strokeWidth={2} />
                  <span>ADD TO BAG</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
