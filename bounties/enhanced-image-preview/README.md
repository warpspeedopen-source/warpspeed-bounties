# Enhanced Image Preview (bounty #6)

Resolves #6. A reusable full-screen image preview for React Native, written in TypeScript.

## Structure

| File | Purpose |
|---|---|
| `src/EnhancedImagePreview.tsx` | Full-screen `Modal`, horizontal paging `FlatList`, top bar with Close and "n of m" counter, delete confirmation, status toast, empty state. Also exports `PreviewableImage`, a wrapper that opens the preview when its child is tapped. |
| `src/ZoomableImage.tsx` | Gesture and zoom layer for one image: pinch, pan, double tap, swipe, swipe-down to dismiss, loading and error states. |
| `src/ActionBar.tsx` | Bottom bar with Download, Share and Delete. |
| `src/actionHelpers.ts` | Action helpers: permission checks, default download and share through the OS, injectable adapters, typed results. |
| `src/gestureCore.ts` | Pure gesture math (pinch ratio, focal zoom, edge clamping, swipe thresholds, index clamping), with no React Native imports. |
| `src/types.ts` | Shared types. |
| `src/__tests__/` | Node test runner suites for the gesture math and the action helpers. |

The preview uses only `react-native` core APIs (`PanResponder`, `Animated`, `FlatList`, `Modal`), so it adds no third-party gesture or zoom dependency.

## Behaviour

- Tapping a wrapped image opens the preview at that image.
- Pinch to zoom between 1x and 5x. The scale is computed from the finger distance relative to the distance at pinch start, so it does not jump. Zoom is anchored on the pinch midpoint.
- Double tap toggles between 1x and 2.5x, zooming toward the tapped point.
- Pan while zoomed is clamped so the image edges never move inside the screen edges.
- At 1x, a horizontal swipe moves to the next or previous image, by distance or by fling velocity. Swiping is disabled while zoomed, so panning and paging do not fight. The list's own paging scroll is also disabled while zoomed.
- At 1x, a downward swipe closes the preview. The Close button and the Android back button also close it.
- Zoom resets when the image changes or the page goes off screen.
- Download and share use the OS by default and can be replaced with host adapters (for example a media-library save). Delete is shown only when the host passes a `delete` adapter, asks for confirmation, and reports the deleted image through `onDeleted` so the caller updates its own list.
- `permissions={{ download, share, delete }}` disables actions the user is not allowed to use. Denied, unavailable, cancelled and failed actions are shown in the UI.
- Loading and load-failure states, an empty list, and a single image are handled.
- Accessibility labels on the image, counter, Close and action buttons. Animations are skipped when the OS reduce-motion setting is on.

## Usage

```tsx
import { PreviewableImage } from "./bounties/enhanced-image-preview/src";

<PreviewableImage
  images={images}
  index={0}
  permissions={{ delete: canDelete }}
  adapters={{ delete: (image) => removeAttachment(image.id) }}
  onDeleted={(image) => console.log("deleted", image.id)}
>
  <Image source={images[0].source} style={{ width: 120, height: 120 }} />
</PreviewableImage>
```

Or control the modal directly:

```tsx
<EnhancedImagePreview
  visible={open}
  images={images}
  initialIndex={tappedIndex}
  onClose={() => setOpen(false)}
/>
```

## Test

```bash
cd bounties/enhanced-image-preview
npm install
npm run typecheck
npm test
```

`npm test` runs the Node built-in test runner (Node 22.6 or newer) against the pure gesture math and the action helpers. The action helper tests stub `react-native` with `mock.module`.
