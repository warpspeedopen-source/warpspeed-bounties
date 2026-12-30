import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { isActionAllowed } from "./actionHelpers";
import type { ActionState, PreviewAction, PreviewPermissions } from "./types";

export interface ActionBarProps {
  permissions?: PreviewPermissions;
  /** Hide actions the host did not enable. Delete is hidden unless a delete adapter exists. */
  showDelete: boolean;
  state: ActionState;
  bottomInset?: number;
  onAction: (action: PreviewAction) => void;
}

const LABELS: Record<PreviewAction, string> = {
  download: "Download",
  share: "Share",
  delete: "Delete",
};

export function ActionBar({ permissions, showDelete, state, bottomInset = 0, onAction }: ActionBarProps) {
  const actions: PreviewAction[] = showDelete ? ["download", "share", "delete"] : ["download", "share"];
  const busy = state.status === "running";
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottomInset, 12) }]} accessibilityRole="toolbar">
      {actions.map((action) => {
        const allowed = isActionAllowed(action, permissions);
        const disabled = busy || !allowed;
        return (
          <Pressable
            key={action}
            onPress={() => onAction(action)}
            disabled={disabled}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={LABELS[action]}
            accessibilityState={{ disabled, busy: busy && state.action === action }}
            accessibilityHint={allowed ? undefined : "Not permitted"}
          >
            {busy && state.action === action ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={[styles.label, disabled && styles.disabled]}>{LABELS[action]}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 12,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  button: {
    minWidth: 88,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  disabled: {
    color: "#777",
  },
});
