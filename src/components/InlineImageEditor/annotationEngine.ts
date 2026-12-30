// annotationEngine.ts
// Defines annotation types and engine for applying annotations to images.

export interface Point {
  x: number;
  y: number;
}

export interface Annotation {
  type: 'pen' | 'text' | 'arrow' | 'highlight';
  // Pen
  points?: Point[];
  color?: string;
  width?: number;
  // Text
  text?: string;
  position?: Point;
  fontSize?: number;
  // Arrow
  start?: Point;
  end?: Point;
  // Highlight
  rect?: { x: number; y: number; width: number; height: number };
  opacity?: number;
}

export class AnnotationEngine {
  private annotations: Annotation[] = [];

  addAnnotation(annotation: Annotation): void {
    this.annotations.push(annotation);
  }

  removeLastAnnotation(): Annotation | undefined {
    return this.annotations.pop();
  }

  getAnnotations(): Annotation[] {
    return [...this.annotations];
  }

  clear(): void {
    this.annotations = [];
  }

  async applyAnnotations(uri: string, annotations: Annotation[]): Promise<string> {
    // In production, this would render annotations onto the image using a canvas or SVG overlay.
    console.log(`Applying ${annotations.length} annotations to ${uri}`);
    return uri;
  }
}