// Unit tests for the Glass Pedestal Studio pure helpers.
// Run with:  npm run test:studio   (uses Node's built-in test runner + type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  STUDIO_ANGLES,
  STUDIO_COLOURS,
  STUDIO_FITS,
  STUDIO_SIZES,
  LOGO_ANCHOR,
  LOUPE_DIAMETER,
  LOUPE_ZOOM,
  buildVariantId,
  computeLoupeBackground,
  formatPrice,
  framePath,
  wrapAngleIndex,
} from "../src/components/pedestal-studio/studioConfig.ts";

const PUBLIC_DIR = join(import.meta.dirname, "..", "public");

test("has 8 rotation angles in 45° steps", () => {
  assert.equal(STUDIO_ANGLES.length, 8);
  STUDIO_ANGLES.forEach((angle, index) => assert.equal(angle.degrees, index * 45));
});

test("wrapAngleIndex wraps forwards and backwards", () => {
  assert.equal(wrapAngleIndex(0), 0);
  assert.equal(wrapAngleIndex(8), 0);
  assert.equal(wrapAngleIndex(9), 1);
  assert.equal(wrapAngleIndex(-1), 7);
  assert.equal(wrapAngleIndex(-9), 7);
  assert.equal(wrapAngleIndex(3, 0), 0);
});

test("every rotation frame exists in /public", () => {
  STUDIO_ANGLES.forEach((_, index) => {
    const file = join(PUBLIC_DIR, framePath(index));
    assert.ok(existsSync(file), `missing frame: ${file}`);
  });
});

test("every colour dock image exists in /public", () => {
  STUDIO_COLOURS.forEach((colour) => {
    const file = join(PUBLIC_DIR, colour.teeImage);
    assert.ok(existsSync(file), `missing tee image: ${file}`);
    assert.match(colour.hex, /^#[0-9a-f]{6}$/i);
  });
});

test("sizes are exactly S, M, L, XL", () => {
  assert.deepEqual(
    STUDIO_SIZES.map((s) => s.code),
    ["S", "M", "L", "XL"]
  );
});

test("buildVariantId is unique for every fit × colour × size", () => {
  const ids = new Set();
  for (const fit of STUDIO_FITS) {
    for (const colour of STUDIO_COLOURS) {
      for (const size of STUDIO_SIZES) {
        ids.add(buildVariantId(fit.id, colour.id, size.id));
      }
    }
  }
  assert.equal(ids.size, STUDIO_FITS.length * STUDIO_COLOURS.length * STUDIO_SIZES.length);
});

test("formatPrice uses the rupee symbol and Indian grouping", () => {
  assert.equal(formatPrice(1299), "₹1,299");
  assert.equal(formatPrice(125000), "₹1,25,000");
});

test("loupe background centres the requested point", () => {
  const { size, position } = computeLoupeBackground(LOGO_ANCHOR.x, LOGO_ANCHOR.y);
  assert.equal(size, `${(LOUPE_ZOOM / LOUPE_DIAMETER) * 100}%`);

  // Re-derive the pixel offset (in model-width units) and check the anchor lands at the loupe centre.
  const [px, py] = position.split(" ").map((v) => parseFloat(v) / 100);
  const offsetX = px * (LOUPE_DIAMETER - LOUPE_ZOOM);
  const offsetY = py * (LOUPE_DIAMETER - LOUPE_ZOOM);
  assert.ok(Math.abs(offsetX + LOGO_ANCHOR.x * LOUPE_ZOOM - LOUPE_DIAMETER / 2) < 1e-4);
  assert.ok(Math.abs(offsetY + LOGO_ANCHOR.y * LOUPE_ZOOM - LOUPE_DIAMETER / 2) < 1e-4);
});

test("loupe background clamps out-of-range points", () => {
  assert.deepEqual(computeLoupeBackground(-1, 2), computeLoupeBackground(0, 1));
});
