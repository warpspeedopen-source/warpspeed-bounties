import { Linking, PermissionsAndroid, Platform, Share } from "react-native";
import type {
  ActionResult,
  PreviewAction,
  PreviewImage,
  PreviewPermissions,
} from "./types";

/**
 * Platform adapters. Each returns void on success and may throw.
 * A thrown error whose message is "cancelled" (or name "AbortError") is reported as cancelled.
 * Host apps can inject their own implementations, for example to save through a media library.
 */
export interface ActionAdapters {
  download?: (image: PreviewImage) => Promise<void>;
  share?: (image: PreviewImage) => Promise<void>;
  /** Remove the image from the caller's collection. The preview never mutates the list itself. */
  delete?: (image: PreviewImage, index: number) => Promise<void> | void;
}

export function isActionAllowed(action: PreviewAction, permissions: PreviewPermissions = {}): boolean {
  return permissions[action] !== false;
}

function uriOf(image: PreviewImage): string | undefined {
  if (image.uri) return image.uri;
  const src = image.source as unknown;
  if (src && typeof src === "object" && "uri" in (src as Record<string, unknown>)) {
    const uri = (src as { uri?: unknown }).uri;
    return typeof uri === "string" ? uri : undefined;
  }
  return undefined;
}

/** Ask for Android storage permission on API levels that still require it. */
export async function requestAndroidStoragePermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const version = typeof Platform.Version === "number" ? Platform.Version : parseInt(String(Platform.Version), 10);
  // Android 10+ writes through the media store / app-scoped storage without this permission.
  if (version >= 29) return true;
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    {
      title: "Save image",
      message: "Allow saving this image to your device?",
      buttonPositive: "Allow",
      buttonNegative: "Deny",
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Default download: verifies storage permission, then hands the URI to the OS so the
 * user can save it. Hosts that bundle a media-library module should inject
 * their own adapter that writes the file directly.
 */
export const defaultDownload = async (image: PreviewImage): Promise<void> => {
  const uri = uriOf(image);
  if (!uri) throw new Error("Image has no downloadable URI");
  const granted = await requestAndroidStoragePermission();
  if (!granted) {
    const err = new Error("Storage permission denied");
    err.name = "PermissionDenied";
    throw err;
  }
  const supported = await Linking.canOpenURL(uri);
  if (!supported) throw new Error("Image URI cannot be opened");
  await Linking.openURL(uri);
};

/** Default share: opens the native share sheet with the image URI. */
export const defaultShare = async (image: PreviewImage): Promise<void> => {
  const uri = uriOf(image);
  if (!uri) throw new Error("Image has no shareable URI");
  const result = await Share.share(
    Platform.OS === "ios" ? { url: uri, message: image.alt } : { message: uri, title: image.fileName },
  );
  if (result.action === Share.dismissedAction) {
    const err = new Error("cancelled");
    err.name = "AbortError";
    throw err;
  }
};

function classifyError(action: PreviewAction, error: unknown): ActionResult {
  const e = error as { name?: string; message?: string } | undefined;
  const message = e?.message ?? "Unknown error";
  if (e?.name === "PermissionDenied" || /permission/i.test(message)) {
    return { ok: false, action, reason: "permission-denied", message };
  }
  if (e?.name === "AbortError" || /cancel/i.test(message)) {
    return { ok: false, action, reason: "cancelled", message };
  }
  return { ok: false, action, reason: "failed", message };
}

/**
 * Run an action with permission and availability checks.
 * Never throws; always resolves to an ActionResult the UI can render.
 */
export async function runAction(
  action: PreviewAction,
  image: PreviewImage,
  index: number,
  options: { permissions?: PreviewPermissions; adapters?: ActionAdapters } = {},
): Promise<ActionResult> {
  if (!isActionAllowed(action, options.permissions)) {
    return { ok: false, action, reason: "permission-denied", message: "You do not have permission to " + action + " this image." };
  }
  const adapters = options.adapters ?? {};
  try {
    if (action === "download") {
      await (adapters.download ?? defaultDownload)(image);
    } else if (action === "share") {
      await (adapters.share ?? defaultShare)(image);
    } else {
      if (!adapters.delete) {
        return { ok: false, action, reason: "unavailable", message: "Delete is not available for this image." };
      }
      await adapters.delete(image, index);
    }
    return { ok: true, action };
  } catch (error) {
    return classifyError(action, error);
  }
}

export function describeResult(result: ActionResult): string {
  if (result.ok) {
    return result.action === "delete" ? "Image deleted" : result.action === "download" ? "Image saved" : "Image shared";
  }
  if (result.reason === "cancelled") return "";
  return result.message;
}
