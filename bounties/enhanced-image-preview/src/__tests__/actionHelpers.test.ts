import { test, mock } from "node:test";
import assert from "node:assert/strict";

// Minimal react-native stand-in so the helpers run under Node.
mock.module("react-native", {
  namedExports: {
    Platform: { OS: "ios", Version: "18.0" },
    PermissionsAndroid: {
      PERMISSIONS: { WRITE_EXTERNAL_STORAGE: "android.permission.WRITE_EXTERNAL_STORAGE" },
      RESULTS: { GRANTED: "granted", DENIED: "denied" },
      request: async () => "granted",
    },
    Linking: { canOpenURL: async () => true, openURL: async () => undefined },
    Share: { share: async () => ({ action: "sharedAction" }), dismissedAction: "dismissedAction", sharedAction: "sharedAction" },
  },
});

const { runAction, isActionAllowed, describeResult } = await import("../actionHelpers.ts");

const image = { id: "a", source: { uri: "https://example.com/a.jpg" }, uri: "https://example.com/a.jpg" };

test("permission flags default to allowed and can deny an action", () => {
  assert.equal(isActionAllowed("download"), true);
  assert.equal(isActionAllowed("delete", { delete: false }), false);
});

test("denied permission short-circuits before the adapter runs", async () => {
  let called = false;
  const r = await runAction("download", image, 0, {
    permissions: { download: false },
    adapters: { download: async () => { called = true; } },
  });
  assert.equal(called, false);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, "permission-denied");
});

test("download and share call the injected adapters", async () => {
  const calls: string[] = [];
  const adapters = {
    download: async () => { calls.push("download"); },
    share: async () => { calls.push("share"); },
  };
  assert.deepEqual(await runAction("download", image, 0, { adapters }), { ok: true, action: "download" });
  assert.deepEqual(await runAction("share", image, 0, { adapters }), { ok: true, action: "share" });
  assert.deepEqual(calls, ["download", "share"]);
});

test("delete goes through the caller-provided adapter with the index", async () => {
  let seen: [string | undefined, number] | null = null;
  const r = await runAction("delete", image, 2, {
    adapters: { delete: (_img, i) => { seen = [_img.id, i]; } },
  });
  assert.deepEqual(r, { ok: true, action: "delete" });
  assert.deepEqual(seen, ["a", 2]);
});

test("delete without an adapter is reported as unavailable", async () => {
  const r = await runAction("delete", image, 0, {});
  assert.equal(!r.ok && r.reason, "unavailable");
});

test("adapter failures are reported, not thrown", async () => {
  const r = await runAction("share", image, 0, {
    adapters: { share: async () => { throw new Error("network down"); } },
  });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, "failed");
  assert.equal(!r.ok && r.message, "network down");
});

test("permission errors from an adapter map to permission-denied", async () => {
  const r = await runAction("download", image, 0, {
    adapters: { download: async () => { const e = new Error("Storage permission denied"); e.name = "PermissionDenied"; throw e; } },
  });
  assert.equal(!r.ok && r.reason, "permission-denied");
});

test("a dismissed share sheet is reported as cancelled with no message", async () => {
  const r = await runAction("share", image, 0, {
    adapters: { share: async () => { throw new Error("cancelled"); } },
  });
  assert.equal(!r.ok && r.reason, "cancelled");
  assert.equal(describeResult(r), "");
});

test("default download opens the image URI through the OS", async () => {
  const r = await runAction("download", image, 0, {});
  assert.deepEqual(r, { ok: true, action: "download" });
  const missing = await runAction("download", { source: 1 }, 0, {});
  assert.equal(!missing.ok && missing.reason, "failed");
});
