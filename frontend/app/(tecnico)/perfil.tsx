import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, typography, IMAGES } from "@/src/theme";
import { ScreenHeader, PrimaryButton } from "@/src/ui";

export default function Perfil() {
  const { user, logout } = useAuth();
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Perfil" />
      <View style={styles.card}>
        <View style={styles.avatarWrap}>
          <Image source={IMAGES.tools} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.avatarOverlay} />
          <Ionicons name="person" size={40} color="#fff" style={{ zIndex: 2 }} />
        </View>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.roleBadge}>
          <Ionicons name="shield-checkmark" size={14} color={colors.brand} />
          <Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text>
        </View>

        <View style={{ width: "100%", marginTop: spacing.xl }}>
          <Row icon="mail-outline" label="Email" value={user?.email || "—"} />
          <Row icon="call-outline" label="Teléfono" value={user?.phone || "—"} />
        </View>

        <View style={{ width: "100%", marginTop: spacing.xl }}>
          <PrimaryButton testID="logout-perfil" label="Cerrar sesión" icon="log-out" onPress={logout} />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Row({ icon, label, value }: any) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={20} color={colors.onSurfaceTertiary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  card: { margin: spacing.lg, padding: spacing.xl, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  avatarWrap: { width: 100, height: 100, borderRadius: 50, overflow: "hidden", alignItems: "center", justifyContent: "center", position: "relative" },
  avatarOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(186,74,52,0.7)", zIndex: 1 },
  name: { ...typography.h2, marginTop: spacing.md },
  email: { ...typography.bodySm, marginTop: 4 },
  roleBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.brandTertiary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, marginTop: spacing.md },
  roleText: { color: colors.brand, fontWeight: "700", fontSize: 11, letterSpacing: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontSize: 12, color: colors.onSurfaceTertiary },
  rowValue: { fontSize: 15, color: colors.onSurface, fontWeight: "600", marginTop: 2 },
});
