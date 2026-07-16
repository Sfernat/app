import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, typography } from "@/src/theme";
import { ScreenHeader, PrimaryButton } from "@/src/ui";

export default function Solicitar() {
  const { user } = useAuth();
  const router = useRouter();
  const [clients, setClients] = useState<any[]>([]);
  const [form, setForm] = useState({
    title: "", description: "", priority: "media", service_type: "mantenimiento", client_id: "",
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get("/clients").then((cs) => {
      setClients(cs);
      if (cs[0]) setForm(f => ({ ...f, client_id: cs[0].id }));
    }).catch(() => {});
  }, []);

  const submit = async () => {
    if (!form.title || !form.description || !form.client_id) {
      Alert.alert("Falta información", "Completa título, descripción y cliente");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/service-requests", form);
      Alert.alert("Solicitud enviada", "El administrador revisará y asignará un técnico", [
        { text: "OK", onPress: () => router.push("/(cliente)/mis-servicios") },
      ]);
      setForm({ title: "", description: "", priority: "media", service_type: "mantenimiento", client_id: form.client_id });
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo enviar");
    } finally { setSubmitting(false); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Solicitar servicio" subtitle="Describe la necesidad de tu proyecto" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Tipo de servicio</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
            {["infraestructura", "mantenimiento"].map((t) => (
              <Pressable key={t} onPress={() => setForm({ ...form, service_type: t })} testID={`sv-${t}`}
                style={[styles.optBig, form.service_type === t && styles.optBigActive]}>
                <Ionicons
                  name={t === "infraestructura" ? "build" : "construct"}
                  size={22}
                  color={form.service_type === t ? colors.brand : colors.onSurfaceTertiary}
                />
                <Text style={[styles.optBigText, form.service_type === t && styles.optBigTextActive]}>
                  {t === "infraestructura" ? "Infraestructura" : "Mantenimiento"}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Cliente / Proyecto</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginBottom: spacing.md }}>
            {clients.map(c => (
              <Pressable key={c.id} testID={`sv-client-${c.id}`} onPress={() => setForm({ ...form, client_id: c.id })}
                style={[styles.pill, form.client_id === c.id && styles.pillActive]}>
                <Text style={[styles.pillText, form.client_id === c.id && styles.pillTextActive]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={styles.label}>Título</Text>
          <TextInput testID="sv-title" style={styles.input} value={form.title} onChangeText={v => setForm({ ...form, title: v })}
            placeholder="Ej. Falla en tablero eléctrico" placeholderTextColor={colors.onSurfaceTertiary} />

          <Text style={styles.label}>Descripción</Text>
          <TextInput testID="sv-desc" style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]}
            multiline value={form.description} onChangeText={v => setForm({ ...form, description: v })}
            placeholder="Detalla el problema o servicio requerido" placeholderTextColor={colors.onSurfaceTertiary} />

          <Text style={styles.label}>Prioridad</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.xl }}>
            {["baja", "media", "alta"].map((p) => (
              <Pressable key={p} onPress={() => setForm({ ...form, priority: p })} testID={`sv-prio-${p}`}
                style={[styles.pill, { flex: 1 }, form.priority === p && styles.pillActive]}>
                <Text style={[styles.pillText, form.priority === p && styles.pillTextActive]}>{p.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>

          <PrimaryButton testID="sv-submit" label={submitting ? "Enviando..." : "Enviar solicitud"} icon="send" onPress={submit} disabled={submitting} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  label: { ...typography.label, marginBottom: 6, marginTop: spacing.sm },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 14, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surfaceSecondary, marginBottom: spacing.md },
  optBig: { flex: 1, alignItems: "center", padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, borderWidth: 2, borderColor: colors.border, gap: spacing.sm },
  optBigActive: { borderColor: colors.brand, backgroundColor: colors.brandTertiary },
  optBigText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceSecondary },
  optBigTextActive: { color: colors.brand },
  pill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  pillActive: { backgroundColor: colors.brand },
  pillText: { fontSize: 12, fontWeight: "700", color: colors.onSurfaceSecondary },
  pillTextActive: { color: colors.onBrandPrimary },
});
