import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { api } from "@/src/api";
import { colors, spacing, radius, typography } from "@/src/theme";
import { ScreenHeader, PrimaryButton, SecondaryButton, EmptyState } from "@/src/ui";

type Msg = { id: string; role: "user" | "assistant"; content: string; created_at: string };
type Mode = "chat" | "analysis";

const SUGGESTIONS = [
  "¿Cómo van las ventas este mes?",
  "Muéstrame las OT en ejecución",
  "¿Qué facturas están pendientes de pago?",
  "Resúmeme la actividad de hoy",
];

export default function AiTab() {
  const [mode, setMode] = useState<Mode>("chat");
  const [sessionId, setSessionId] = useState<string>("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [aiOn, setAiOn] = useState<boolean | null>(null);

  const [report, setReport] = useState<string | null>(null);
  const [reportHtml, setReportHtml] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportAt, setReportAt] = useState<string | null>(null);
  const [savingPdf, setSavingPdf] = useState(false);

  const scrollRef = useRef<ScrollView>(null);

  const init = useCallback(async () => {
    try {
      const s = await api.get("/ai/status");
      setAiOn(s.configured);
      if (!sessionId) {
        const n = await api.post("/ai/sessions/new");
        setSessionId(n.session_id);
      }
    } catch (e) { setAiOn(false); }
  }, [sessionId]);

  useFocusEffect(useCallback(() => { init(); }, [init]));

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  }, [messages]);

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    const userMsg: Msg = { id: Date.now().toString(), role: "user", content: msg, created_at: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setSending(true);
    try {
      const res = await api.post("/ai/chat", { session_id: sessionId, message: msg });
      if (res.ok) {
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(), role: "assistant",
          content: res.reply, created_at: new Date().toISOString(),
        }]);
      } else {
        Alert.alert("IA no disponible", res.reason || "Error");
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo enviar");
    } finally { setSending(false); }
  };

  const newSession = async () => {
    const n = await api.post("/ai/sessions/new");
    setSessionId(n.session_id);
    setMessages([]);
  };

  const runAnalysis = async () => {
    setReportBusy(true);
    setReport(null);
    setReportHtml(null);
    try {
      const res = await api.post("/ai/analyze/profitability");
      if (res.ok) {
        setReport(res.report);
        setReportHtml(res.html);
        setReportAt(res.generated_at);
      } else {
        Alert.alert("IA no disponible", res.reason || "Error");
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo generar");
    } finally { setReportBusy(false); }
  };

  const savePdf = async () => {
    if (!reportHtml) return;
    setSavingPdf(true);
    try {
      if (Platform.OS === "web") {
        const w = window.open("", "_blank");
        if (w) { w.document.write(reportHtml); w.document.close(); setTimeout(() => w.print(), 400); }
        return;
      }
      const { uri } = await Print.printToFileAsync({ html: reportHtml, base64: false });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Guardar informe de rentabilidad",
          UTI: "com.adobe.pdf",
        });
      } else {
        Alert.alert("PDF generado", `Archivo: ${uri}`);
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message || "No se pudo generar el PDF");
    } finally { setSavingPdf(false); }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Asistente IA"
        subtitle="Claude Sonnet 4.5"
        right={
          mode === "chat" ? (
            <Pressable testID="ai-new-session" onPress={newSession} style={styles.iconBtn}>
              <Ionicons name="add" size={20} color={colors.brand} />
            </Pressable>
          ) : null
        }
      />

      <View style={styles.modeRow}>
        <Pressable
          testID="mode-chat"
          onPress={() => setMode("chat")}
          style={[styles.modeBtn, mode === "chat" && styles.modeBtnActive]}
        >
          <Ionicons name="chatbubbles" size={16} color={mode === "chat" ? colors.brand : colors.onSurfaceTertiary} />
          <Text style={[styles.modeText, mode === "chat" && styles.modeTextActive]}>Asistente</Text>
        </Pressable>
        <Pressable
          testID="mode-analysis"
          onPress={() => setMode("analysis")}
          style={[styles.modeBtn, mode === "analysis" && styles.modeBtnActive]}
        >
          <Ionicons name="analytics" size={16} color={mode === "analysis" ? colors.brand : colors.onSurfaceTertiary} />
          <Text style={[styles.modeText, mode === "analysis" && styles.modeTextActive]}>Rentabilidad</Text>
        </Pressable>
      </View>

      {aiOn === false && (
        <View style={styles.warn} testID="ai-warn">
          <Ionicons name="alert-circle" size={18} color={colors.error} />
          <Text style={styles.warnText}>Configura EMERGENT_LLM_KEY en /app/backend/.env</Text>
        </View>
      )}

      {mode === "chat" ? (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }} keyboardVerticalOffset={80}>
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: spacing.lg, paddingBottom: 20 }}
          >
            {messages.length === 0 && (
              <View style={styles.hero}>
                <View style={styles.heroIcon}>
                  <Ionicons name="sparkles" size={28} color={colors.brand} />
                </View>
                <Text style={styles.heroTitle}>Pregúntame sobre tu negocio</Text>
                <Text style={styles.heroSub}>Tengo acceso a tus KPIs, órdenes, ventas, gastos y facturas del mes.</Text>
                <View style={{ marginTop: spacing.lg, gap: spacing.sm, width: "100%" }}>
                  {SUGGESTIONS.map((s, i) => (
                    <Pressable
                      key={i}
                      testID={`ai-suggestion-${i}`}
                      onPress={() => send(s)}
                      style={styles.suggestion}
                    >
                      <Ionicons name="arrow-forward-circle" size={16} color={colors.brand} />
                      <Text style={styles.suggestionText}>{s}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {messages.map((m) => (
              <View
                key={m.id}
                testID={`msg-${m.role}`}
                style={[styles.bubble, m.role === "user" ? styles.bubbleUser : styles.bubbleAi]}
              >
                {m.role === "assistant" && (
                  <View style={styles.aiBadge}>
                    <Ionicons name="sparkles" size={10} color={colors.brand} />
                    <Text style={styles.aiBadgeText}>Claude</Text>
                  </View>
                )}
                <Text style={[styles.bubbleText, m.role === "user" && { color: "#fff" }]}>{m.content}</Text>
              </View>
            ))}

            {sending && (
              <View style={[styles.bubble, styles.bubbleAi]}>
                <ActivityIndicator color={colors.brand} size="small" />
              </View>
            )}
          </ScrollView>

          <View style={styles.inputBar}>
            <TextInput
              testID="ai-input"
              value={input}
              onChangeText={setInput}
              placeholder="Escribe tu pregunta..."
              placeholderTextColor={colors.onSurfaceTertiary}
              style={styles.input}
              multiline
              maxLength={800}
              editable={!sending}
            />
            <Pressable
              testID="ai-send"
              onPress={() => send()}
              disabled={sending || !input.trim()}
              style={[styles.sendBtn, (sending || !input.trim()) && { opacity: 0.4 }]}
            >
              <Ionicons name="send" size={18} color={colors.onBrandPrimary} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
          <View style={styles.analysisCard}>
            <View style={styles.iconWrap}>
              <Ionicons name="trending-up" size={26} color={colors.brand} />
            </View>
            <Text style={typography.h3}>Análisis de rentabilidad</Text>
            <Text style={styles.analysisDesc}>
              Genera un informe ejecutivo con KPIs, márgenes por tipo de servicio, alertas y recomendaciones.
            </Text>
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <PrimaryButton
                testID="run-analysis"
                icon="sparkles"
                label={reportBusy ? "Analizando..." : (report ? "Regenerar informe" : "Generar informe")}
                onPress={runAnalysis}
                disabled={reportBusy}
              />
              {report && (
                <>
                  <SecondaryButton
                    testID="save-pdf"
                    icon="document-text"
                    label={savingPdf ? "Preparando PDF..." : "Guardar / Compartir PDF"}
                    onPress={savePdf}
                  />
                  <SecondaryButton testID="clear-report" icon="trash" label="Limpiar" onPress={() => { setReport(null); setReportHtml(null); setReportAt(null); }} />
                </>
              )}
            </View>
          </View>

          {reportBusy && (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.brand} />
              <Text style={styles.loadingText}>Claude está analizando los datos...</Text>
            </View>
          )}

          {report && (
            <View style={[styles.analysisCard, { marginTop: spacing.md }]} testID="analysis-report">
              <View style={styles.reportHeader}>
                <View style={styles.aiBadge}>
                  <Ionicons name="sparkles" size={10} color={colors.brand} />
                  <Text style={styles.aiBadgeText}>Claude Sonnet 4.5</Text>
                </View>
                {reportAt && <Text style={styles.reportDate}>{new Date(reportAt).toLocaleString("es-CO")}</Text>}
              </View>
              <MarkdownLite text={report} />
            </View>
          )}

          {!report && !reportBusy && (
            <EmptyState icon="analytics-outline" title="Sin informe" subtitle="Pulsa 'Generar informe' para producir el análisis." />
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/** Very small Markdown-lite renderer for headings, bold, bullets and paragraphs. */
function MarkdownLite({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
      {blocks.map((block, bi) => {
        const lines = block.split("\n");
        // Heading
        if (lines[0].startsWith("### ")) {
          return <Text key={bi} style={styles.h4}>{renderInline(lines[0].slice(4))}</Text>;
        }
        if (lines[0].startsWith("## ")) {
          return <Text key={bi} style={styles.h3}>{renderInline(lines[0].slice(3))}</Text>;
        }
        if (lines[0].startsWith("# ")) {
          return <Text key={bi} style={styles.h2md}>{renderInline(lines[0].slice(2))}</Text>;
        }
        // Bullet list
        if (lines.every(l => /^\s*[-*]\s+/.test(l))) {
          return (
            <View key={bi} style={{ gap: 4 }}>
              {lines.map((l, li) => (
                <View key={li} style={{ flexDirection: "row", gap: 6 }}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.p}>{renderInline(l.replace(/^\s*[-*]\s+/, ""))}</Text>
                </View>
              ))}
            </View>
          );
        }
        // Divider
        if (/^-{3,}$/.test(lines[0].trim())) {
          return <View key={bi} style={styles.hr} />;
        }
        return <Text key={bi} style={styles.p}>{renderInline(block)}</Text>;
      })}
    </View>
  );
}

function renderInline(s: string): any {
  const parts: any[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) parts.push(<Text key={i++}>{s.slice(last, m.index)}</Text>);
    parts.push(<Text key={i++} style={{ fontWeight: "700" }}>{m[1]}</Text>);
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push(<Text key={i++}>{s.slice(last)}</Text>);
  return parts.length ? parts : s;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandTertiary },
  modeRow: { flexDirection: "row", paddingHorizontal: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  modeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  modeBtnActive: { backgroundColor: colors.brandTertiary },
  modeText: { fontSize: 13, fontWeight: "600", color: colors.onSurfaceTertiary },
  modeTextActive: { color: colors.brand },
  warn: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: "#FEE2E2", borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  warnText: { flex: 1, color: "#991B1B", fontSize: 13, fontWeight: "600" },
  hero: { alignItems: "center", paddingVertical: spacing.xl },
  heroIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  heroTitle: { ...typography.h3 },
  heroSub: { ...typography.bodySm, textAlign: "center", marginTop: 4 },
  suggestion: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  suggestionText: { flex: 1, fontSize: 14, color: colors.onSurface },
  bubble: { padding: spacing.md, borderRadius: radius.md, marginTop: spacing.sm, maxWidth: "88%" },
  bubbleUser: { backgroundColor: colors.brand, alignSelf: "flex-end", borderBottomRightRadius: 4 },
  bubbleAi: { backgroundColor: colors.surfaceSecondary, alignSelf: "flex-start", borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, color: colors.onSurface, lineHeight: 20 },
  aiBadge: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", backgroundColor: colors.brandTertiary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, marginBottom: 6 },
  aiBadgeText: { color: colors.brand, fontSize: 10, fontWeight: "700" },
  inputBar: { flexDirection: "row", padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surfaceSecondary, borderTopWidth: 1, borderTopColor: colors.border, alignItems: "flex-end" },
  input: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 15, color: colors.onSurface, backgroundColor: colors.surface, maxHeight: 100 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  analysisCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  iconWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  analysisDesc: { ...typography.bodySm, marginTop: 4 },
  loadingBox: { marginTop: spacing.md, padding: spacing.xl, alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  loadingText: { color: colors.onSurfaceSecondary, fontSize: 14 },
  reportHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  reportDate: { fontSize: 11, color: colors.onSurfaceTertiary },
  h2md: { fontSize: 20, fontWeight: "800", color: colors.onSurface, letterSpacing: -0.3 },
  h3: { fontSize: 17, fontWeight: "700", color: colors.onSurface },
  h4: { fontSize: 15, fontWeight: "700", color: colors.brand },
  p: { fontSize: 14, color: colors.onSurface, lineHeight: 20, flex: 1 },
  bullet: { fontSize: 14, color: colors.brand, fontWeight: "700" },
  hr: { height: 1, backgroundColor: colors.divider, marginVertical: 4 },
});
