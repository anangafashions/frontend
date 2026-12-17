"use client";

import { useEffect, useState } from "react";
import { processModelFrame, type GarmentKind } from "@/lib/studioImageProcessor";
import {
  STUDIO_ANGLES,
  STUDIO_COLOURS,
  framePath,
  type FitId,
  type StudioColour,
} from "./studioConfig";

type FrameSet = { key: string; frames: string[] };

function garmentFramePath(garmentKind: GarmentKind, angleIndex: number): string {
  const angle = STUDIO_ANGLES[angleIndex % STUDIO_ANGLES.length];
  if (garmentKind === "hoodie") {
    return `/model/hoodie/black/regular/${angle.file}.jpg`;
  }
  if (garmentKind === "polo") {
    if (angle.degrees === 0) return "/model/polo/black/slim/0_front.jpg";
    if (angle.degrees === 90) return "/model/polo/black/slim/90_right.jpg";
    return framePath(angleIndex);
  }
  return framePath(angleIndex);
}

function frameSetKey(
  colour: StudioColour,
  fit: FitId,
  garmentKind: GarmentKind
): string {
  return `${garmentKind}::${colour.id}::${colour.hex}::${fit}`;
}

function buildFrameSet(
  colour: StudioColour,
  fit: FitId,
  garmentKind: GarmentKind
): Promise<string[]> {
  return Promise.all(
    STUDIO_ANGLES.map((_, index) => {
      const src = garmentFramePath(garmentKind, index);
      return processModelFrame(
        src,
        colour.name,
        colour.hex,
        fit,
        garmentKind
      ).catch(() => src);
    })
  );
}

/**
 * Returns all 8 processed, background-free 360° avatar frames for
 * `colour`, `fit`, and `garmentKind` (T-Shirts, Hoodies, and Polos).
 */
export function useStudioFrames(
  colour: StudioColour,
  fit: FitId = "regular",
  garmentKind: GarmentKind = "tshirt"
) {
  const [frameSet, setFrameSet] = useState<FrameSet | null>(null);
  const [failed, setFailed] = useState(false);

  const currentKey = frameSetKey(colour, fit, garmentKind);

  useEffect(() => {
    let cancelled = false;
    buildFrameSet(colour, fit, garmentKind)
      .then((frames) => {
        if (cancelled) return;
        setFrameSet({ key: currentKey, frames });
        setFailed(false);
      })
      .catch((error: unknown) => {
        console.error("ANANGA studio: unable to prepare model frames", error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [colour, fit, garmentKind, currentKey]);

  const hasFrames = frameSet !== null;

  // Warm the cache for common colours once the first set has rendered.
  useEffect(() => {
    if (!hasFrames) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      for (const other of STUDIO_COLOURS) {
        if (cancelled) return;
        try {
          await buildFrameSet(other, fit, garmentKind);
        } catch {
          /* best effort */
        }
      }
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hasFrames, fit, garmentKind]);

  return {
    frames: frameSet?.frames ?? [],
    isReady: frameSet?.key === currentKey,
    hasFrames,
    failed,
  };
}
