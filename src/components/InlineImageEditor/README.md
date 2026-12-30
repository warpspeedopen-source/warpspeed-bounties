# Inline Image Editor for warpSpeed

## Overview
This module provides an inline image editing feature for the warpSpeed React Native app. Users can edit images directly within the app without exporting to external tools.

## Features
- Crop, rotate, brightness, contrast, saturation adjustments
- Annotations: pen, text, arrows, highlights
- Undo/redo
- Save as new version (original preserved)
- Context-aware behavior for Notes and Messenger

## Installation
1. Copy the files into your project (e.g., `src/components/InlineImageEditor/`).
2. Ensure you have the required dependencies:
   - `react-native`
   - `react-native-image-editor` (or similar for actual image processing)
   - `react-native-canvas` or `react-native-svg` (for annotations)

## Usage
```tsx
import InlineImageEditor from './components/InlineImageEditor/InlineImageEditor';

// In your component
const [showEditor, setShowEditor] = useState(false);

<InlineImageEditor
  imageUri={selectedImageUri}
  onSave={(editedUri) => {
    // Save editedUri as new version
    setShowEditor(false);
  }}
  onCancel={() => setShowEditor(false)}
  context="notes"
  originalTimestamp={Date.now()}
/>
```

## Architecture
- `InlineImageEditor.tsx` – UI component
- `imageProcessing.ts` – Image manipulation functions
- `annotationEngine.ts` – Annotation types and engine
- `useImageEditor.ts` – State management hook

## Notes Context
When editing an image in a note, the edited image replaces the original in the note content.

## Messenger Context
If an image is edited within 15 minutes of sending, the edited version is sent as a new message with an "(Edited)" label.

## License
Proprietary – warpSpeed app.