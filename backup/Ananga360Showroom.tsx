 "use client";

import React, { useState } from "react";
import "./Ananga360Showroom.css";

const angles = [
  { degree: 0, label: "Front", file: "0_front.webp" },
  { degree: 45, label: "Front Right", file: "45_front_right.webp" },
  { degree: 90, label: "Right", file: "90_right.webp" },
  { degree: 135, label: "Back Right", file: "135_back_right.webp" },
  { degree: 180, label: "Back", file: "180_back.webp" },
  { degree: 225, label: "Back Left", file: "225_back_left.webp" },
  { degree: 270, label: "Left", file: "270_left.webp" },
  { degree: 315, label: "Front Left", file: "315_front_left.webp" },
];

const colors = [
  { name: "Black", hex: "#171717", available: true },
  { name: "Olive Green", hex: "#59683b", available: false },
  { name: "Natural", hex: "#e8d6bd", available: false },
  { name: "Blue", hex: "#32618e", available: false },
  { name: "Grey", hex: "#a7a7a7", available: false },
];

export default function Ananga360Showroom() {
  const [angleIndex, setAngleIndex] = useState(0);
  const [fit, setFit] = useState("Regular Fit");
  const [color, setColor] = useState("Black");
  const selected = angles[angleIndex];

  const move = (direction: number) =>
    setAngleIndex((current) => (current + direction + angles.length) % angles.length);

  return (
    <main className="ananga-studio">
      <div className="ananga-studio-top">
        <div className="ananga-studio-title">
          <h1>T-SHIRT <span>STUDIO</span></h1>
          <p>WEAR THE UNSEEN</p>
        </div>

        <div className="ananga-studio-layout">
          <aside className="ananga-fit-panel">
            <h2>CHOOSE YOUR FIT</h2>
            <p className="ananga-fit-subtitle">SELECT A STYLE</p>

            <button className={`ananga-fit-card ${fit === "Regular Fit" ? "selected" : ""}`} onClick={() => setFit("Regular Fit")}>
              <span className="ananga-fit-number">01</span>
              {fit === "Regular Fit" && <span className="ananga-fit-check">✓</span>}
              <strong>Regular Fit</strong>
              <span>Relaxed everyday comfort</span>
            </button>

            <button className={`ananga-fit-card ${fit === "Slim Fit" ? "selected" : ""}`} onClick={() => setFit("Slim Fit")}>
              <span className="ananga-fit-number">02</span>
              {fit === "Slim Fit" && <span className="ananga-fit-check">✓</span>}
              <strong>Slim Fit</strong>
              <span>A closer, tailored silhouette</span>
            </button>
          </aside>

          <section className="ananga-display-column">
            <div className="ananga-main-display">
              <div className="ananga-angle-pill"><b>{selected.degree}°</b><span>{selected.label}</span></div>
              <img
                className="ananga-main-model"
                src={`/model/black/regular/${selected.file}`}
                alt={`ANANGA ${fit.toLowerCase()} black T-shirt at ${selected.degree} degrees`}
                draggable="false"
              />
              <button className="ananga-arrow ananga-arrow-left" aria-label="Previous angle" onClick={() => move(-1)}>‹</button>
              <button className="ananga-arrow ananga-arrow-right" aria-label="Next angle" onClick={() => move(1)}>›</button>
              <div className="ananga-rotate-hint"><span>360° VIEW</span><div className="ananga-rotate-ellipse">↻</div></div>
            </div>

            <div className="ananga-angle-strip">
              {angles.map((angle, index) => (
                <button key={angle.file} className={`ananga-angle-thumb ${index === angleIndex ? "active" : ""}`} onClick={() => setAngleIndex(index)} aria-label={`View ${angle.degree} degrees`}>
                  <img src={`/model/black/regular/${angle.file}`} alt={`${angle.degree} degree view`} draggable="false" />
                  <span>{angle.degree}°</span>
                </button>
              ))}
              <button className="ananga-360-label" onClick={() => setAngleIndex((angleIndex + 1) % angles.length)}>360° <small>VIEW ↻</small></button>
            </div>
          </section>
        </div>

        <div className="ananga-color-row">
          <div className="ananga-color-label"><b>COLOUR :</b> <span>{color}</span></div>
          <div className="ananga-color-swatches">
            {colors.map((item) => (
              <button
                key={item.name}
                className={`ananga-swatch ${color === item.name ? "active" : ""} ${!item.available ? "unavailable" : ""}`}
                style={{ backgroundColor: item.hex }}
                title={`${item.name}${item.available ? "" : " (images not available yet)"}`}
                aria-label={item.name}
                disabled={!item.available}
                onClick={() => setColor(item.name)}
              />
            ))}
          </div>
          <p className="ananga-color-note">Only Black model images are currently available.</p>
        </div>
      </div>
    </main>
  );
}
