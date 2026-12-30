import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { ActionBar } from "./ActionBar";
import { ZoomableImage, useReduceMotion } from "./ZoomableImage";
import { describeResult, runAction, type ActionAdapters } from "./actionHelpers";
import { DEFAULT_ZOOM, clampIndex, type Size, type ZoomConfig } from "./gestureCore";
import type { ActionState, PreviewAction, PreviewImage, PreviewPermissions } from "./types";

export interface EnhancedImagePreviewProps {
  visible: boolean;
  images: PreviewImage[];
  /** Index of the tapped image. Clamped into range. */
  initialIndex?: number;
  permissions?: PreviewPermissions;
  adapters?: ActionAdapters;
  config?: ZoomConfig;
  /** Extra top/bottom padding for notches and home indicators. */
  insets?: { top?: number; bottom?: number };
  onClose: () => void;
  /** Called after a successful delete so the caller can update its own collection. */
  onDeleted?: (image: PreviewImage, index: number) => void;
  onIndexChange?: (index: number) => void;
  onActionResult?: (result: Awaited<ReturnType<typeof runAction>>) => void;
}

const IDLE: ActionState = { action: null, status: "idle" };

export function EnhancedImagePreview(props: EnhancedImagePreviewProps) {
  const { visible, images, permissions, adapters, onClose, onDeleted, onIndexChange, onActionResult } = props;
  const insets = props.insets ?? {};
  const cfg = props.config ?? DEFAULT_ZOOM;
  const window = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const listRef = useRef<FlatList<PreviewImage>>(null);

  const [viewport, setViewport] = useState<Size>({ width: window.width, height: window.height });
  const [index, setIndex] = useState(() => clampIndex(props.initialIndex ?? 0, images.length));
  const [zoomed, setZoomed] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [actionState, setActionState] = useState<ActionState>(IDLE);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start at the tapped image every time the preview opens.
  useEffect(() => {
    if (!visible) return;
    const start = clampIndex(props.initialIndex ?? 0, images.length);
    setIndex(start);
    setZoomed(false);
    setActionState(IDLE);
    setConfirmDelete(false);
    setChromeVisible(true);
    requestAnimationFrame(() => {
      if (images.length > 0) listRef.current?.scrollToIndex({ index: start, animated: false });
    });
  }, [visible, props.initialIndex, images.length]);

  // Keep the index valid if the caller's list shrinks (for example after a delete).
  useEffect(() => {
    if (images.length === 0) return;
    if (index > images.length - 1) {
      const next = images.length - 1;
      setIndex(next);
      listRef.current?.scrollToIndex({ index: next, animated: false });
    }
  }, [images.length, index]);

  useEffect(
    () => () => {
      if (statusTimer.current) clearTimeout(statusTimer.current);
    },
    [],
  );

  const goTo = useCallback(
    (next: number) => {
      const target = clampIndex(next, images.length);
      setIndex(target);
      setZoomed(false);
      listRef.current?.scrollToIndex({ index: target, animated: !reduceMotion });
      onIndexChange?.(target);
    },
    [images.length, onIndexChange, reduceMotion],
  );

  const onSwipe = useCallback((delta: -1 | 1) => goTo(index + delta), [goTo, index]);

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (viewport.width <= 0) return;
      const next = clampIndex(Math.round(e.nativeEvent.contentOffset.x / viewport.width), images.length);
      if (next !== index) {
        setIndex(next);
        onIndexChange?.(next);
      }
    },
    [images.length, index, onIndexChange, viewport.width],
  );

  const execute = useCallback(
    async (action: PreviewAction) => {
      const image = images[index];
      if (!image) return;
      setActionState({ action, status: "running" });
      const result = await runAction(action, image, index, { permissions, adapters });
      onActionResult?.(result);
      if (result.ok && action === "delete") onDeleted?.(image, index);
      const message = describeResult(result);
      if (!message) {
        setActionState(IDLE);
        return;
      }
      setActionState({ action, status: result.ok ? "success" : "error", message });
      if (statusTimer.current) clearTimeout(statusTimer.current);
      statusTimer.current = setTimeout(() => setActionState(IDLE), 2500);
    },
    [adapters, images, index, onActionResult, onDeleted, permissions],
  );

  const onAction = useCallback(
    (action: PreviewAction) => {
      if (action === "delete") {
        setConfirmDelete(true);
        return;
      }
      void execute(action);
    },
    [execute],
  );

  const renderItem = useCallback(
    ({ item, index: i }: ListRenderItemInfo<PreviewImage>) => (
      <ZoomableImage
        image={item}
        index={i}
        total={images.length}
        active={i === index}
        viewport={viewport}
        config={cfg}
        reduceMotion={reduceMotion}
        onZoomChange={i === index ? setZoomed : undefined}
        onSwipe={images.length > 1 ? onSwipe : undefined}
        onDismiss={onClose}
        onSingleTap={() => setChromeVisible((v) => !v)}
      />
    ),
    [cfg, images.length, index, onClose, onSwipe, reduceMotion, viewport],
  );

  const keyExtractor = useCallback((item: PreviewImage, i: number) => item.id ?? String(i), []);

  const getItemLayout = useCallback(
    (_: ArrayLike<PreviewImage> | null | undefined, i: number) => ({
      length: viewport.width,
      offset: viewport.width * i,
      index: i,
    }),
    [viewport.width],
  );

  const counter = useMemo(
    () => (images.length > 1 ? index + 1 + " of " + images.length : ""),
    [images.length, index],
  );

  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? "none" : "fade"}
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
      supportedOrientations={["portrait", "landscape"]}
    >
      <StatusBar hidden={visible} />
      <View
        style={styles.root}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0 && (width !== viewport.width || height !== viewport.height)) {
            setViewport({ width, height });
          }
        }}
        accessibilityViewIsModal
      >
        {images.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No images to preview</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={images}
            horizontal
            pagingEnabled
            scrollEnabled={!zoomed && images.length > 1}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            getItemLayout={getItemLayout}
            initialScrollIndex={clampIndex(props.initialIndex ?? 0, images.length)}
            onMomentumScrollEnd={onMomentumEnd}
            showsHorizontalScrollIndicator={false}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            removeClippedSubviews
            extraData={{ index, viewport }}
          />
        )}

        {chromeVisible ? (
          <View style={[styles.topBar, { paddingTop: Math.max(insets.top ?? 0, 12) }]}>
            <Pressable
              onPress={onClose}
              style={styles.close}
              accessibilityRole="button"
              accessibilityLabel="Close image preview"
              hitSlop={12}
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
            <Text style={styles.counter} accessibilityLiveRegion="polite" accessibilityLabel={counter ? "Image " + counter : undefined}>
              {counter}
            </Text>
            <View style={styles.close} />
          </View>
        ) : null}

        {chromeVisible && images.length > 0 ? (
          <ActionBar
            permissions={permissions}
            showDelete={Boolean(adapters?.delete)}
            state={actionState}
            bottomInset={insets.bottom}
            onAction={onAction}
          />
        ) : null}

        {actionState.message ? (
          <View
            style={[styles.toast, { bottom: 80 + (insets.bottom ?? 0) }]}
            accessibilityLiveRegion="polite"
            accessibilityRole={actionState.status === "error" ? "alert" : "text"}
          >
            <Text style={styles.toastText}>{actionState.message}</Text>
          </View>
        ) : null}

        {confirmDelete ? (
          <View style={styles.confirmBackdrop} accessibilityViewIsModal>
            <View style={styles.confirm}>
              <Text style={styles.confirmTitle}>Delete this image?</Text>
              <View style={styles.confirmRow}>
                <Pressable
                  onPress={() => setConfirmDelete(false)}
                  style={styles.confirmButton}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel delete"
                >
                  <Text style={styles.confirmText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setConfirmDelete(false);
                    void execute("delete");
                  }}
                  style={styles.confirmButton}
                  accessibilityRole="button"
                  accessibilityLabel="Confirm delete"
                >
                  <Text style={[styles.confirmText, styles.destructive]}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

export interface PreviewableImageProps {
  images: PreviewImage[];
  index?: number;
  permissions?: PreviewPermissions;
  adapters?: ActionAdapters;
  onDeleted?: (image: PreviewImage, index: number) => void;
  children: React.ReactNode;
  accessibilityLabel?: string;
}

/**
 * Wrap any thumbnail. Tapping it opens the full-screen preview at that image.
 */
export function PreviewableImage({ images, index = 0, permissions, adapters, onDeleted, children, accessibilityLabel }: PreviewableImageProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel={accessibilityLabel ?? "Open image preview"}
      >
        {children}
      </Pressable>
      <EnhancedImagePreview
        visible={open}
        images={images}
        initialIndex={index}
        permissions={permissions}
        adapters={adapters}
        onDeleted={onDeleted}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingBottom: 12,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  close: {
    minWidth: 72,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  closeText: {
    color: "#fff",
    fontSize: 16,
  },
  counter: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: "#ccc",
    fontSize: 16,
  },
  toast: {
    position: "absolute",
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "rgba(40,40,40,0.95)",
  },
  toastText: {
    color: "#fff",
    fontSize: 14,
  },
  confirmBackdrop: {
    ...{ position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 },
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  confirm: {
    width: 280,
    borderRadius: 12,
    padding: 20,
    backgroundColor: "#1c1c1e",
  },
  confirmTitle: {
    color: "#fff",
    fontSize: 17,
    textAlign: "center",
    marginBottom: 16,
  },
  confirmRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  confirmButton: {
    minWidth: 100,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: {
    color: "#0a84ff",
    fontSize: 16,
  },
  destructive: {
    color: "#ff453a",
    fontWeight: "600",
  },
});
