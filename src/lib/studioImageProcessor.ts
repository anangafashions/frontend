"use client";

/**
 * Client-side Canvas processor for ANANGA T-Shirt Studio.
 *
 * 1. Strips outer border crop lines and the baked-in top-left angle pill (plus any trailing speckles).
 * 2. Two-zone exterior flood-fill of the grey studio backdrop + enclosed arm-to-torso gaps.
 * 3. Seamlessly inpaints/removes the baked-in 'A' chest emblem on front-facing frames.
 * 4. Connected-component flood-fill from the central torso so ONLY the T-shirt fabric is recolored
 *    to match the selected S3 colour.
 * 5. Composites the authentic ANANGA chest wordmark with angle-aware perspective and light/dark
 *    fabric contrast, and applies torso-only waist tapering for Slim Fit (keeping head/face natural).
 */

const processedCache = new Map<string, string>();
const loadedImageCache = new Map<string, HTMLImageElement>();

type ChestLogoPatch = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  scaleX: number;
  skewY: number;
  fontSizeRatio: number;
};

function getChestLogoPatch(src: string): ChestLogoPatch | null {
  if (src.includes("0_front")) {
    return {
      cx: 0.641,
      cy: 0.436,
      rx: 0.032,
      ry: 0.026,
      scaleX: 1.0,
      skewY: 0.0,
      fontSizeRatio: 0.0205,
    };
  }
  if (src.includes("45_front_right")) {
    return {
      cx: 0.688,
      cy: 0.440,
      rx: 0.028,
      ry: 0.024,
      scaleX: 0.72,
      skewY: 0.08,
      fontSizeRatio: 0.0195,
    };
  }
  if (src.includes("315_front_left")) {
    return {
      cx: 0.562,
      cy: 0.425,
      rx: 0.030,
      ry: 0.025,
      scaleX: 0.88,
      skewY: -0.06,
      fontSizeRatio: 0.020,
    };
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = loadedImageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      loadedImageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Inpaints the baked-in white 'A' emblem by sampling dark surrounding fabric
 * pixels from the perimeter ring of the chest patch.
 */
function eraseBakedChestLogo(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  patch: ChestLogoPatch
): void {
  const minX = Math.max(0, Math.floor((patch.cx - patch.rx) * w));
  const maxX = Math.min(w - 1, Math.ceil((patch.cx + patch.rx) * w));
  const minY = Math.max(0, Math.floor((patch.cy - patch.ry) * h));
  const maxY = Math.min(h - 1, Math.ceil((patch.cy + patch.ry) * h));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const onRing =
        x <= minX + 2 || x >= maxX - 2 || y <= minY + 2 || y >= maxY - 2;
      if (!onRing) continue;
      const p = (y * w + x) * 4;
      const luma = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      if (luma < 65) {
        sumR += data[p];
        sumG += data[p + 1];
        sumB += data[p + 2];
        count++;
      }
    }
  }

  if (count === 0) return;
  const fillR = sumR / count;
  const fillG = sumG / count;
  const fillB = sumB / count;
  const fillLuma = 0.299 * fillR + 0.587 * fillG + 0.114 * fillB;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = (y * w + x) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const diff = luma - fillLuma;
      if (diff > 10) {
        const blend = Math.min(1, diff / 28);
        data[p] = clampByte(r * (1 - blend) + fillR * blend);
        data[p + 1] = clampByte(g * (1 - blend) + fillG * blend);
        data[p + 2] = clampByte(b * (1 - blend) + fillB * blend);
      }
    }
  }
}

/**
 * Applies a subtle torso-only horizontal taper for Slim Fit so the T-shirt
 * fits closer at the waist/ribs while keeping the avatar's head and face 100% natural.
 */
function applySlimFitTorsoTaper(
  data: Uint8ClampedArray,
  w: number,
  h: number
): void {
  const copy = new Uint8ClampedArray(data);
  const startY = Math.floor(h * 0.34);
  const endY = Math.floor(h * 0.84);
  const centerX = w * 0.5;
  const maxPinch = 0.045;

  for (let y = startY; y < endY; y++) {
    const t = (y - startY) / (endY - startY);
    // Smooth bell curve peaking around mid-torso/waist
    const weight = Math.sin(t * Math.PI);
    const scale = 1 - maxPinch * weight;

    for (let x = 0; x < w; x++) {
      const srcX = centerX + (x - centerX) / scale;
      const dstP = (y * w + x) * 4;

      if (srcX < 0 || srcX >= w - 1) {
        data[dstP + 3] = 0;
        continue;
      }

      const x0 = Math.floor(srcX);
      const frac = srcX - x0;
      const p0 = (y * w + x0) * 4;
      const p1 = (y * w + x0 + 1) * 4;

      data[dstP] = clampByte(copy[p0] * (1 - frac) + copy[p1] * frac);
      data[dstP + 1] = clampByte(copy[p0 + 1] * (1 - frac) + copy[p1 + 1] * frac);
      data[dstP + 2] = clampByte(copy[p0 + 2] * (1 - frac) + copy[p1 + 2] * frac);
      data[dstP + 3] = clampByte(copy[p0 + 3] * (1 - frac) + copy[p1 + 3] * frac);
    }
  }
}

/**
 * Draws the authentic ANANGA chest wordmark onto the T-shirt fabric with
 * realistic ink contrast (light ink on dark tees, dark ink on light tees).
 */
function drawAnangaChestWordmark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  patch: ChestLogoPatch,
  colourHex: string,
  colourName: string
): void {
  const [r, g, b] = hexToRgb(colourHex);
  const isBlack = colourName.toLowerCase() === "black";
  const luma = isBlack ? 24 : 0.299 * r + 0.587 * g + 0.114 * b;
  const isLightFabric = luma > 145;

  const fontSize = Math.max(8, Math.round(w * patch.fontSizeRatio));
  const x = patch.cx * w;
  const y = patch.cy * h;

  ctx.save();
  ctx.translate(x, y);
  ctx.transform(patch.scaleX, patch.skewY, 0, 1, 0, 0);

  ctx.font = `600 ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Subtle fabric-blended ink with tracked uppercase letters matching ANANGA garments
  const letters = "ANANGA".split("");
  const letterSpacing = fontSize * 0.16;
  const widths = letters.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, width) => acc + width, 0) +
    letterSpacing * (letters.length - 1);

  ctx.fillStyle = isLightFabric
    ? "rgba(32, 30, 27, 0.86)"
    : "rgba(244, 242, 238, 0.90)";
  ctx.shadowColor = isLightFabric
    ? "rgba(255, 255, 255, 0.22)"
    : "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 1;

  let cursorX = -totalWidth / 2;
  letters.forEach((ch, idx) => {
    const chWidth = widths[idx];
    ctx.fillText(ch, cursorX + chWidth / 2, 0);
    cursorX += chWidth + letterSpacing;
  });

  ctx.restore();
}

/**
 * Draws a realistic, folded-down curved Polo collar (with overhead fold highlight,
 * cylindrical shading, underside cast shadow, and subtle front placket on 45°/315°)
 * onto legacy .webp fallback frames.
 */
function drawPoloCollarOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  src: string,
  colourHex: string,
  colourName: string
): void {
  const isBlack = colourName.toLowerCase() === "black";
  const [rawR, rawG, rawB] = isBlack ? [30, 31, 34] : hexToRgb(colourHex);

  const shadeColor = (mult: number, alpha = 1) =>
    `rgba(${clampByte(rawR * mult)}, ${clampByte(rawG * mult)}, ${clampByte(rawB * mult)}, ${alpha})`;

  /**
   * Draws a smooth curved folded-down back/side polo collar leaf with:
   * - natural neck skin visible above the collar fold
   * - rounded upper fold highlight
   * - cylindrical left-right studio shading
   * - soft shadow cast onto the upper back below the collar leaf
   */
  const drawCurvedBackCollar = (
    topLeft: [number, number],
    topCtrl: [number, number],
    topRight: [number, number],
    botRight: [number, number],
    botCtrl: [number, number],
    botLeft: [number, number]
  ) => {
    const minX = Math.min(topLeft[0], botLeft[0]) * w;
    const maxX = Math.max(topRight[0], botRight[0]) * w;
    const minY = Math.min(topLeft[1], topCtrl[1], topRight[1]) * h;
    const maxY = Math.max(botLeft[1], botCtrl[1], botRight[1]) * h;

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(topLeft[0] * w, topLeft[1] * h);
      ctx.quadraticCurveTo(topCtrl[0] * w, topCtrl[1] * h, topRight[0] * w, topRight[1] * h);
      ctx.quadraticCurveTo(
        ((topRight[0] + botRight[0]) * 0.5 + 0.004) * w,
        ((topRight[1] + botRight[1]) * 0.5) * h,
        botRight[0] * w,
        botRight[1] * h
      );
      ctx.quadraticCurveTo(botCtrl[0] * w, botCtrl[1] * h, botLeft[0] * w, botLeft[1] * h);
      ctx.quadraticCurveTo(
        ((topLeft[0] + botLeft[0]) * 0.5 - 0.004) * w,
        ((topLeft[1] + botLeft[1]) * 0.5) * h,
        topLeft[0] * w,
        topLeft[1] * h
      );
      ctx.closePath();
    };

    ctx.save();
    // 1. Soft cast shadow underneath the folded collar leaf onto the upper back
    tracePath();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = Math.max(5, w * 0.014);
    ctx.shadowOffsetY = Math.max(2.5, h * 0.006);

    // Base vertical fold gradient (lighter rounded crest at top, deeper toward lower edge)
    const vGrad = ctx.createLinearGradient(0, minY, 0, maxY);
    vGrad.addColorStop(0.0, shadeColor(0.76));
    vGrad.addColorStop(0.22, shadeColor(0.96));
    vGrad.addColorStop(0.62, shadeColor(0.82));
    vGrad.addColorStop(1.0, shadeColor(0.68));
    ctx.fillStyle = vGrad;
    ctx.fill();

    // 2. Cylindrical left-to-right shading clipped inside the collar leaf
    ctx.shadowColor = "transparent";
    ctx.clip();
    const hGrad = ctx.createLinearGradient(minX, 0, maxX, 0);
    hGrad.addColorStop(0.0, "rgba(0, 0, 0, 0.24)");
    hGrad.addColorStop(0.25, "rgba(255, 255, 255, 0.06)");
    hGrad.addColorStop(0.55, "rgba(255, 255, 255, 0.10)");
    hGrad.addColorStop(0.80, "rgba(0, 0, 0, 0.08)");
    hGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.26)");
    ctx.fillStyle = hGrad;
    ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);

    // 3. Subtle knit ribbing / top-fold crease highlight
    ctx.beginPath();
    ctx.moveTo(topLeft[0] * w, (topLeft[1] + 0.005) * h);
    ctx.quadraticCurveTo(
      topCtrl[0] * w,
      (topCtrl[1] + 0.005) * h,
      topRight[0] * w,
      (topRight[1] + 0.005) * h
    );
    ctx.lineWidth = Math.max(1.2, h * 0.0035);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.stroke();

    // 4. Subtle dark seam line along the very bottom edge of the collar
    ctx.beginPath();
    ctx.moveTo(botLeft[0] * w, botLeft[1] * h);
    ctx.quadraticCurveTo(botCtrl[0] * w, botCtrl[1] * h, botRight[0] * w, botRight[1] * h);
    ctx.lineWidth = Math.max(1, h * 0.0028);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.stroke();
    ctx.restore();
  };

  const fillLeaf = (points: Array<[number, number]>, lightMult: number, darkMult: number) => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, py] of points) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    ctx.save();
    ctx.beginPath();
    points.forEach(([px, py], idx) => {
      if (idx === 0) ctx.moveTo(px * w, py * h);
      else ctx.lineTo(px * w, py * h);
    });
    ctx.closePath();

    ctx.shadowColor = "rgba(0, 0, 0, 0.36)";
    ctx.shadowBlur = Math.max(4, w * 0.01);
    ctx.shadowOffsetY = Math.max(2, h * 0.004);

    const grad = ctx.createLinearGradient(0, minY * h, 0, maxY * h);
    grad.addColorStop(0, shadeColor(lightMult));
    grad.addColorStop(0.55, shadeColor((lightMult + darkMult) * 0.5));
    grad.addColorStop(1, shadeColor(darkMult));
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(1, w * 0.002);
    ctx.strokeStyle = shadeColor(Math.max(0.35, darkMult - 0.16), 0.65);
    ctx.stroke();
    ctx.restore();
  };

  const drawPlacket = (xTop: number, yTop: number, xBot: number, yBot: number) => {
    const placketW = w * 0.022;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTop * w - placketW * 0.5, yTop * h);
    ctx.lineTo(xTop * w + placketW * 0.5, yTop * h);
    ctx.lineTo(xBot * w + placketW * 0.45, yBot * h);
    ctx.lineTo(xBot * w - placketW * 0.45, yBot * h);
    ctx.closePath();
    ctx.fillStyle = shadeColor(0.82);
    ctx.fill();
    ctx.lineWidth = Math.max(1, w * 0.0018);
    ctx.strokeStyle = shadeColor(0.52, 0.65);
    ctx.stroke();

    for (const t of [0.36, 0.72]) {
      const bx = (xTop + (xBot - xTop) * t) * w;
      const by = (yTop + (yBot - yTop) * t) * h;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2, w * 0.0045), 0, Math.PI * 2);
      ctx.fillStyle = shadeColor(0.45);
      ctx.fill();
      ctx.strokeStyle = shadeColor(1.05, 0.35);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  };

  if (src.includes("180_back")) {
    // Sits cleanly below the hairline (top ~0.258) and drapes down onto the upper back (~0.312)
    drawCurvedBackCollar(
      [0.464, 0.262],
      [0.530, 0.254],
      [0.596, 0.262],
      [0.620, 0.296],
      [0.530, 0.314],
      [0.440, 0.296]
    );
  } else if (src.includes("225_back_left")) {
    drawCurvedBackCollar(
      [0.514, 0.262],
      [0.578, 0.253],
      [0.640, 0.260],
      [0.662, 0.295],
      [0.578, 0.313],
      [0.494, 0.296]
    );
  } else if (src.includes("135_back_right")) {
    drawCurvedBackCollar(
      [0.478, 0.260],
      [0.536, 0.253],
      [0.594, 0.263],
      [0.612, 0.298],
      [0.534, 0.312],
      [0.456, 0.294]
    );
  } else if (src.includes("270_left")) {
    drawCurvedBackCollar(
      [0.636, 0.258],
      [0.594, 0.274],
      [0.550, 0.304],
      [0.534, 0.338],
      [0.592, 0.318],
      [0.654, 0.292]
    );
  } else if (src.includes("45_front_right")) {
    drawPlacket(0.602, 0.326, 0.615, 0.418);
    fillLeaf(
      [
        [0.486, 0.264],
        [0.538, 0.288],
        [0.602, 0.326],
        [0.554, 0.344],
        [0.495, 0.312],
        [0.472, 0.286],
      ],
      0.94,
      0.68
    );
    fillLeaf(
      [
        [0.622, 0.286],
        [0.642, 0.312],
        [0.636, 0.342],
        [0.602, 0.326],
      ],
      0.88,
      0.62
    );
  } else if (src.includes("315_front_left")) {
    drawPlacket(0.510, 0.328, 0.502, 0.420);
    fillLeaf(
      [
        [0.606, 0.264],
        [0.622, 0.286],
        [0.562, 0.346],
        [0.510, 0.328],
        [0.568, 0.288],
      ],
      0.94,
      0.68
    );
    fillLeaf(
      [
        [0.486, 0.286],
        [0.510, 0.328],
        [0.472, 0.342],
        [0.466, 0.310],
      ],
      0.88,
      0.62
    );
  }
}

export type GarmentKind = "tshirt" | "hoodie" | "polo";

export async function processModelFrame(
  src: string,
  colourName: string,
  colourHex: string,
  fit: "regular" | "slim" = "regular",
  garmentKind: GarmentKind = "tshirt"
): Promise<string> {
  const cacheKey = `v9::${garmentKind}::${src}::${colourName}::${colourHex}::${fit}`;
  const cached = processedCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadImage(src);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const total = w * h;

  // Sample neutral grey studio backdrop from upper-right safe spot
  const sampleX = Math.floor(w * 0.88);
  const sampleY = Math.floor(h * 0.12);
  const sampleIdx = (sampleY * w + sampleX) * 4;
  const bgR = data[sampleIdx];
  const bgG = data[sampleIdx + 1];
  const bgB = data[sampleIdx + 2];

  // Outer crop margins & top-left badge strip apply to the legacy .webp frames
  const isLegacyWebp = src.endsWith(".webp");
  const marginL = isLegacyWebp ? Math.floor(w * 0.048) : 2;
  const marginR = isLegacyWebp ? Math.floor(w * 0.952) : w - 2;
  const marginT = isLegacyWebp ? Math.floor(h * 0.042) : 2;

  // Baked-in top-left angle pill bounds (only present on legacy .webp frames)
  const badgeMaxX = isLegacyWebp ? Math.floor(w * 0.445) : 0;
  const badgeMaxY = isLegacyWebp ? Math.floor(h * 0.145) : 0;
  const trouserLineY = Math.floor(h * 0.80);

  const isBgLike = (pIdx: number, y: number): boolean => {
    const i = pIdx * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);

    if (y < trouserLineY) {
      return sat <= 17 && dist <= 96 && maxC >= 122;
    }
    return sat <= 12 && dist <= 56 && maxC >= 145;
  };

  // 1. Flood-fill exterior background from top, left, right (never bottom)
  const isBackground = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const markBg = (idx: number) => {
    if (!isBackground[idx]) {
      isBackground[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (
        x < marginL ||
        x >= marginR ||
        y < marginT ||
        (x < badgeMaxX && y < badgeMaxY)
      ) {
        markBg(y * w + x);
      }
    }
  }

  for (let x = marginL; x < marginR; x++) {
    const idx = marginT * w + x;
    if (isBgLike(idx, marginT)) markBg(idx);
  }
  for (let y = marginT; y < h; y++) {
    const idxL = y * w + marginL;
    const idxR = y * w + (marginR - 1);
    if (isBgLike(idxL, y)) markBg(idxL);
    if (isBgLike(idxR, y)) markBg(idxR);
  }

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % w;
    const cy = (curr - cx) / w;

    if (cx > marginL) {
      const n = curr - 1;
      if (!isBackground[n] && isBgLike(n, cy)) markBg(n);
    }
    if (cx < marginR - 1) {
      const n = curr + 1;
      if (!isBackground[n] && isBgLike(n, cy)) markBg(n);
    }
    if (cy > marginT) {
      const n = curr - w;
      if (!isBackground[n] && isBgLike(n, cy - 1)) markBg(n);
    }
    if (cy < h - 1) {
      const n = curr + w;
      if (!isBackground[n] && isBgLike(n, cy + 1)) markBg(n);
    }
  }

  // 1b. Remove enclosed neutral-grey arm-to-torso gaps (e.g. 0°, 180°, 315° poses)
  const gapMinY = Math.floor(h * 0.45);
  const gapMaxY = Math.floor(h * 0.85);
  const gapVisited = new Uint8Array(total);

  const isEnclosedGapPixel = (pIdx: number): boolean => {
    if (isBackground[pIdx]) return false;
    const i = pIdx * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return sat <= 13 && Math.abs(r - b) <= 10 && maxC >= 145 && dist <= 75;
  };

  for (let y = gapMinY; y < gapMaxY; y++) {
    for (let x = marginL; x < marginR; x++) {
      const start = y * w + x;
      if (gapVisited[start] || !isEnclosedGapPixel(start)) continue;

      let gHead = 0;
      let gTail = 0;
      gapVisited[start] = 1;
      queue[gTail++] = start;

      while (gHead < gTail) {
        const curr = queue[gHead++];
        const cx = curr % w;
        const cy = (curr - cx) / w;

        if (cx > marginL) {
          const n = curr - 1;
          if (!gapVisited[n] && isEnclosedGapPixel(n)) {
            gapVisited[n] = 1;
            queue[gTail++] = n;
          }
        }
        if (cx < marginR - 1) {
          const n = curr + 1;
          if (!gapVisited[n] && isEnclosedGapPixel(n)) {
            gapVisited[n] = 1;
            queue[gTail++] = n;
          }
        }
        if (cy > gapMinY) {
          const n = curr - w;
          if (!gapVisited[n] && isEnclosedGapPixel(n)) {
            gapVisited[n] = 1;
            queue[gTail++] = n;
          }
        }
        if (cy < gapMaxY) {
          const n = curr + w;
          if (!gapVisited[n] && isEnclosedGapPixel(n)) {
            gapVisited[n] = 1;
            queue[gTail++] = n;
          }
        }
      }

      if (gTail >= 30) {
        for (let k = 0; k < gTail; k++) {
          isBackground[queue[k]] = 1;
        }
      }
    }
  }

  // Clean up any tiny isolated speckles in the upper-left pill area
  const speckMaxX = Math.floor(w * 0.46);
  const speckMaxY = Math.floor(h * 0.17);
  for (let y = marginT; y < speckMaxY; y++) {
    for (let x = marginL; x < speckMaxX; x++) {
      const idx = y * w + x;
      if (isBackground[idx]) continue;
      let bgCount = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && isBackground[ny * w + nx]) {
            bgCount++;
          }
        }
      }
      if (bgCount >= 14) {
        isBackground[idx] = 1;
      }
    }
  }

  // Apply alpha + soft 1px anti-alias feather & halo decontamination
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (isBackground[idx]) {
        data[p + 3] = 0;
        continue;
      }
      let bgNeighbors = 0;
      if (x > 0 && isBackground[idx - 1]) bgNeighbors++;
      if (x < w - 1 && isBackground[idx + 1]) bgNeighbors++;
      if (y > 0 && isBackground[idx - w]) bgNeighbors++;
      if (y < h - 1 && isBackground[idx + w]) bgNeighbors++;

      if (bgNeighbors > 0) {
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        if (sat <= 15 && maxC >= 145) {
          data[p + 3] = bgNeighbors >= 2 ? 40 : 110;
        } else {
          data[p + 3] = bgNeighbors >= 2 ? 150 : 215;
        }
      }
    }
  }

  // 2. Erase baked-in 'A' chest emblem on legacy .webp frames before recoloring
  const logoPatch = isLegacyWebp ? getChestLogoPatch(src) : null;
  if (logoPatch) {
    eraseBakedChestLogo(data, w, h, logoPatch);
  }

  // 3. Connected-component garment recoloring (for non-black colours)
  if (colourName.toLowerCase() !== "black") {
    const [targetR, targetG, targetB] = hexToRgb(colourHex);
    const targetLuma = 0.299 * targetR + 0.587 * targetG + 0.114 * targetB;
    const isLightTarget = targetLuma > 155;

    // Hoodies include the hood around the neck (0.22h); polos include the collar (0.25h)
    const shirtMinY =
      garmentKind === "hoodie"
        ? Math.floor(h * 0.22)
        : garmentKind === "polo"
          ? Math.floor(h * 0.25)
          : Math.floor(h * 0.275);
    const shirtMaxY = Math.floor(h * 0.89);

    const isShirtFabric = (idx: number): boolean => {
      if (isBackground[idx]) return false;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const isSkin = r - b > 14 && r > 85;
      return !isSkin && luma <= 116 && sat <= 30;
    };

    const isShirt = new Uint8Array(total);
    let sHead = 0;
    let sTail = 0;

    const seedMinX = Math.floor(w * 0.42);
    const seedMaxX = Math.floor(w * 0.58);
    const seedMinY = Math.floor(h * 0.36);
    const seedMaxY = Math.floor(h * 0.62);

    for (let y = seedMinY; y <= seedMaxY; y++) {
      for (let x = seedMinX; x <= seedMaxX; x++) {
        const idx = y * w + x;
        if (!isShirt[idx] && isShirtFabric(idx)) {
          isShirt[idx] = 1;
          queue[sTail++] = idx;
        }
      }
    }

    while (sHead < sTail) {
      const curr = queue[sHead++];
      const cx = curr % w;
      const cy = (curr - cx) / w;

      if (cx > marginL) {
        const n = curr - 1;
        if (!isShirt[n] && isShirtFabric(n)) {
          isShirt[n] = 1;
          queue[sTail++] = n;
        }
      }
      if (cx < marginR - 1) {
        const n = curr + 1;
        if (!isShirt[n] && isShirtFabric(n)) {
          isShirt[n] = 1;
          queue[sTail++] = n;
        }
      }
      if (cy > shirtMinY) {
        const n = curr - w;
        if (!isShirt[n] && isShirtFabric(n)) {
          isShirt[n] = 1;
          queue[sTail++] = n;
        }
      }
      if (cy < shirtMaxY) {
        const n = curr + w;
        if (!isShirt[n] && isShirtFabric(n)) {
          isShirt[n] = 1;
          queue[sTail++] = n;
        }
      }
    }

    // Morphological 1px closing: fill stray interior pinholes along seams
    const closedShirt = new Uint8Array(isShirt);
    for (let y = shirtMinY + 1; y < shirtMaxY - 1; y++) {
      for (let x = marginL + 1; x < marginR - 1; x++) {
        const idx = y * w + x;
        if (isShirt[idx] || isBackground[idx]) continue;
        let shirtNeighbors = 0;
        if (isShirt[idx - 1]) shirtNeighbors++;
        if (isShirt[idx + 1]) shirtNeighbors++;
        if (isShirt[idx - w]) shirtNeighbors++;
        if (isShirt[idx + w]) shirtNeighbors++;
        if (isShirt[idx - w - 1]) shirtNeighbors++;
        if (isShirt[idx - w + 1]) shirtNeighbors++;
        if (isShirt[idx + w - 1]) shirtNeighbors++;
        if (isShirt[idx + w + 1]) shirtNeighbors++;
        if (shirtNeighbors >= 5) {
          closedShirt[idx] = 1;
        }
      }
    }

    // Build a smooth floating-point garment alpha map (core = 1.0, 1-2px boundary = feathered)
    const shirtAlpha = new Float32Array(total);
    for (let y = shirtMinY; y <= shirtMaxY; y++) {
      for (let x = marginL; x < marginR; x++) {
        const idx = y * w + x;
        if (closedShirt[idx]) {
          shirtAlpha[idx] = 1.0;
        }
      }
    }

    // Decontaminate 1-2px anti-aliased boundary pixels (collar/neck, sleeves/arms, hem/trousers)
    // where dark black-fabric pixels blended with skin or trousers in the original source image
    for (let pass = 0; pass < 2; pass++) {
      const nextAlpha = new Float32Array(shirtAlpha);
      const maxWeight = pass === 0 ? 0.88 : 0.48;
      for (let y = shirtMinY; y <= shirtMaxY; y++) {
        for (let x = marginL + 1; x < marginR - 1; x++) {
          const idx = y * w + x;
          if (shirtAlpha[idx] > 0 || isBackground[idx]) continue;

          let maxNeighbor = 0;
          if (shirtAlpha[idx - 1] > maxNeighbor) maxNeighbor = shirtAlpha[idx - 1];
          if (shirtAlpha[idx + 1] > maxNeighbor) maxNeighbor = shirtAlpha[idx + 1];
          if (shirtAlpha[idx - w] > maxNeighbor) maxNeighbor = shirtAlpha[idx - w];
          if (shirtAlpha[idx + w] > maxNeighbor) maxNeighbor = shirtAlpha[idx + w];
          if (maxNeighbor < 0.35) continue;

          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;

          // Darker boundary pixels have higher black-fabric contamination
          if (luma < 178) {
            const darkFraction = Math.min(1, Math.max(0, (178 - luma) / 118));
            nextAlpha[idx] = Math.min(maxWeight, darkFraction * maxNeighbor);
          }
        }
      }
      shirtAlpha.set(nextAlpha);
    }

    for (let y = shirtMinY; y <= shirtMaxY; y++) {
      for (let x = marginL; x < marginR; x++) {
        const idx = y * w + x;
        const edgeAlpha = shirtAlpha[idx];
        if (edgeAlpha <= 0.01) continue;

        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;

        const isCore = closedShirt[idx] === 1;
        const blend = isCore
          ? luma <= 96
            ? 1
            : Math.max(0.45, 1 - (luma - 96) / 48)
          : edgeAlpha;
        const shade = Math.min(1, Math.max(0, (luma - 16) / 62));
        const factor = isLightTarget
          ? 0.68 + 0.35 * Math.pow(shade, 0.85)
          : 0.45 + 0.66 * Math.pow(shade, 0.85);

        const newR = clampByte(targetR * factor);
        const newG = clampByte(targetG * factor);
        const newB = clampByte(targetB * factor);

        data[p] = clampByte(r * (1 - blend) + newR * blend);
        data[p + 1] = clampByte(g * (1 - blend) + newG * blend);
        data[p + 2] = clampByte(b * (1 - blend) + newB * blend);
      }
    }
  }

  // 4. For Slim Fit, gently taper only the torso/waist without distorting head/face
  if (fit === "slim") {
    applySlimFitTorsoTaper(data, w, h);
  }

  ctx.putImageData(imageData, 0, 0);

  // 5. Composite structured Polo collar on intermediate Polo angles
  if (garmentKind === "polo" && isLegacyWebp) {
    drawPoloCollarOverlay(ctx, w, h, src, colourHex, colourName);
  }

  // 6. Composite the authentic ANANGA chest wordmark onto legacy .webp frames
  if (logoPatch) {
    drawAnangaChestWordmark(ctx, w, h, logoPatch, colourHex, colourName);
  }

  const url = canvas.toDataURL("image/png");
  processedCache.set(cacheKey, url);
  return url;
}
