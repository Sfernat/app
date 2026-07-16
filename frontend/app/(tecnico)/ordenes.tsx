import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, ScrollView, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, spacing, radius } from "@/src/theme";
import { ScreenHeader, StatusBadge, EmptyState } from "@/src/ui";

const FILTERS = [
  { key: "all", label: "Todas" },
  { key: "asignada", label: "Por iniciar" },
  { key: "en_ejecucion", label: "En ejecución" },
  { key: "cerrada", label: "Cerradas" },
];

export default function TecOrdenes() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [wos, cls] = await Promise.all([api.get("/work-orders"), api.get("/clients")]);
      setOrders(wos); setClients(cls);
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Mis órdenes"
        subtitle={`${orders.filter(o => o.status === "asignada").length} pendientes de iniciar`}
      />

      <View style={styles.chipRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
          {FILTERS.map((f) => (
            <Pressable
              key={f.key}
              testID={`t-filter-${f.key}`}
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
          contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          ListEmptyComponent={<EmptyState icon="briefcase-outline" title="Sin asignaciones" subtitle="Cuando el admin te asigne órdenes aparecerán aquí" />}
          renderItem={({ item }) => {
            const client = clients.find(c => c.id === item.client_id);
            const cta = item.status === "asignada" ? "Iniciar" : item.status === "en_ejecucion" ? "Continuar" : "Ver";
            return (
              <Pressable testID={`t-order-${item.id}`} onPress={() => router.push(`/order/${item.id}`)} style={styles.card}>
                <View style={styles.cardHead}>
                  <StatusBadge status={item.status} />
                  <View style={styles.serviceTag}>
                    <Ionicons name={item.service_type === "infraestructura" ? "build" : "settings"} size={12} color={colors.brand} />
                    <Text style={styles.serviceTagText}>{item.service_type}</Text>
                  </View>
                </View>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <View style={styles.cardMeta}>
                  <Ionicons name="business-outline" size={14} color={colors.onSurfaceTertiary} />
                  <Text style={styles.cardMetaText}>{client?.name || "—"}</Text>
                </View>
                <View style={styles.cardMeta}>
                  <Ionicons name="time-outline" size={14} color={colors.onSurfaceTertiary} />
                  <Text style={styles.cardMetaText}>{item.actual_hours}h / {item.estimated_hours}h estimadas</Text>
                </View>
                <View style={styles.ctaRow}>
                  <Text style={styles.ctaText}>{cta}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.brand} />
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  chipRow: { height: 56, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: colors.border },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  chipActive: { backgroundColor: colors.brand },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  chipTextActive: { color: colors.onBrandPrimary },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm },
  serviceTag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: colors.brandTertiary, borderRadius: radius.pill },
  serviceTagText: { fontSize: 11, color: colors.brand, fontWeight: "700" },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.sm },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  cardMetaText: { fontSize: 13, color: colors.onSurfaceSecondary },
  ctaRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider, gap: 4 },
  ctaText: { color: colors.brand, fontWeight: "700", fontSize: 14 },
});
