import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, FlatList, Pressable, ActivityIndicator,
  Modal, TextInput, KeyboardAvoidingView, Platform, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, spacing, radius, typography, formatCOPFull } from "@/src/theme";
import { ScreenHeader, PrimaryButton } from "@/src/ui";

type Tab = "ventas" | "gastos" | "facturas";
const TABS: { key: Tab; label: string; icon: any }[] = [
  { key: "ventas", label: "Ventas", icon: "trending-up" },
  { key: "gastos", label: "Gastos", icon: "trending-down" },
  { key: "facturas", label: "Facturas", icon: "document-text" },
];

export default function Finanzas() {
  const [tab, setTab] = useState<Tab>("ventas");
  const [sales, setSales] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<any>({});

  const load = useCallback(async () => {
    try {
      const [s, e, i, c] = await Promise.all([
        api.get("/sales"),
        api.get("/expenses"),
        api.get("/invoices"),
        api.get("/clients"),
      ]);
      setSales(s); setExpenses(e); setInvoices(i); setClients(c);
    } catch (err) { console.log(err); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    if (tab === "ventas") setForm({ client_id: clients[0]?.id, description: "", amount: "" });
    else if (tab === "gastos") setForm({ category: "material", description: "", amount: "" });
    else setForm({ client_id: clients[0]?.id, invoice_number: "", amount: "", status: "emitida" });
    setShowModal(true);
  };

  const submit = async () => {
    try {
      const amt = parseFloat(form.amount);
      if (isNaN(amt) || amt <= 0) { alert("Monto inválido"); return; }
      if (tab === "ventas") {
        await api.post("/sales", { ...form, amount: amt });
      } else if (tab === "gastos") {
        await api.post("/expenses", { ...form, amount: amt });
      } else {
        if (!form.invoice_number) { alert("Número de factura requerido"); return; }
        await api.post("/invoices", { ...form, amount: amt });
      }
      setShowModal(false);
      load();
    } catch (e: any) { alert(e?.message || "Error"); }
  };

  const data = tab === "ventas" ? sales : tab === "gastos" ? expenses : invoices;
  const total = data.reduce((s, x) => s + (x.amount || 0), 0);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Finanzas"
        subtitle="Ventas, gastos y facturación"
        right={
          <Pressable testID="new-fin-btn" onPress={openCreate} style={styles.addBtn}>
            <Ionicons name="add" size={22} color={colors.onBrandPrimary} />
          </Pressable>
        }
      />

      <View style={styles.tabRow}>
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            testID={`tab-${t.key}`}
            onPress={() => setTab(t.key)}
            style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
          >
            <Ionicons name={t.icon} size={16} color={tab === t.key ? colors.brand : colors.onSurfaceTertiary} />
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total {tab}</Text>
        <Text style={styles.totalValue} testID="fin-total">{formatCOPFull(total)}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingTop: 0, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={<Text style={{ textAlign: "center", padding: spacing.xl, color: colors.onSurfaceTertiary }}>Sin registros</Text>}
          renderItem={({ item }) => {
            const client = clients.find(c => c.id === item.client_id);
            return (
              <View style={styles.row} testID={`fin-item-${item.id}`}>
                <View style={[styles.rowIcon, { backgroundColor: tab === "gastos" ? "#FEE2E2" : "#D1FAE5" }]}>
                  <Ionicons
                    name={tab === "gastos" ? "arrow-down" : "arrow-up"}
                    size={16}
                    color={tab === "gastos" ? colors.error : colors.success}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.description || item.invoice_number}
                  </Text>
                  <Text style={styles.rowSub}>
                    {tab === "gastos" ? item.category : client?.name || "—"}
                    {tab === "facturas" && ` · ${item.status}`}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: tab === "gastos" ? colors.error : colors.success }]}>
                  {tab === "gastos" ? "-" : "+"}{formatCOPFull(item.amount)}
                </Text>
              </View>
            );
          }}
        />
      )}

      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={typography.h3}>Nuevo {tab === "ventas" ? "venta" : tab === "gastos" ? "gasto" : "factura"}</Text>
              <Pressable onPress={() => setShowModal(false)}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              {tab !== "gastos" && (
                <>
                  <Text style={styles.label}>Cliente</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginBottom: spacing.md }}>
                    {clients.map(c => (
                      <Pressable key={c.id} onPress={() => setForm({ ...form, client_id: c.id })}
                        style={[styles.pill, form.client_id === c.id && styles.pillActive]}
                        testID={`client-${c.id}`}>
                        <Text style={[styles.pillText, form.client_id === c.id && styles.pillTextActive]}>{c.name}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}
              {tab === "gastos" && (
                <>
                  <Text style={styles.label}>Categoría</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>
                    {["material", "repuesto", "tercerizado", "mano_obra", "otro"].map(c => (
                      <Pressable key={c} onPress={() => setForm({ ...form, category: c })}
                        style={[styles.pill, form.category === c && styles.pillActive]}>
                        <Text style={[styles.pillText, form.category === c && styles.pillTextActive]}>{c}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              {tab === "facturas" && (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={styles.label}>Número de factura</Text>
                  <TextInput testID="fin-invoice-num" style={styles.input} value={form.invoice_number} onChangeText={v => setForm({ ...form, invoice_number: v })} placeholder="F-XXXX" placeholderTextColor={colors.onSurfaceTertiary} />
                </View>
              )}
              {(tab === "ventas" || tab === "gastos") && (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={styles.label}>Descripción</Text>
                  <TextInput testID="fin-desc" style={styles.input} value={form.description} onChangeText={v => setForm({ ...form, description: v })} placeholder="Detalle" placeholderTextColor={colors.onSurfaceTertiary} />
                </View>
              )}
              <Text style={styles.label}>Monto (COP)</Text>
              <TextInput testID="fin-amount" style={styles.input} value={form.amount} onChangeText={v => setForm({ ...form, amount: v })} keyboardType="numeric" placeholder="0" placeholderTextColor={colors.onSurfaceTertiary} />
              <View style={{ marginTop: spacing.lg }}>
                <PrimaryButton testID="fin-submit" label="Guardar" icon="checkmark" onPress={submit} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  addBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  tabRow: { flexDirection: "row", paddingHorizontal: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  tabBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  tabBtnActive: { backgroundColor: colors.brandTertiary },
  tabText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  tabTextActive: { color: colors.brand },
  totalCard: { marginHorizontal: spacing.lg, marginBottom: spacing.md, backgroundColor: colors.surfaceInverse, padding: spacing.lg, borderRadius: radius.md },
  totalLabel: { color: "#9CA3AF", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 },
  totalValue: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 14, fontWeight: "600", color: colors.onSurface },
  rowSub: { fontSize: 12, color: colors.onSurfaceTertiary, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: "700" },
  modalRoot: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "85%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  label: { ...typography.label, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surfaceSecondary },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  pillActive: { backgroundColor: colors.brand },
  pillText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceSecondary },
  pillTextActive: { color: colors.onBrandPrimary },
});
