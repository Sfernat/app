import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, Pressable, TextInput, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator, Keyboard,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, typography, IMAGES } from "@/src/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { user, loading, login } = useAuth();
  const [email, setEmail] = useState("admin@soluciones6g.com");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!loading && user) {
      if (user.role === "admin") router.replace("/(admin)/dashboard");
      else if (user.role === "tecnico") router.replace("/(tecnico)/ordenes");
      else router.replace("/(cliente)/mis-servicios");
    }
  }, [user, loading]);

  const onLogin = async () => {
    Keyboard.dismiss();
    setErr("");
    setBusy(true);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (e: any) {
      setErr(e?.message || "Error al iniciar sesión");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (role: "admin" | "tecnico" | "cliente") => {
    setEmail(`${role}@soluciones6g.com`);
    setPassword(`${role}123`);
  };

  if (loading) {
    return (
      <View style={[styles.screen, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image source={IMAGES.hero} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient
            colors={["transparent", "rgba(28,31,35,0.4)", "rgba(28,31,35,0.95)"]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroContent}>
            <View style={styles.brandBadge}>
              <Ionicons name="hardware-chip" size={16} color={colors.onBrandPrimary} />
              <Text style={styles.brandBadgeText}>Soluciones 6G</Text>
            </View>
            <Text style={styles.heroTitle}>Gestión integral{"\n"}de servicios</Text>
            <Text style={styles.heroSub}>Ventas · Gastos · Órdenes · Flujo de caja</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Iniciar sesión</Text>
          <Text style={styles.subtitle}>Accede a tu entorno operativo o administrativo</Text>

          <View style={styles.roleRow}>
            {(["admin", "tecnico", "cliente"] as const).map((r) => (
              <Pressable
                key={r}
                testID={`demo-${r}-btn`}
                style={styles.rolePill}
                onPress={() => fillDemo(r)}
              >
                <Text style={styles.rolePillText}>{r === "admin" ? "Admin" : r === "tecnico" ? "Técnico" : "Cliente"}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Correo electrónico</Text>
            <TextInput
              testID="login-email-input"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="tu@email.com"
              placeholderTextColor={colors.onSurfaceTertiary}
              style={styles.input}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              testID="login-password-input"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.onSurfaceTertiary}
              style={styles.input}
            />
          </View>

          {err ? <Text style={styles.error} testID="login-error">{err}</Text> : null}

          <Pressable
            testID="login-submit-button"
            style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
            onPress={onLogin}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color={colors.onBrandPrimary} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>Ingresar</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.onBrandPrimary} />
              </>
            )}
          </Pressable>

          <Text style={styles.hint}>Demo: toca Admin / Técnico / Cliente para autollenar</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  hero: { height: 320, position: "relative", justifyContent: "flex-end" },
  heroContent: { padding: spacing.xl, paddingBottom: spacing.xxl },
  brandBadge: {
    flexDirection: "row",
    alignSelf: "flex-start",
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    gap: 6,
    alignItems: "center",
    marginBottom: spacing.md,
  },
  brandBadgeText: { color: colors.onBrandPrimary, fontSize: 13, fontWeight: "700" },
  heroTitle: { color: "#fff", fontSize: 32, fontWeight: "800", letterSpacing: -0.5, lineHeight: 36 },
  heroSub: { color: "#E5E7EB", fontSize: 14, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: spacing.lg,
    marginTop: -32,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { ...typography.h2 },
  subtitle: { ...typography.bodySm, marginTop: spacing.xs, marginBottom: spacing.lg },
  roleRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg },
  rolePill: {
    flex: 1,
    backgroundColor: colors.brandTertiary,
    paddingVertical: 10,
    borderRadius: radius.pill,
    alignItems: "center",
  },
  rolePillText: { color: colors.onBrandTertiary, fontWeight: "700", fontSize: 13 },
  field: { marginBottom: spacing.md },
  label: { ...typography.label, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.onSurface,
    backgroundColor: colors.surface,
  },
  error: {
    color: colors.error,
    backgroundColor: "#FEE2E2",
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  primaryBtn: {
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontSize: 16, fontWeight: "700" },
  hint: { ...typography.caption, textAlign: "center", marginTop: spacing.md },
});
