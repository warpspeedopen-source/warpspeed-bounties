import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ZOOM,
  clampIndex,
  clampScale,
  clampTranslation,
  classifyDrag,
  fitContain,
  isZoomed,
  maxTranslation,
  nextDoubleTapScale,
  pinchScale,
  swipePageDelta,
  translationBounds,
  zoomAroundFocal,
} from "../gestureCore.ts";

test("clampScale keeps scale within [minScale, maxScale]", () => {
  assert.equal(clampScale(0.2), DEFAULT_ZOOM.minScale);
  assert.equal(clampScale(99), DEFAULT_ZOOM.maxScale);
  assert.equal(clampScale(2.2), 2.2);
  assert.equal(clampScale(Number.NaN), DEFAULT_ZOOM.minScale);
});

test("pinchScale is relative to the starting finger distance and starting scale", () => {
  assert.equal(pinchScale(1, 100, 200), 2);
  assert.equal(pinchScale(2, 50, 75), 3);
  // Starting with fingers far apart must not jump.
  assert.equal(pinchScale(1, 400, 400), 1);
  assert.equal(pinchScale(1, 100, 10_000), DEFAULT_ZOOM.maxScale);
  assert.equal(pinchScale(2, 100, 1), DEFAULT_ZOOM.minScale);
  assert.equal(pinchScale(1.5, 0, 100), 1.5);
});

test("translation bounds follow (content * scale - viewport) / 2", () => {
  assert.equal(maxTranslation(300, 300, 1), 0);
  assert.equal(maxTranslation(300, 300, 2), 150);
  assert.equal(maxTranslation(200, 300, 1), 0);
  assert.deepEqual(translationBounds({ width: 300, height: 200 }, { width: 300, height: 600 }, 3), { x: 300, y: 0 });
});

test("pan is clamped to the image edges at every zoom level", () => {
  const content = { width: 400, height: 300 };
  const viewport = { width: 400, height: 800 };
  assert.deepEqual(clampTranslation({ x: 9999, y: -9999 }, content, viewport, 2), { x: 200, y: 0 });
  assert.deepEqual(clampTranslation({ x: -50, y: 20 }, content, viewport, 2), { x: -50, y: 0 });
  // At rest the image cannot be dragged away.
  assert.deepEqual(clampTranslation({ x: 40, y: 40 }, content, viewport, 1), { x: 0, y: 0 });
});

test("fitContain preserves aspect ratio", () => {
  assert.deepEqual(fitContain({ width: 1000, height: 500 }, { width: 400, height: 800 }), { width: 400, height: 200 });
  assert.deepEqual(fitContain({ width: 500, height: 1000 }, { width: 400, height: 400 }), { width: 200, height: 400 });
});

test("zoomAroundFocal keeps the focal point stationary", () => {
  // Focal point 50px right of centre, zoom 1 -> 2: image shifts left by 50.
  assert.deepEqual(zoomAroundFocal({ x: 0, y: 0 }, { x: 50, y: -20 }, 1, 2), { x: -50, y: 20 });
  const focal = { x: 30, y: 10 };
  const before = { x: 5, y: -5 };
  const after = zoomAroundFocal(before, focal, 2, 3);
  // The content point under the focal point is the same before and after.
  assert.ok(Math.abs((focal.x - before.x) / 2 - (focal.x - after.x) / 3) < 1e-9);
  assert.ok(Math.abs((focal.y - before.y) / 2 - (focal.y - after.y) / 3) < 1e-9);
});

test("double tap toggles between rest and doubleTapScale", () => {
  assert.equal(nextDoubleTapScale(1), DEFAULT_ZOOM.doubleTapScale);
  assert.equal(nextDoubleTapScale(DEFAULT_ZOOM.doubleTapScale), 1);
  assert.equal(nextDoubleTapScale(4), 1);
  assert.equal(isZoomed(1), false);
  assert.equal(isZoomed(1.5), true);
});

test("drag classification separates pan, swipe and dismiss", () => {
  assert.equal(classifyDrag(2, 80, 0), "pan");
  assert.equal(classifyDrag(1, 5, 5), "none");
  assert.equal(classifyDrag(1, -80, 10), "swipe");
  assert.equal(classifyDrag(1, 10, 80), "dismiss");
  assert.equal(classifyDrag(1, 10, -80), "none");
});

test("swipe release commits a page change by distance or velocity", () => {
  assert.equal(swipePageDelta(-100, 0), 1);
  assert.equal(swipePageDelta(100, 0), -1);
  assert.equal(swipePageDelta(-30, 0), 0);
  assert.equal(swipePageDelta(-20, -0.9), 1);
  assert.equal(swipePageDelta(20, 0.9), -1);
  assert.equal(swipePageDelta(-5, -2), 0);
});

test("clampIndex keeps navigation inside the list", () => {
  assert.equal(clampIndex(-1, 5), 0);
  assert.equal(clampIndex(9, 5), 4);
  assert.equal(clampIndex(2, 5), 2);
  assert.equal(clampIndex(3, 0), 0);
});
