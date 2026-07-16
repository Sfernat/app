import React, { useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors, spacing, radius, typography } from "@/src/theme";
import { ScreenHeader, PrimaryButton, SecondaryButton } from "@/src/ui";

export default function Reportes() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email || "");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [twStatus, setTwStatus] = useState<any>(null);

  React.useEffect(() => {
    api.get("/notifications/status").then(setTwStatus).catch(() => {});
  }, []);

  const send = async () => {
    if (!email) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await api.post(`/reports/daily/send?to_email=${encodeURIComponent(email)}`, {});
      if (res.delivered) {
        setStatus({ ok: true, msg: `Reporte enviado a ${email}` });
      } else {
        setStatus({ ok: false, msg: res.reason || "No se pudo enviar. Configura SENDGRID_API_KEY en el backend." });
      }
    } catch (e: any) {
      setStatus({ ok: false, msg: e?.message || "Error" });
    } finally { setBusy(false); }
  };

  const loadPreview = async () => {
    setBusy(true);
    try {
      const res = await api.get("/reports/daily/preview");
      setPreview(res);
    } catch (e: any) { Alert.alert("Error", e?.message); }
    finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Reportes diarios" subtitle="Envío por email con SendGrid" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.iconWrap}>
              <Ionicons name="mail" size={22} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Reporte diario por correo</Text>
              <Text style={styles.cardSub}>KPIs, órdenes y movimientos financieros del periodo</Text>
            </View>
          </View>

          <Text style={styles.label}>Email destinatario</Text>
          <TextInput
            testID="report-email-input"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="tu@email.com"
            placeholderTextColor={colors.onSurfaceTertiary}
            style={styles.input}
          />

          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            <PrimaryButton testID="send-report-btn" label={busy ? "Enviando..." : "Enviar reporte ahora"} icon="paper-plane" onPress={send} disabled={busy} />
            <SecondaryButton testID="preview-btn" label="Vista previa" icon="eye" onPress={loadPreview} />
          </View>

          {status && (
            <View style={[styles.statusBox, { backgroundColor: status.ok ? "#D1FAE5" : "#FEE2E2" }]} testID="report-status">
              <Ionicons
                name={status.ok ? "checkmark-circle" : "alert-circle"}
                size={20}
                color={status.ok ? colors.success : colors.error}
              />
              <Text style={[styles.statusText, { color: status.ok ? "#065F46" : "#991B1B" }]}>{status.msg}</Text>
            </View>
          )}
        </View>

        {preview && (
          <View style={[styles.card, { marginTop: spacing.md }]}>
            <Text style={typography.h3}>Vista previa</Text>
            <Text style={styles.previewLine}>Ventas: <Text style={{ fontWeight: "700" }}>${(preview.kpi.sales || 0).toLocaleString("es-CO")} COP</Text></Text>
            <Text style={styles.previewLine}>Gastos: <Text style={{ fontWeight: "700" }}>${(preview.kpi.expenses || 0).toLocaleString("es-CO")} COP</Text></Text>
            <Text style={styles.previewLine}>Flujo de caja: <Text style={{ fontWeight: "700" }}>${(preview.kpi.cash_flow || 0).toLocaleString("es-CO")} COP</Text></Text>
            <Text style={styles.previewLine}>Facturación: <Text style={{ fontWeight: "700" }}>${(preview.kpi.invoiced || 0).toLocaleString("es-CO")} COP</Text></Text>
            <Text style={styles.previewLine}>OTs abiertas: {preview.kpi.work_orders_open} · cerradas: {preview.kpi.work_orders_closed}</Text>
          </View>
        )}

        <View style={[styles.hint]}>
          <Ionicons name="information-circle" size={18} color={colors.info} />
          <Text style={styles.hintText}>
            Para envío real de correos configura la variable <Text style={{ fontWeight: "700" }}>SENDGRID_API_KEY</Text> en <Text style={{ fontWeight: "700" }}>/app/backend/.env</Text> y un remitente verificado en <Text style={{ fontWeight: "700" }}>SENDER_EMAIL</Text>.
          </Text>
        </View>

        <View style={[styles.card, { marginTop: spacing.md }]} testID="twilio-status-card">
          <View style={styles.cardHeader}>
            <View style={[styles.iconWrap, { backgroundColor: twStatus?.configured ? "#D1FAE5" : "#FEE2E2" }]}>
              <Ionicons
                name={twStatus?.configured ? "checkmark-circle" : "chatbubble-ellipses"}
                size={22}
                color={twStatus?.configured ? colors.success : colors.error}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Twilio (SMS + WhatsApp)</Text>
              <Text style={styles.cardSub}>
                {twStatus?.configured
                  ? "Notificaciones automáticas activas"
                  : "Configura credenciales para activar notificaciones"}
              </Text>
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <TwRow label="Account SID" ok={twStatus?.account_sid} />
            <TwRow label="Auth Token" ok={twStatus?.auth_token} />
            <TwRow label="SMS From" ok={twStatus?.sms_from} />
            <TwRow label="WhatsApp From" ok={twStatus?.whatsapp_from} />
            <TwRow label="Admin Notify Phone" ok={twStatus?.admin_notify_phone} />
          </View>
          <View style={[styles.hint, { marginTop: spacing.md }]}>
            <Ionicons name="information-circle" size={18} color={colors.info} />
            <Text style={styles.hintText}>
              Edita <Text style={{ fontWeight: "700" }}>/app/backend/.env</Text> con <Text style={{ fontWeight: "700" }}>TWILIO_ACCOUNT_SID</Text>, <Text style={{ fontWeight: "700" }}>TWILIO_AUTH_TOKEN</Text>, <Text style={{ fontWeight: "700" }}>TWILIO_SMS_FROM</Text>, <Text style={{ fontWeight: "700" }}>TWILIO_WHATSAPP_FROM</Text> y <Text style={{ fontWeight: "700" }}>ADMIN_NOTIFY_PHONE</Text> (formato E.164, ej. +573001234567).
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TwRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Ionicons name={ok ? "checkmark-circle" : "close-circle"} size={16} color={ok ? colors.success : colors.error} />
      <Text style={{ fontSize: 13, color: colors.onSurfaceSecondary }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.lg },
  iconWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  cardTitle: { ...typography.h3, fontSize: 17 },
  cardSub: { ...typography.bodySm, marginTop: 2 },
  label: { ...typography.label, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 14, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surface },
  statusBox: { flexDirection: "row", gap: spacing.sm, alignItems: "center", padding: spacing.md, borderRadius: radius.md, marginTop: spacing.md },
  statusText: { flex: 1, fontSize: 13, fontWeight: "600" },
  previewLine: { fontSize: 14, color: colors.onSurface, marginTop: 6 },
  hint: { marginTop: spacing.md, flexDirection: "row", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surfaceTertiary, borderRadius: radius.md },
  hintText: { flex: 1, fontSize: 12, color: colors.onSurfaceSecondary, lineHeight: 18 },
});
