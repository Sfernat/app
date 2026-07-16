import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius, statusColors } from "@/src/theme";

export function StatusBadge({ status, testID }: { status: string; testID?: string }) {
  const s = statusColors[status] || statusColors.solicitada;
  return (
    <View testID={testID} style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function EmptyState({ icon, title, subtitle, testID }: any) {
  return (
    <View style={styles.empty} testID={testID}>
      <View style={styles.emptyIconWrap}>
        <Ionicons name={icon || "file-tray"} size={40} color={colors.brand} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export function PrimaryButton({
  onPress, label, icon, disabled, testID, style,
}: any) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={[styles.primary, disabled && { opacity: 0.5 }, style]}
    >
      {icon ? <Ionicons name={icon} size={18} color={colors.onBrandPrimary} /> : null}
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({ onPress, label, icon, testID, style }: any) {
  return (
    <Pressable testID={testID} onPress={onPress} style={[styles.secondary, style]}>
      {icon ? <Ionicons name={icon} size={18} color={colors.brand} /> : null}
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.3 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: colors.surface,
  },
  headerTitle: { fontSize: 28, fontWeight: "800", color: colors.onSurface, letterSpacing: -0.5 },
  headerSub: { fontSize: 14, color: colors.onSurfaceTertiary, marginTop: 2 },
  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  emptyIconWrap: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.brandTertiary,
    alignItems: "center", justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  emptySub: { fontSize: 14, color: colors.onSurfaceTertiary, textAlign: "center" },
  primary: {
    backgroundColor: colors.brand, borderRadius: radius.md,
    paddingVertical: 16, paddingHorizontal: spacing.lg,
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.sm,
  },
  primaryText: { color: colors.onBrandPrimary, fontSize: 16, fontWeight: "700" },
  secondary: {
    backgroundColor: colors.brandTertiary, borderRadius: radius.md,
    paddingVertical: 14, paddingHorizontal: spacing.lg,
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.sm,
  },
  secondaryText: { color: colors.onBrandTertiary, fontSize: 15, fontWeight: "700" },
});
