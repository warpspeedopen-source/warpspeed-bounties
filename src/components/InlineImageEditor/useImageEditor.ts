// useImageEditor.ts
// Custom hook for managing image editor state, history, and save logic.

import { useState, useCallback, useRef } from 'react';
import { Annotation } from './annotationEngine';

interface EditorState {
  currentImage: string;
  brightness: number;
  contrast: number;
  saturation: number;
  rotation: number;
  cropRect: { x: number; y: number; width: number; height: number } | null;
  annotations: Annotation[];
}

export function useImageEditor(initialImageUri: string) {
  const [state, setState] = useState<EditorState>({
    currentImage: initialImageUri,
    brightness: 0,
    contrast: 0,
    saturation: 1,
    rotation: 0,
    cropRect: null,
    annotations: [],
  });

  const undoStack = useRef<EditorState[]>([]);
  const redoStack = useRef<EditorState[]>([]);

  const pushState = useCallback((newState: EditorState) => {
    undoStack.current.push(state);
    redoStack.current = [];
    setState(newState);
  }, [state]);

  const setBrightness = useCallback((value: number) => {
    pushState({ ...state, brightness: value });
  }, [state, pushState]);

  const setContrast = useCallback((value: number) => {
    pushState({ ...state, contrast: value });
  }, [state, pushState]);

  const setSaturation = useCallback((value: number) => {
    pushState({ ...state, saturation: value });
  }, [state, pushState]);

  const setRotation = useCallback((value: number) => {
    pushState({ ...state, rotation: value });
  }, [state, pushState]);

  const setCropRect = useCallback((rect: { x: number; y: number; width: number; height: number } | null) => {
    pushState({ ...state, cropRect: rect });
  }, [state, pushState]);

  const addAnnotation = useCallback((annotation: Annotation) => {
    pushState({ ...state, annotations: [...state.annotations, annotation] });
  }, [state, pushState]);

  const undo = useCallback(() => {
    const previous = undoStack.current.pop();
    if (previous) {
      redoStack.current.push(state);
      setState(previous);
    }
  }, [state]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (next) {
      undoStack.current.push(state);
      setState(next);
    }
  }, [state]);

  const reset = useCallback(() => {
    undoStack.current = [];
    redoStack.current = [];
    setState({
      currentImage: initialImageUri,
      brightness: 0,
      contrast: 0,
      saturation: 1,
      rotation: 0,
      cropRect: null,
      annotations: [],
    });
  }, [initialImageUri]);

  const applyProcessing = useCallback(async () => {
    // In production, this would apply all current adjustments to the image and return a new URI.
    return state.currentImage;
  }, [state]);

  return {
    currentImage: state.currentImage,
    brightness: state.brightness,
    contrast: state.contrast,
    saturation: state.saturation,
    rotation: state.rotation,
    cropRect: state.cropRect,
    annotations: state.annotations,
    undoStack: undoStack.current,
    redoStack: redoStack.current,
    setBrightness,
    setContrast,
    setSaturation,
    setRotation,
    setCropRect,
    addAnnotation,
    undo,
    redo,
    reset,
    applyProcessing,
  };
}