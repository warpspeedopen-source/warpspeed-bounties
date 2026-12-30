/**
 * Pure gesture math for the enhanced image preview.
 * Framework-free so it can be unit tested under Node.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface ZoomConfig {
  minScale: number;
  maxScale: number;
  doubleTapScale: number;
  /** Minimum horizontal travel (px) before a one-finger drag counts as a page swipe. */
  swipeThreshold: number;
  /** Horizontal travel (px) that commits a page change on release. */
  swipeCommitDistance: number;
  /** Release velocity (px/ms) that commits a page change even below swipeCommitDistance. */
  swipeCommitVelocity: number;
}

export const DEFAULT_ZOOM: Readonly<ZoomConfig> = Object.freeze({
  minScale: 1,
  maxScale: 5,
  doubleTapScale: 2.5,
  swipeThreshold: 12,
  swipeCommitDistance: 60,
  swipeCommitVelocity: 0.5,
});

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampScale(scale: number, cfg: ZoomConfig = DEFAULT_ZOOM): number {
  if (!Number.isFinite(scale)) return cfg.minScale;
  return clamp(scale, cfg.minScale, cfg.maxScale);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Scale for a pinch gesture. Uses the ratio of the current finger distance to the
 * distance at pinch start, multiplied by the scale at pinch start, so the zoom
 * never jumps regardless of how far apart the fingers start.
 */
export function pinchScale(
  startScale: number,
  startDistance: number,
  currentDistance: number,
  cfg: ZoomConfig = DEFAULT_ZOOM,
): number {
  if (startDistance <= 0 || !Number.isFinite(currentDistance)) return clampScale(startScale, cfg);
  return clampScale(startScale * (currentDistance / startDistance), cfg);
}

/**
 * Maximum translation (px, in screen space) that keeps the scaled image covering
 * the viewport on one axis. Zero when the scaled image is smaller than the viewport.
 */
export function maxTranslation(contentLength: number, viewportLength: number, scale: number): number {
  return Math.max(0, (contentLength * scale - viewportLength) / 2);
}

/** Size of an image fitted with "contain" inside a viewport. */
export function fitContain(image: Size, viewport: Size): Size {
  if (image.width <= 0 || image.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return { width: viewport.width, height: viewport.height };
  }
  const ratio = Math.min(viewport.width / image.width, viewport.height / image.height);
  return { width: image.width * ratio, height: image.height * ratio };
}

export interface TranslateBounds {
  x: number;
  y: number;
}

export function translationBounds(content: Size, viewport: Size, scale: number): TranslateBounds {
  return {
    x: maxTranslation(content.width, viewport.width, scale),
    y: maxTranslation(content.height, viewport.height, scale),
  };
}

/** Clamp a translation so the image edges never move inside the viewport edges. */
export function clampTranslation(
  offset: Point,
  content: Size,
  viewport: Size,
  scale: number,
): Point {
  const b = translationBounds(content, viewport, scale);
  return {
    x: clamp(offset.x, -b.x, b.x) || 0,
    y: clamp(offset.y, -b.y, b.y) || 0,
  };
}

/**
 * Translation that keeps the focal point (relative to the viewport centre)
 * stationary while the scale changes from prevScale to nextScale.
 */
export function zoomAroundFocal(
  offset: Point,
  focal: Point,
  prevScale: number,
  nextScale: number,
): Point {
  if (prevScale <= 0) return offset;
  const ratio = nextScale / prevScale;
  return {
    x: focal.x - (focal.x - offset.x) * ratio,
    y: focal.y - (focal.y - offset.y) * ratio,
  };
}

export function isZoomed(scale: number, cfg: ZoomConfig = DEFAULT_ZOOM): boolean {
  return scale > cfg.minScale + 0.01;
}

/** Double tap toggles between rest and doubleTapScale. */
export function nextDoubleTapScale(scale: number, cfg: ZoomConfig = DEFAULT_ZOOM): number {
  return isZoomed(scale, cfg) ? cfg.minScale : clampScale(cfg.doubleTapScale, cfg);
}

export type GestureMode = "none" | "pinch" | "pan" | "swipe" | "dismiss";

/**
 * Decide what a one-finger drag means.
 * - Zoomed in: always pan.
 * - At rest: horizontal drag past the threshold pages; vertical drag dismisses.
 */
export function classifyDrag(
  scale: number,
  dx: number,
  dy: number,
  cfg: ZoomConfig = DEFAULT_ZOOM,
): GestureMode {
  if (isZoomed(scale, cfg)) return "pan";
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < cfg.swipeThreshold && ay < cfg.swipeThreshold) return "none";
  if (ax >= ay) return "swipe";
  return dy > 0 ? "dismiss" : "none";
}

/**
 * Page change on release of a swipe. Returns +1 (next), -1 (previous) or 0.
 * dx < 0 means the finger moved left, which advances to the next image.
 */
export function swipePageDelta(
  dx: number,
  velocityX: number,
  cfg: ZoomConfig = DEFAULT_ZOOM,
): -1 | 0 | 1 {
  const farEnough = Math.abs(dx) >= cfg.swipeCommitDistance;
  const fastEnough = Math.abs(velocityX) >= cfg.swipeCommitVelocity && Math.abs(dx) >= cfg.swipeThreshold;
  if (!farEnough && !fastEnough) return 0;
  const direction = Math.abs(dx) >= cfg.swipeThreshold ? dx : velocityX;
  return direction < 0 ? 1 : -1;
}

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return clamp(Math.trunc(index), 0, length - 1);
}
