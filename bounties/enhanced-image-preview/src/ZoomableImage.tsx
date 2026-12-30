import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
} from "react-native";
import {
  DEFAULT_ZOOM,
  clampIndex,
  clampScale,
  clampTranslation,
  classifyDrag,
  distance,
  fitContain,
  isZoomed,
  midpoint,
  nextDoubleTapScale,
  pinchScale,
  swipePageDelta,
  zoomAroundFocal,
  type Point,
  type Size,
  type ZoomConfig,
} from "./gestureCore";
import type { PreviewImage } from "./types";

export interface ZoomableImageProps {
  image: PreviewImage;
  index: number;
  total: number;
  active: boolean;
  viewport: Size;
  config?: ZoomConfig;
  reduceMotion?: boolean;
  onZoomChange?: (zoomed: boolean) => void;
  onSwipe?: (delta: -1 | 1) => void;
  onDismiss?: () => void;
  onSingleTap?: () => void;
}

interface Transform {
  scale: number;
  x: number;
  y: number;
}

const REST: Transform = { scale: 1, x: 0, y: 0 };
const DOUBLE_TAP_MS = 280;
const TAP_SLOP = 8;

function touchPoints(event: GestureResponderEvent): Point[] {
  return event.nativeEvent.touches.map((t) => ({ x: t.pageX, y: t.pageY }));
}

export function ZoomableImage(props: ZoomableImageProps) {
  const { image, index, total, active, viewport, onZoomChange, onSwipe, onDismiss, onSingleTap } = props;
  const cfg = props.config ?? DEFAULT_ZOOM;

  const scale = useRef(new Animated.Value(1)).current;
  const translate = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const pageShift = useRef(new Animated.Value(0)).current;
  const dismissShift = useRef(new Animated.Value(0)).current;

  const current = useRef<Transform>({ ...REST });
  const gestureStart = useRef<Transform>({ ...REST });
  const pinchStartDistance = useRef(0);
  const pinchStartFocal = useRef<Point>({ x: 0, y: 0 });
  const mode = useRef<"none" | "pinch" | "pan" | "swipe" | "dismiss" | "pending">("none");
  const lastTap = useRef(0);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [natural, setNatural] = useState<Size | null>(
    image.width && image.height ? { width: image.width, height: image.height } : null,
  );

  const content = useMemo<Size>(() => (natural ? fitContain(natural, viewport) : viewport), [natural, viewport]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      scale.stopAnimation();
      translate.stopAnimation();
    };
  }, [scale, translate]);

  useEffect(() => {
    if (natural || !image.uri) return;
    let cancelled = false;
    Image.getSize(
      image.uri,
      (width, height) => {
        if (!cancelled && mounted.current) setNatural({ width, height });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [image.uri, natural]);

  const animateTo = useCallback(
    (target: Transform, done?: () => void) => {
      current.current = target;
      if (props.reduceMotion) {
        scale.setValue(target.scale);
        translate.setValue({ x: target.x, y: target.y });
        done?.();
        return;
      }
      Animated.parallel([
        Animated.spring(scale, { toValue: target.scale, useNativeDriver: true, bounciness: 0, speed: 18 }),
        Animated.spring(translate, { toValue: { x: target.x, y: target.y }, useNativeDriver: true, bounciness: 0, speed: 18 }),
      ]).start(() => done?.());
    },
    [props.reduceMotion, scale, translate],
  );

  const reset = useCallback(
    (animated: boolean) => {
      const wasZoomed = isZoomed(current.current.scale, cfg);
      if (animated) animateTo({ ...REST });
      else {
        current.current = { ...REST };
        scale.setValue(1);
        translate.setValue({ x: 0, y: 0 });
      }
      pageShift.setValue(0);
      dismissShift.setValue(0);
      if (wasZoomed) onZoomChange?.(false);
    },
    [animateTo, cfg, dismissShift, onZoomChange, pageShift, scale, translate],
  );

  // Reset zoom when the page stops being the visible one.
  useEffect(() => {
    if (!active) reset(false);
  }, [active, reset]);

  const centre = useCallback(
    (p: Point): Point => ({ x: p.x - viewport.width / 2, y: p.y - viewport.height / 2 }),
    [viewport.height, viewport.width],
  );

  const settleZoom = useCallback(() => {
    const c = current.current;
    const s = clampScale(c.scale, cfg);
    const t = clampTranslation({ x: c.x, y: c.y }, content, viewport, s);
    animateTo({ scale: s, x: t.x, y: t.y });
    onZoomChange?.(isZoomed(s, cfg));
  }, [animateTo, cfg, content, onZoomChange, viewport]);

  const handleDoubleTap = useCallback(
    (location: Point) => {
      const c = current.current;
      const target = nextDoubleTapScale(c.scale, cfg);
      if (target === cfg.minScale) {
        animateTo({ ...REST });
        onZoomChange?.(false);
        return;
      }
      const focal = centre(location);
      const next = zoomAroundFocal({ x: c.x, y: c.y }, focal, c.scale, target);
      const clamped = clampTranslation(next, content, viewport, target);
      animateTo({ scale: target, x: clamped.x, y: clamped.y });
      onZoomChange?.(true);
    },
    [animateTo, centre, cfg, content, onZoomChange, viewport],
  );

  const handleReleaseTap = useCallback(
    (event: GestureResponderEvent) => {
      const now = Date.now();
      const location = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY };
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        lastTap.current = 0;
        if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
        handleDoubleTap(location);
        return;
      }
      lastTap.current = now;
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      singleTapTimer.current = setTimeout(() => {
        if (mounted.current) onSingleTap?.();
      }, DOUBLE_TAP_MS);
    },
    [handleDoubleTap, onSingleTap],
  );

  const beginPinch = (touches: Point[]) => {
    mode.current = "pinch";
    pinchStartDistance.current = distance(touches[0], touches[1]);
    pinchStartFocal.current = centre(midpoint(touches[0], touches[1]));
    gestureStart.current = { ...current.current };
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2 || g.numberActiveTouches === 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const touches = touchPoints(event);
          gestureStart.current = { ...current.current };
          mode.current = touches.length >= 2 ? "pinch" : "pending";
          if (touches.length >= 2) beginPinch(touches);
        },
        onPanResponderMove: (event, g: PanResponderGestureState) => {
          const touches = touchPoints(event);
          if (touches.length >= 2) {
            if (mode.current !== "pinch") beginPinch(touches);
            const d = distance(touches[0], touches[1]);
            const start = gestureStart.current;
            const next = pinchScale(start.scale, pinchStartDistance.current, d, cfg);
            const focalNow = centre(midpoint(touches[0], touches[1]));
            const moved = zoomAroundFocal({ x: start.x, y: start.y }, pinchStartFocal.current, start.scale, next);
            const x = moved.x + (focalNow.x - pinchStartFocal.current.x);
            const y = moved.y + (focalNow.y - pinchStartFocal.current.y);
            current.current = { scale: next, x, y };
            scale.setValue(next);
            translate.setValue({ x, y });
            return;
          }
          if (mode.current === "pinch") {
            // One finger lifted: continue as a pan from the current transform.
            mode.current = "pan";
            gestureStart.current = { ...current.current, x: current.current.x - g.dx, y: current.current.y - g.dy };
          }
          if (mode.current === "pending") {
            const decided = classifyDrag(current.current.scale, g.dx, g.dy, cfg);
            if (decided === "none") return;
            mode.current = decided;
          }
          const start = gestureStart.current;
          if (mode.current === "pan") {
            const s = current.current.scale;
            const t = clampTranslation({ x: start.x + g.dx, y: start.y + g.dy }, content, viewport, s);
            current.current = { scale: s, x: t.x, y: t.y };
            translate.setValue(t);
          } else if (mode.current === "swipe") {
            const atStart = index === 0 && g.dx > 0;
            const atEnd = index === total - 1 && g.dx < 0;
            pageShift.setValue(atStart || atEnd ? g.dx / 3 : g.dx);
          } else if (mode.current === "dismiss") {
            dismissShift.setValue(Math.max(0, g.dy));
          }
        },
        onPanResponderRelease: (event, g) => {
          const moved = Math.hypot(g.dx, g.dy) > TAP_SLOP;
          const finished = mode.current;
          mode.current = "none";
          if (!moved && finished !== "pinch" && g.numberActiveTouches === 0) {
            handleReleaseTap(event);
            return;
          }
          if (finished === "pinch" || finished === "pan") {
            settleZoom();
          } else if (finished === "swipe") {
            const delta = swipePageDelta(g.dx, g.vx, cfg);
            const target = clampIndex(index + delta, total);
            if (delta !== 0 && target !== index) {
              pageShift.setValue(0);
              onSwipe?.(delta);
            } else {
              Animated.spring(pageShift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
            }
          } else if (finished === "dismiss") {
            if (g.dy > 120 || g.vy > 0.8) {
              onDismiss?.();
            }
            Animated.spring(dismissShift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
          }
        },
        onPanResponderTerminate: () => {
          mode.current = "none";
          settleZoom();
          pageShift.setValue(0);
          dismissShift.setValue(0);
        },
      }),
    // beginPinch and handleReleaseTap close over current props; rebuilt when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cfg, centre, content, viewport, index, total, handleReleaseTap, settleZoom, onSwipe, onDismiss],
  );

  const label =
    (image.alt ?? "Image") +
    (total > 1 ? ", " + (index + 1) + " of " + total : "") +
    ". Pinch or double tap to zoom, drag to pan.";

  return (
    <View
      style={[styles.page, { width: viewport.width, height: viewport.height }]}
      {...responder.panHandlers}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityHint="Swipe left or right to change image, swipe down to close"
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "activate") onSingleTap?.();
      }}
    >
      <Animated.View
        style={[
          styles.stage,
          {
            transform: [
              { translateX: pageShift },
              { translateY: dismissShift },
            ],
          },
        ]}
      >
        <Animated.View
          style={{
            width: content.width,
            height: content.height,
            transform: [{ translateX: translate.x }, { translateY: translate.y }, { scale }],
          }}
        >
          {!failed ? (
            <Image
              source={image.source}
              style={styles.image}
              resizeMode="contain"
              resizeMethod="resize"
              accessible={false}
              onLoadStart={() => setLoading(true)}
              onLoad={(e) => {
                setLoading(false);
                const src = e.nativeEvent.source;
                if (!natural && src?.width && src?.height) setNatural({ width: src.width, height: src.height });
              }}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
              fadeDuration={props.reduceMotion ? 0 : 150}
            />
          ) : (
            <View style={styles.error} accessibilityRole="alert">
              <Text style={styles.errorText}>Image could not be loaded</Text>
            </View>
          )}
          {loading && !failed ? (
            <View style={styles.loading} pointerEvents="none">
              <Text style={styles.loadingText}>Loading…</Text>
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** Read the OS reduce-motion setting once and subscribe to changes. */
export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduced(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => setReduced(v));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

const styles = StyleSheet.create({
  page: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#000",
  },
  stage: {
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  error: {
    ...{ position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 },
    alignItems: "center",
    justifyContent: "center",
  },
  errorText: {
    color: "#ddd",
    fontSize: 15,
  },
  loading: {
    ...{ position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 },
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: "#aaa",
    fontSize: 14,
  },
});
