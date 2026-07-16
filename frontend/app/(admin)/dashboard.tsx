import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable, Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, typography, formatCOP, formatCOPFull, shadow } from "@/src/theme";
import { ScreenHeader } from "@/src/ui";

const { width } = Dimensions.get("window");
const cardWidth = (width - spacing.lg * 2 - spacing.md) / 2;

type Kpi = {
  sales: number; expenses: number; cash_flow: number; invoiced: number;
  paid: number; pending: number; work_orders_open: number; work_orders_closed: number;
};

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const [period, setPeriod] = useState<"hoy" | "mes" | "anio">("mes");
  const [kpi, setKpi] = useState<Kpi | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.get<Kpi>(`/dashboard/kpis?period=${period}`);
      setKpi(data);
    } catch (e) {
      console.log("kpi err", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title={`Hola, ${user?.name?.split(" ")[0] || "Admin"}`}
        subtitle="Panel administrativo"
        right={
          <Pressable testID="logout-btn" onPress={logout} style={styles.iconBtn}>
            <Ionicons name="log-out-outline" size={22} color={colors.onSurfaceSecondary} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        <View style={styles.segment}>
          {(["hoy", "mes", "anio"] as const).map((p) => (
            <Pressable
              key={p}
              testID={`period-${p}`}
              onPress={() => setPeriod(p)}
              style={[styles.segmentItem, period === p && styles.segmentItemActive]}
            >
              <Text style={[styles.segmentText, period === p && styles.segmentTextActive]}>
                {p === "hoy" ? "Hoy" : p === "mes" ? "Mes" : "Año"}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.grid}>
              <KpiCard
                testID="kpi-sales"
                label="Ventas"
                value={formatCOP(kpi?.sales || 0)}
                sub={formatCOPFull(kpi?.sales || 0)}
                icon="trending-up"
                accent={colors.success}
              />
              <KpiCard
                testID="kpi-expenses"
                label="Gastos"
                value={formatCOP(kpi?.expenses || 0)}
                sub={formatCOPFull(kpi?.expenses || 0)}
                icon="trending-down"
                accent={colors.error}
              />
              <KpiCard
                testID="kpi-cashflow"
                label="Flujo de caja"
                value={formatCOP(kpi?.cash_flow || 0)}
                sub={formatCOPFull(kpi?.cash_flow || 0)}
                icon="wallet"
                accent={colors.brand}
              />
              <KpiCard
                testID="kpi-invoiced"
                label="Facturación"
                value={formatCOP(kpi?.invoiced || 0)}
                sub={`Pagado ${formatCOP(kpi?.paid || 0)}`}
                icon="document-text"
                accent={colors.warning}
              />
            </View>

            <View style={styles.opsCard}>
              <Text style={styles.opsTitle}>Órdenes de trabajo</Text>
              <View style={styles.opsRow}>
                <View style={styles.opsItem}>
                  <Text style={styles.opsValue} testID="ops-open">{kpi?.work_orders_open ?? 0}</Text>
                  <Text style={styles.opsLabel}>Abiertas</Text>
                </View>
                <View style={styles.opsDivider} />
                <View style={styles.opsItem}>
                  <Text style={styles.opsValue} testID="ops-closed">{kpi?.work_orders_closed ?? 0}</Text>
                  <Text style={styles.opsLabel}>Cerradas</Text>
                </View>
                <View style={styles.opsDivider} />
                <View style={styles.opsItem}>
                  <Text style={styles.opsValue}>{formatCOP(kpi?.pending || 0)}</Text>
                  <Text style={styles.opsLabel}>Por cobrar</Text>
                </View>
              </View>
            </View>

            <Text style={[typography.label, { marginTop: spacing.xl, marginBottom: spacing.sm }]}>
              Salud del negocio
            </Text>
            <View style={styles.healthCard}>
              <Ionicons
                name={
                  (kpi?.cash_flow ?? 0) >= 0 ? "checkmark-circle" : "warning"
                }
                size={28}
                color={(kpi?.cash_flow ?? 0) >= 0 ? colors.success : colors.error}
              />
              <Text style={styles.healthText}>
                {(kpi?.cash_flow ?? 0) >= 0
                  ? `Margen positivo de ${formatCOPFull(kpi?.cash_flow || 0)} este periodo.`
                  : `Alerta: gastos superan ventas por ${formatCOPFull(Math.abs(kpi?.cash_flow || 0))}.`}
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function KpiCard({ label, value, sub, icon, accent, testID }: any) {
  return (
    <View style={[styles.kpi, { width: cardWidth }]} testID={testID}>
      <View style={[styles.kpiIcon, { backgroundColor: accent + "20" }]}>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiSub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.pill,
    padding: 4,
    marginBottom: spacing.lg,
  },
  segmentItem: { flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: "center" },
  segmentItemActive: { backgroundColor: colors.surfaceSecondary, ...shadow.card },
  segmentText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  segmentTextActive: { color: colors.brand },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  kpi: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kpiIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  kpiLabel: { fontSize: 13, color: colors.onSurfaceTertiary, marginBottom: 4 },
  kpiValue: { fontSize: 22, fontWeight: "800", color: colors.onSurface, letterSpacing: -0.3 },
  kpiSub: { fontSize: 11, color: colors.onSurfaceTertiary, marginTop: 4 },
  opsCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  opsTitle: { color: "#fff", fontSize: 13, fontWeight: "600", marginBottom: spacing.md, opacity: 0.7 },
  opsRow: { flexDirection: "row", alignItems: "center" },
  opsItem: { flex: 1, alignItems: "center" },
  opsValue: { color: "#fff", fontSize: 22, fontWeight: "800" },
  opsLabel: { color: "#9CA3AF", fontSize: 12, marginTop: 2 },
  opsDivider: { width: 1, height: 32, backgroundColor: "#3A4149" },
  healthCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  healthText: { flex: 1, fontSize: 14, color: colors.onSurface, lineHeight: 20 },
});
