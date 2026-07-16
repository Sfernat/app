import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, TextInput,
  Modal, KeyboardAvoidingView, Platform, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, typography, formatCOPFull } from "@/src/theme";
import { StatusBadge, PrimaryButton, SecondaryButton } from "@/src/ui";

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [wo, setWo] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [techs, setTechs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showActivity, setShowActivity] = useState(false);
  const [actForm, setActForm] = useState({ description: "", hours: "1", photos: [] as string[] });

  const [showResource, setShowResource] = useState(false);
  const [resForm, setResForm] = useState({ kind: "material", name: "", quantity: "1", unit_cost: "0", supplier: "" });

  const [showClose, setShowClose] = useState(false);
  const [closeForm, setCloseForm] = useState({ final_notes: "", client_signature: "", client_approved: true });

  const canEdit = user?.role === "admin" || (user?.role === "tecnico" && wo?.assigned_to === user?.id);
  const isAdmin = user?.role === "admin";

  const [showNotify, setShowNotify] = useState(false);
  const [notifyForm, setNotifyForm] = useState({ message: "", channel: "both" as "sms" | "whatsapp" | "both" });
  const [notifyResult, setNotifyResult] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const [w, cls, ts] = await Promise.all([
        api.get(`/work-orders/${id}`),
        api.get("/clients"),
        user?.role === "admin" ? api.get("/users?role=tecnico") : Promise.resolve([]),
      ]);
      setWo(w); setClients(cls); setTechs(ts);
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo cargar");
    } finally { setLoading(false); }
  }, [id, user]);

  useEffect(() => { load(); }, [load]);

  const start = async () => {
    setBusy(true);
    try { await api.post(`/work-orders/${id}/start`); await load(); }
    catch (e: any) { Alert.alert("Error", e?.message); }
    finally { setBusy(false); }
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permiso requerido", "Permite acceso a fotos"); return; }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5, base64: true, allowsEditing: false,
    });
    if (!r.canceled && r.assets[0]?.base64) {
      const b64 = `data:image/jpeg;base64,${r.assets[0].base64}`;
      setActForm(f => ({ ...f, photos: [...f.photos, b64] }));
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permiso requerido", "Permite acceso a cámara"); return; }
    const r = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true });
    if (!r.canceled && r.assets[0]?.base64) {
      const b64 = `data:image/jpeg;base64,${r.assets[0].base64}`;
      setActForm(f => ({ ...f, photos: [...f.photos, b64] }));
    }
  };

  const submitActivity = async () => {
    if (!actForm.description) { Alert.alert("Falta descripción"); return; }
    setBusy(true);
    try {
      await api.post(`/work-orders/${id}/activities`, {
        description: actForm.description,
        hours: parseFloat(actForm.hours) || 0,
        photos: actForm.photos,
      });
      setShowActivity(false);
      setActForm({ description: "", hours: "1", photos: [] });
      await load();
    } catch (e: any) { Alert.alert("Error", e?.message); }
    finally { setBusy(false); }
  };

  const submitResource = async () => {
    if (!resForm.name) { Alert.alert("Falta nombre"); return; }
    setBusy(true);
    try {
      await api.post(`/work-orders/${id}/resources`, {
        kind: resForm.kind,
        name: resForm.name,
        quantity: parseFloat(resForm.quantity) || 1,
        unit_cost: parseFloat(resForm.unit_cost) || 0,
        supplier: resForm.supplier || null,
      });
      setShowResource(false);
      setResForm({ kind: "material", name: "", quantity: "1", unit_cost: "0", supplier: "" });
      await load();
    } catch (e: any) { Alert.alert("Error", e?.message); }
    finally { setBusy(false); }
  };

  const submitClose = async () => {
    if (!closeForm.final_notes || !closeForm.client_signature) {
      Alert.alert("Falta información", "Completa notas finales y firma del cliente"); return;
    }
    setBusy(true);
    try {
      await api.post(`/work-orders/${id}/close`, closeForm);
      setShowClose(false);
      await load();
      Alert.alert("Orden cerrada", "La orden fue cerrada y aprobada");
    } catch (e: any) { Alert.alert("Error", e?.message); }
    finally { setBusy(false); }
  };

  const submitNotify = async () => {
    if (!notifyForm.message.trim()) { Alert.alert("Falta mensaje"); return; }
    setBusy(true);
    setNotifyResult(null);
    try {
      const res = await api.post("/notifications/send", {
        to_client_id: wo.client_id,
        message: notifyForm.message,
        channel: notifyForm.channel,
      });
      setNotifyResult(res);
      if (res.sms?.delivered || res.whatsapp?.delivered) {
        setNotifyForm({ ...notifyForm, message: "" });
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo enviar");
    } finally { setBusy(false); }
  };

  if (loading || !wo) {
    return (
      <SafeAreaView style={styles.screen}>
        <ActivityIndicator color={colors.brand} style={{ marginTop: 60 }} />
      </SafeAreaView>
    );
  }

  const client = clients.find(c => c.id === wo.client_id);
  const tech = techs.find(t => t.id === wo.assigned_to);
  const resourcesCost = (wo.resources || []).reduce((s: number, r: any) => s + (r.total_cost || 0), 0);
  const laborCost = (wo.actual_hours || 0) * (wo.labor_cost_per_hour || 0);
  const totalCost = resourcesCost + laborCost;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} testID="back-btn" style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>Orden #{wo.id.slice(0, 6).toUpperCase()}</Text>
        {isAdmin ? (
          <Pressable onPress={() => { setNotifyResult(null); setShowNotify(true); }} testID="notify-btn" style={styles.backBtn}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.brand} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 140 }}>
        <View style={styles.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
            <StatusBadge status={wo.status} testID="wo-status" />
            <Text style={styles.svcType}>{wo.service_type}</Text>
          </View>
          <Text style={styles.title}>{wo.title}</Text>
          <Text style={styles.desc}>{wo.description}</Text>

          <View style={styles.metaGrid}>
            <MetaItem icon="business-outline" label="Cliente" value={client?.name || "—"} />
            {tech && <MetaItem icon="person-outline" label="Técnico" value={tech.name} />}
            <MetaItem icon="time-outline" label="Ejecutado" value={`${wo.actual_hours || 0}h / ${wo.estimated_hours}h`} />
            <MetaItem icon="cash-outline" label="Costo/hora" value={formatCOPFull(wo.labor_cost_per_hour)} />
          </View>
        </View>

        <View style={[styles.card, { marginTop: spacing.md }]}>
          <Text style={styles.sectionTitle}>Costos acumulados</Text>
          <CostRow label="Mano de obra" value={laborCost} />
          <CostRow label="Materiales / recursos" value={resourcesCost} />
          <View style={styles.divider} />
          <View style={styles.costRow}>
            <Text style={styles.costTotalLabel}>Total</Text>
            <Text style={styles.costTotalValue} testID="wo-total-cost">{formatCOPFull(totalCost)}</Text>
          </View>
        </View>

        <View style={{ marginTop: spacing.lg, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={typography.h3}>Actividades ({wo.activities?.length || 0})</Text>
          {canEdit && wo.status !== "cerrada" && wo.status !== "aprobada" && (
            <Pressable testID="add-activity-btn" onPress={() => setShowActivity(true)} style={styles.chipBtn}>
              <Ionicons name="add" size={16} color={colors.brand} />
              <Text style={styles.chipBtnText}>Agregar</Text>
            </Pressable>
          )}
        </View>

        {(wo.activities || []).map((a: any) => (
          <View key={a.id} style={[styles.card, { marginTop: spacing.sm }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.activityDate}>{new Date(a.created_at).toLocaleString("es-CO")}</Text>
              <Text style={styles.activityHours}>{a.hours}h</Text>
            </View>
            <Text style={styles.activityDesc}>{a.description}</Text>
            {a.photos?.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.sm }}>
                {a.photos.map((p: string, i: number) => (
                  <Image key={i} source={p} style={styles.thumb} contentFit="cover" />
                ))}
              </ScrollView>
            )}
          </View>
        ))}

        <View style={{ marginTop: spacing.lg, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={typography.h3}>Recursos ({wo.resources?.length || 0})</Text>
          {canEdit && wo.status !== "cerrada" && wo.status !== "aprobada" && (
            <Pressable testID="add-resource-btn" onPress={() => setShowResource(true)} style={styles.chipBtn}>
              <Ionicons name="add" size={16} color={colors.brand} />
              <Text style={styles.chipBtnText}>Agregar</Text>
            </Pressable>
          )}
        </View>

        {(wo.resources || []).map((r: any) => (
          <View key={r.id} style={styles.resourceRow}>
            <View style={styles.resourceKindBadge}>
              <Text style={styles.resourceKindText}>{r.kind}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.resourceName}>{r.name}</Text>
              <Text style={styles.resourceMeta}>{r.quantity} × {formatCOPFull(r.unit_cost)}</Text>
            </View>
            <Text style={styles.resourceTotal}>{formatCOPFull(r.total_cost)}</Text>
          </View>
        ))}

        {wo.final_notes && (
          <View style={[styles.card, { marginTop: spacing.lg, backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" }]}>
            <Text style={styles.sectionTitle}>Cierre</Text>
            <Text style={styles.descSmall}>{wo.final_notes}</Text>
            <Text style={styles.signatureLabel}>Firma cliente: <Text style={{ fontWeight: "700" }}>{wo.client_signature}</Text></Text>
            {wo.client_approved && (
              <View style={styles.approvedRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={{ color: colors.success, fontWeight: "700" }}>Aprobada por cliente</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {canEdit && (
        <View style={styles.stickyCTA}>
          {wo.status === "asignada" && (
            <PrimaryButton testID="start-wo-btn" label={busy ? "Iniciando..." : "Iniciar orden"} icon="play" onPress={start} disabled={busy} />
          )}
          {wo.status === "en_ejecucion" && (
            <PrimaryButton testID="close-wo-btn" label="Cerrar orden" icon="checkmark-done" onPress={() => setShowClose(true)} />
          )}
        </View>
      )}

      {/* Activity Modal */}
      <Modal visible={showActivity} transparent animationType="slide" onRequestClose={() => setShowActivity(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={typography.h3}>Registrar actividad</Text>
              <Pressable onPress={() => setShowActivity(false)}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Descripción de actividades realizadas</Text>
              <TextInput testID="activity-desc" multiline style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]}
                value={actForm.description} onChangeText={v => setActForm({ ...actForm, description: v })}
                placeholder="Describe qué se hizo..." placeholderTextColor={colors.onSurfaceTertiary} />
              <Text style={styles.label}>Horas trabajadas</Text>
              <TextInput testID="activity-hours" style={styles.input} keyboardType="numeric"
                value={actForm.hours} onChangeText={v => setActForm({ ...actForm, hours: v })}
                placeholder="1" placeholderTextColor={colors.onSurfaceTertiary} />

              <Text style={styles.label}>Evidencia fotográfica</Text>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
                <SecondaryButton testID="take-photo-btn" label="Cámara" icon="camera" onPress={takePhoto} style={{ flex: 1 }} />
                <SecondaryButton testID="pick-photo-btn" label="Galería" icon="images" onPress={pickPhoto} style={{ flex: 1 }} />
              </View>
              {actForm.photos.length > 0 && (
                <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }} style={{ marginBottom: spacing.md }}>
                  {actForm.photos.map((p, i) => (
                    <View key={i} style={{ position: "relative" }}>
                      <Image source={p} style={styles.thumb} contentFit="cover" />
                      <Pressable
                        style={styles.thumbClose}
                        onPress={() => setActForm(f => ({ ...f, photos: f.photos.filter((_, x) => x !== i) }))}
                      >
                        <Ionicons name="close" size={14} color="#fff" />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              )}
              <PrimaryButton testID="submit-activity" label={busy ? "Guardando..." : "Guardar actividad"} icon="save" onPress={submitActivity} disabled={busy} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Resource Modal */}
      <Modal visible={showResource} transparent animationType="slide" onRequestClose={() => setShowResource(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={typography.h3}>Registrar recurso</Text>
              <Pressable onPress={() => setShowResource(false)}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Tipo</Text>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
                {["material", "repuesto", "tercerizado"].map(k => (
                  <Pressable key={k} onPress={() => setResForm({ ...resForm, kind: k })} testID={`res-kind-${k}`}
                    style={[styles.pill, { flex: 1 }, resForm.kind === k && styles.pillActive]}>
                    <Text style={[styles.pillText, resForm.kind === k && styles.pillTextActive]}>{k}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Nombre / Descripción</Text>
              <TextInput testID="res-name" style={styles.input} value={resForm.name} onChangeText={v => setResForm({ ...resForm, name: v })} placeholder="Ej. Cable UTP CAT6" placeholderTextColor={colors.onSurfaceTertiary} />
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Cantidad</Text>
                  <TextInput testID="res-qty" style={styles.input} keyboardType="numeric" value={resForm.quantity} onChangeText={v => setResForm({ ...resForm, quantity: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Costo unit. COP</Text>
                  <TextInput testID="res-cost" style={styles.input} keyboardType="numeric" value={resForm.unit_cost} onChangeText={v => setResForm({ ...resForm, unit_cost: v })} />
                </View>
              </View>
              <Text style={styles.label}>Proveedor (opcional)</Text>
              <TextInput testID="res-supplier" style={styles.input} value={resForm.supplier} onChangeText={v => setResForm({ ...resForm, supplier: v })} placeholderTextColor={colors.onSurfaceTertiary} />
              <View style={{ marginTop: spacing.sm }}>
                <PrimaryButton testID="submit-resource" label={busy ? "Guardando..." : "Guardar recurso"} icon="save" onPress={submitResource} disabled={busy} />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Close Modal */}
      <Modal visible={showClose} transparent animationType="slide" onRequestClose={() => setShowClose(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={typography.h3}>Cerrar orden</Text>
              <Pressable onPress={() => setShowClose(false)}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Notas finales</Text>
              <TextInput testID="close-notes" multiline style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]}
                value={closeForm.final_notes} onChangeText={v => setCloseForm({ ...closeForm, final_notes: v })}
                placeholder="Resumen del servicio completado" placeholderTextColor={colors.onSurfaceTertiary} />
              <Text style={styles.label}>Firma / Nombre del cliente</Text>
              <TextInput testID="close-signature" style={styles.input}
                value={closeForm.client_signature} onChangeText={v => setCloseForm({ ...closeForm, client_signature: v })}
                placeholder="Nombre completo del cliente" placeholderTextColor={colors.onSurfaceTertiary} />
              <Pressable
                testID="close-approve"
                onPress={() => setCloseForm({ ...closeForm, client_approved: !closeForm.client_approved })}
                style={styles.checkRow}
              >
                <View style={[styles.checkBox, closeForm.client_approved && styles.checkBoxOn]}>
                  {closeForm.client_approved && <Ionicons name="checkmark" size={14} color="#fff" />}
                </View>
                <Text style={{ flex: 1, fontSize: 14, color: colors.onSurface }}>Cliente aprueba el trabajo realizado</Text>
              </Pressable>
              <PrimaryButton testID="submit-close" label={busy ? "Cerrando..." : "Confirmar cierre"} icon="checkmark-done" onPress={submitClose} disabled={busy} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Notify (Twilio SMS/WhatsApp) Modal */}
      <Modal visible={showNotify} transparent animationType="slide" onRequestClose={() => setShowNotify(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={typography.h3}>Enviar mensaje al cliente</Text>
              <Pressable onPress={() => setShowNotify(false)} testID="close-notify"><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Canal</Text>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
                {[
                  { k: "sms", l: "SMS", ic: "chatbox" },
                  { k: "whatsapp", l: "WhatsApp", ic: "logo-whatsapp" },
                  { k: "both", l: "Ambos", ic: "send" },
                ].map((c: any) => (
                  <Pressable
                    key={c.k}
                    testID={`notify-channel-${c.k}`}
                    onPress={() => setNotifyForm({ ...notifyForm, channel: c.k })}
                    style={[styles.pill, { flex: 1, flexDirection: "row", gap: 6 }, notifyForm.channel === c.k && styles.pillActive]}
                  >
                    <Ionicons name={c.ic} size={14} color={notifyForm.channel === c.k ? colors.onBrandPrimary : colors.onSurfaceSecondary} />
                    <Text style={[styles.pillText, notifyForm.channel === c.k && styles.pillTextActive]}>{c.l}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Mensaje</Text>
              <TextInput
                testID="notify-message"
                multiline
                style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]}
                value={notifyForm.message}
                onChangeText={(v) => setNotifyForm({ ...notifyForm, message: v })}
                placeholder="Ej. Estimado cliente, informamos avance de su orden..."
                placeholderTextColor={colors.onSurfaceTertiary}
              />
              <PrimaryButton testID="submit-notify" label={busy ? "Enviando..." : "Enviar"} icon="send" onPress={submitNotify} disabled={busy} />

              {notifyResult && (
                <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                  {(notifyResult.channel === "sms" || notifyResult.channel === "both") && (
                    <View style={[styles.notifyStatus, { backgroundColor: notifyResult.sms?.delivered ? "#D1FAE5" : "#FEE2E2" }]} testID="notify-result-sms">
                      <Ionicons name={notifyResult.sms?.delivered ? "checkmark-circle" : "alert-circle"} size={18} color={notifyResult.sms?.delivered ? colors.success : colors.error} />
                      <Text style={[styles.notifyStatusText, { color: notifyResult.sms?.delivered ? "#065F46" : "#991B1B" }]}>
                        SMS: {notifyResult.sms?.delivered ? "entregado" : notifyResult.sms?.reason || "no enviado"}
                      </Text>
                    </View>
                  )}
                  {(notifyResult.channel === "whatsapp" || notifyResult.channel === "both") && (
                    <View style={[styles.notifyStatus, { backgroundColor: notifyResult.whatsapp?.delivered ? "#D1FAE5" : "#FEE2E2" }]} testID="notify-result-wa">
                      <Ionicons name={notifyResult.whatsapp?.delivered ? "checkmark-circle" : "alert-circle"} size={18} color={notifyResult.whatsapp?.delivered ? colors.success : colors.error} />
                      <Text style={[styles.notifyStatusText, { color: notifyResult.whatsapp?.delivered ? "#065F46" : "#991B1B" }]}>
                        WhatsApp: {notifyResult.whatsapp?.delivered ? "entregado" : notifyResult.whatsapp?.reason || "no enviado"}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function MetaItem({ icon, label, value }: any) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={16} color={colors.onSurfaceTertiary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.metaLabel}>{label}</Text>
        <Text style={styles.metaValue}>{value}</Text>
      </View>
    </View>
  );
}

function CostRow({ label, value }: any) {
  return (
    <View style={styles.costRow}>
      <Text style={styles.costLabel}>{label}</Text>
      <Text style={styles.costValue}>{formatCOPFull(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 20, fontWeight: "800", color: colors.onSurface, marginBottom: 4, letterSpacing: -0.3 },
  desc: { fontSize: 14, color: colors.onSurfaceSecondary, lineHeight: 20, marginBottom: spacing.md },
  descSmall: { fontSize: 14, color: colors.onSurface, lineHeight: 20, marginTop: 4 },
  svcType: { fontSize: 11, color: colors.onSurfaceTertiary, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  metaGrid: { gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  metaItem: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  metaLabel: { fontSize: 11, color: colors.onSurfaceTertiary, textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: 14, color: colors.onSurface, fontWeight: "600", marginTop: 2 },
  sectionTitle: { ...typography.label, marginBottom: spacing.sm },
  costRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  costLabel: { fontSize: 14, color: colors.onSurfaceSecondary },
  costValue: { fontSize: 14, color: colors.onSurface, fontWeight: "600" },
  costTotalLabel: { fontSize: 15, color: colors.onSurface, fontWeight: "700" },
  costTotalValue: { fontSize: 18, color: colors.brand, fontWeight: "800" },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.sm },
  chipBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.brandTertiary, borderRadius: radius.pill },
  chipBtnText: { color: colors.brand, fontWeight: "700", fontSize: 13 },
  activityDate: { fontSize: 11, color: colors.onSurfaceTertiary, fontWeight: "600" },
  activityHours: { fontSize: 12, color: colors.brand, fontWeight: "700" },
  activityDesc: { fontSize: 14, color: colors.onSurface, lineHeight: 20, marginTop: 4 },
  thumb: { width: 80, height: 80, borderRadius: radius.sm, marginRight: spacing.sm },
  thumbClose: { position: "absolute", top: 4, right: 12, backgroundColor: "rgba(0,0,0,0.6)", width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  resourceRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginTop: spacing.sm },
  resourceKindBadge: { paddingHorizontal: 8, paddingVertical: 4, backgroundColor: colors.brandTertiary, borderRadius: radius.sm },
  resourceKindText: { color: colors.brand, fontSize: 10, fontWeight: "700", textTransform: "uppercase" },
  resourceName: { fontSize: 14, fontWeight: "600", color: colors.onSurface },
  resourceMeta: { fontSize: 12, color: colors.onSurfaceTertiary, marginTop: 2 },
  resourceTotal: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  stickyCTA: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: spacing.xl, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  modalRoot: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "90%" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  label: { ...typography.label, marginBottom: 6, marginTop: spacing.sm },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surfaceSecondary, marginBottom: spacing.sm },
  pill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, alignItems: "center" },
  pillActive: { backgroundColor: colors.brand },
  pillText: { fontSize: 12, fontWeight: "700", color: colors.onSurfaceSecondary },
  pillTextActive: { color: colors.onBrandPrimary },
  signatureLabel: { fontSize: 13, color: colors.onSurfaceSecondary, marginTop: spacing.sm },
  approvedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm },
  checkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginVertical: spacing.md },
  checkBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  checkBoxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  notifyStatus: { flexDirection: "row", alignItems: "center", gap: 6, padding: spacing.sm, borderRadius: radius.md },
  notifyStatusText: { flex: 1, fontSize: 13, fontWeight: "600" },
});
