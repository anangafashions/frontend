/**
 * ANANGA Glass Pedestal Studio — configuration & pure helpers.
 *
 * This module is intentionally framework-free (no React, no path aliases, only
 * erasable TypeScript syntax) so it can be unit-tested directly with
 * `node --test` (see tests/pedestal-studio.test.mjs).
 */

export type FitId = "regular" | "slim";
export type SizeCode = "S" | "M" | "L" | "XL";

export type StudioColour = {
  id: number;
  name: string;
  /** Short label shown in the colour dock */
  label: string;
  /** Fabric colour used to recolour the avatar's T-shirt */
  hex: string;
  /** Flat product photo shown in the dock + action bar */
  teeImage: string;
};

export type StudioSize = { id: number; code: SizeCode };

export type StudioAngle = {
  degrees: number;
  label: string;
  file: string;
};

export type StudioFit = { id: FitId; label: string; description: string };

/** Product being merchandised in the studio. */
export const STUDIO_PRODUCT = {
  productId: 1,
  name: "Essential Tee",
  price: 1299,
  currency: "INR",
} as const;

/**
 * Base folder for the 8 rotation frames. The frames are photographed in black
 * and recoloured on the client by `processModelFrame`.
 * Drop higher-resolution / full-length frames here (same filenames) to upgrade
 * the studio without code changes.
 */
export const FRAME_BASE_PATH = "/model/black/regular";

export const STUDIO_COLOURS: readonly StudioColour[] = [
  { id: 1, name: "Black", label: "Black", hex: "#1e1f21", teeImage: "/tshirt-studio/tee-black.png" },
  { id: 2, name: "Olive Green", label: "Olive", hex: "#566b39", teeImage: "/tshirt-studio/tee-olive.png" },
  { id: 3, name: "Beige", label: "Beige", hex: "#e4cfa9", teeImage: "/tshirt-studio/tee-beige.png" },
  { id: 4, name: "Blue", label: "Blue", hex: "#255e9e", teeImage: "/tshirt-studio/tee-navy.png" },
];

export const STUDIO_SIZES: readonly StudioSize[] = [
  { id: 1, code: "S" },
  { id: 2, code: "M" },
  { id: 3, code: "L" },
  { id: 4, code: "XL" },
];

export const STUDIO_FITS: readonly StudioFit[] = [
  { id: "regular", label: "Regular Fit", description: "Relaxed everyday comfort" },
  { id: "slim", label: "Slim Fit", description: "A closer, tailored silhouette" },
];

export const STUDIO_ANGLES: readonly StudioAngle[] = [
  { degrees: 0, label: "Front", file: "0_front" },
  { degrees: 45, label: "Front Right", file: "45_front_right" },
  { degrees: 90, label: "Right", file: "90_right" },
  { degrees: 135, label: "Back Right", file: "135_back_right" },
  { degrees: 180, label: "Back", file: "180_back" },
  { degrees: 225, label: "Back Left", file: "225_back_left" },
  { degrees: 270, label: "Left", file: "270_left" },
  { degrees: 315, label: "Front Left", file: "315_front_left" },
];

/** Position of the chest "A" logo on the 0° frame, as a fraction of the frame. */
export const LOGO_ANCHOR = { x: 0.641, y: 0.434 } as const;

/** Magnification used by the fabric-zoom loupe. */
export const LOUPE_ZOOM = 2.4;
/** Loupe diameter as a fraction of the model frame width (must match CSS `.ps-loupe { width }`). */
export const LOUPE_DIAMETER = 0.3;

/** Milliseconds between frames during the one-click 360° spin. */
export const SPIN_STEP_MS = 320;

/** Horizontal drag distance (px) that advances one angle. */
export const DRAG_STEP_PX = 34;

/** Wraps any integer index into the valid angle range. */
export function wrapAngleIndex(index: number, total: number = STUDIO_ANGLES.length): number {
  if (total <= 0) return 0;
  return ((Math.trunc(index) % total) + total) % total;
}

export function framePath(angleIndex: number): string {
  const angle = STUDIO_ANGLES[wrapAngleIndex(angleIndex)];
  return `${FRAME_BASE_PATH}/${angle.file}.webp`;
}

/**
 * Deterministic client-side variant id for fit × colour × size.
 *
 * NOTE: Replace with the real variant id from the product API once the
 * T-shirt variants are published in the catalogue.
 */
export function buildVariantId(fit: FitId, colourId: number, sizeId: number): number {
  const fitOffset = fit === "slim" ? 100 : 0;
  return 1000 + fitOffset + colourId * 10 + sizeId;
}

export function formatPrice(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/**
 * Background-size / background-position (percent strings) that place point
 * (x, y) of the frame at the centre of the loupe.
 *
 * Units are fractions of the model frame width: loupe diameter D, scaled image
 * size S = zoom. CSS percentage positioning aligns p% of the image with p% of
 * the box, so offset = p · (D − S) ⇒ p = (D/2 − x·S) / (D − S).
 */
export function computeLoupeBackground(
  x: number,
  y: number,
  zoom: number = LOUPE_ZOOM,
  diameter: number = LOUPE_DIAMETER
): { size: string; position: string } {
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const px = clamp01(x);
  const py = clamp01(y);
  const denom = diameter - zoom;
  const toPercent = (v: number) => ((diameter / 2 - v * zoom) / denom) * 100;
  return {
    size: `${(zoom / diameter) * 100}%`,
    position: `${toPercent(px).toFixed(3)}% ${toPercent(py).toFixed(3)}%`,
  };
}
