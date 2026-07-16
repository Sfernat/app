import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, FlatList, Pressable, ActivityIndicator,
  RefreshControl, Modal, TextInput, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, spacing, radius, typography, shadow } from "@/src/theme";
import { ScreenHeader, StatusBadge, EmptyState, PrimaryButton } from "@/src/ui";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "asignada", label: "Asignadas" },
  { key: "en_ejecucion", label: "En ejecución" },
  { key: "cerrada", label: "Cerradas" },
  { key: "aprobada", label: "Aprobadas" },
];

export default function AdminOrdenes() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [techs, setTechs] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: "", description: "", service_type: "infraestructura",
    client_id: "", assigned_to: "", estimated_hours: "4", labor_cost_per_hour: "30000",
  });
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const [wos, cls, tcs] = await Promise.all([
        api.get("/work-orders"),
        api.get("/clients"),
        api.get("/users?role=tecnico"),
      ]);
      setOrders(wos);
      setClients(cls);
      setTechs(tcs);
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  const submit = async () => {
    if (!form.title || !form.client_id || !form.assigned_to) return;
    setCreating(true);
    try {
      await api.post("/work-orders", {
        title: form.title,
        description: form.description,
        service_type: form.service_type,
        client_id: form.client_id,
        assigned_to: form.assigned_to,
        estimated_hours: parseFloat(form.estimated_hours) || 1,
        labor_cost_per_hour: parseFloat(form.labor_cost_per_hour) || 0,
      });
      setShowCreate(false);
      setForm({ title: "", description: "", service_type: "infraestructura", client_id: "", assigned_to: "", estimated_hours: "4", labor_cost_per_hour: "30000" });
      load();
    } catch (e: any) {
      alert(e?.message || "Error");
    } finally { setCreating(false); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Órdenes de trabajo"
        subtitle={`${orders.length} totales · ${orders.filter(o => o.status === "en_ejecucion").length} en ejecución`}
        right={
          <Pressable testID="new-order-btn" onPress={() => setShowCreate(true)} style={styles.addBtn}>
            <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
          </Pressable>
        }
      />

      <View style={styles.chipRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
          {FILTERS.map((f) => (
            <Pressable
              key={f.key}
              testID={`filter-${f.key}`}
              onPress={() => setFilter(f.key)}
              style={[styles.chip, filter === f.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, filter === f.key && styles.chipTextActive]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100, paddingTop: spacing.sm }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          ListEmptyComponent={<EmptyState icon="clipboard-outline" title="Sin órdenes" subtitle="Crea una orden de trabajo" testID="empty-orders" />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => {
            const client = clients.find(c => c.id === item.client_id);
            const tech = techs.find(t => t.id === item.assigned_to);
            return (
              <Pressable
                testID={`order-card-${item.id}`}
                onPress={() => router.push(`/order/${item.id}`)}
                style={styles.orderCard}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
                  <StatusBadge status={item.status} />
                  <Text style={styles.orderMeta}>{item.estimated_hours}h est.</Text>
                </View>
                <Text style={styles.orderTitle}>{item.title}</Text>
                <Text style={styles.orderDesc} numberOfLines={2}>{item.description}</Text>
                <View style={styles.orderFooter}>
                  <View style={styles.footerItem}>
                    <Ionicons name="business-outline" size={14} color={colors.onSurfaceTertiary} />
                    <Text style={styles.footerText}>{client?.name || "—"}</Text>
                  </View>
                  <View style={styles.footerItem}>
                    <Ionicons name="person-outline" size={14} color={colors.onSurfaceTertiary} />
                    <Text style={styles.footerText}>{tech?.name || "—"}</Text>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <Modal visible={showCreate} animationType="slide" transparent onRequestClose={() => setShowCreate(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nueva orden de trabajo</Text>
              <Pressable onPress={() => setShowCreate(false)} testID="close-modal">
                <Ionicons name="close" size={24} color={colors.onSurface} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              <Field label="Título" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} testID="wo-title" />
              <Field label="Descripción" value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} multiline testID="wo-desc" />
              <Text style={styles.label}>Tipo de servicio</Text>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
                {["infraestructura", "mantenimiento"].map((t) => (
                  <Pressable key={t} onPress={() => setForm({ ...form, service_type: t })}
                    style={[styles.typePill, form.service_type === t && styles.typePillActive]}>
                    <Text style={[styles.typeText, form.service_type === t && styles.typeTextActive]}>
                      {t === "infraestructura" ? "Infraestructura" : "Mantenimiento"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Cliente</Text>
              <Picker items={clients.map(c => ({ id: c.id, label: c.name }))} value={form.client_id} onChange={(v) => setForm({ ...form, client_id: v })} testID="wo-client" />
              <Text style={styles.label}>Técnico asignado</Text>
              <Picker items={techs.map(t => ({ id: t.id, label: t.name }))} value={form.assigned_to} onChange={(v) => setForm({ ...form, assigned_to: v })} testID="wo-tech" />
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Field label="Horas est." value={form.estimated_hours} onChangeText={(v) => setForm({ ...form, estimated_hours: v })} keyboardType="numeric" testID="wo-hours" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Costo/hora COP" value={form.labor_cost_per_hour} onChangeText={(v) => setForm({ ...form, labor_cost_per_hour: v })} keyboardType="numeric" testID="wo-rate" />
                </View>
              </View>
              <PrimaryButton testID="submit-wo" label="Crear orden" icon="checkmark" onPress={submit} disabled={creating} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function Field({ label, testID, ...rest }: any) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        style={[styles.input, rest.multiline && { minHeight: 80, textAlignVertical: "top" }]}
        placeholderTextColor={colors.onSurfaceTertiary}
        {...rest}
      />
    </View>
  );
}

function Picker({ items, value, onChange, testID }: any) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {items.map((it: any) => (
          <Pressable
            key={it.id}
            testID={`${testID}-${it.id}`}
            onPress={() => onChange(it.id)}
            style={[styles.pickerPill, value === it.id && styles.pickerPillActive]}
          >
            <Text style={[styles.pickerText, value === it.id && styles.pickerTextActive]}>{it.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  addBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  chipRow: { height: 56, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  chipActive: { backgroundColor: colors.brand },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  chipTextActive: { color: colors.onBrandPrimary },
  orderCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  orderTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface, marginBottom: 4 },
  orderDesc: { fontSize: 13, color: colors.onSurfaceTertiary, marginBottom: spacing.md, lineHeight: 18 },
  orderMeta: { fontSize: 11, color: colors.onSurfaceTertiary, fontWeight: "600" },
  orderFooter: { flexDirection: "row", gap: spacing.lg, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.sm },
  footerItem: { flexDirection: "row", alignItems: "center", gap: 4, flex: 1 },
  footerText: { fontSize: 12, color: colors.onSurfaceSecondary, flex: 1 },
  modalRoot: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "90%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  modalTitle: { ...typography.h3 },
  label: { ...typography.label, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surfaceSecondary },
  typePill: { flex: 1, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary, alignItems: "center" },
  typePillActive: { backgroundColor: colors.brand },
  typeText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceSecondary },
  typeTextActive: { color: colors.onBrandPrimary },
  pickerPill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, borderWidth: 1, borderColor: colors.border },
  pickerPillActive: { backgroundColor: colors.brandTertiary, borderColor: colors.brand },
  pickerText: { fontSize: 13, color: colors.onSurfaceSecondary, fontWeight: "600" },
  pickerTextActive: { color: colors.brand },
});
