import type { ImageSourcePropType } from "react-native";

export interface PreviewImage {
  /** Stable identifier. Falls back to the array index when omitted. */
  id?: string;
  source: ImageSourcePropType;
  /** Remote or local URI used by download and share helpers. */
  uri?: string;
  /** Accessible description of the image. */
  alt?: string;
  fileName?: string;
  mimeType?: string;
  width?: number;
  height?: number;
}

export interface PreviewPermissions {
  download?: boolean;
  share?: boolean;
  delete?: boolean;
}

export type PreviewAction = "download" | "share" | "delete";

export type ActionFailureReason = "permission-denied" | "unavailable" | "cancelled" | "failed";

export type ActionResult =
  | { ok: true; action: PreviewAction }
  | { ok: false; action: PreviewAction; reason: ActionFailureReason; message: string };

export interface ActionState {
  action: PreviewAction | null;
  status: "idle" | "running" | "success" | "error";
  message?: string;
}
