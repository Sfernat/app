import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl, Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api } from "@/src/api";
import { colors, spacing, radius } from "@/src/theme";
import { ScreenHeader, StatusBadge, EmptyState } from "@/src/ui";

export default function MisServicios() {
  const [requests, setRequests] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"solicitudes" | "ordenes">("solicitudes");

  const load = useCallback(async () => {
    try {
      const [r, o] = await Promise.all([api.get("/service-requests"), api.get("/work-orders")]);
      setRequests(r); setOrders(o);
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const data = tab === "solicitudes" ? requests : orders;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Mis servicios" subtitle="Solicitudes y órdenes en curso" />

      <View style={styles.tabRow}>
        {[
          { k: "solicitudes", l: "Solicitudes" },
          { k: "ordenes", l: "Órdenes" },
        ].map((t) => (
          <Pressable
            key={t.k}
            testID={`c-tab-${t.k}`}
            style={[styles.tab, tab === t.k && styles.tabActive]}
            onPress={() => setTab(t.k as any)}
          >
            <Text style={[styles.tabText, tab === t.k && styles.tabTextActive]}>{t.l}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          ListEmptyComponent={<EmptyState icon="construct-outline" title="Sin registros" subtitle="Aún no tienes solicitudes registradas" />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
                <StatusBadge status={item.status} />
                <Text style={styles.svcType}>{item.service_type}</Text>
              </View>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
              {tab === "ordenes" && (
                <View style={styles.metaRow}>
                  <Ionicons name="time-outline" size={14} color={colors.onSurfaceTertiary} />
                  <Text style={styles.metaText}>{item.actual_hours || 0}h ejecutadas</Text>
                </View>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  tabRow: { flexDirection: "row", paddingHorizontal: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  tab: { flex: 1, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary, alignItems: "center" },
  tabActive: { backgroundColor: colors.brandTertiary },
  tabText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  tabTextActive: { color: colors.brand },
  card: { backgroundColor: colors.surfaceSecondary, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 16, fontWeight: "700", color: colors.onSurface, marginBottom: 4 },
  desc: { fontSize: 13, color: colors.onSurfaceTertiary, lineHeight: 18 },
  svcType: { fontSize: 11, color: colors.onSurfaceTertiary, fontWeight: "600", textTransform: "uppercase" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  metaText: { fontSize: 12, color: colors.onSurfaceSecondary },
});
