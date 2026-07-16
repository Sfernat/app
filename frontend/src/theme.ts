import { StyleSheet } from "react-native";

export const colors = {
  surface: "#F8F9FA",
  onSurface: "#1C1F23",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#3A4149",
  surfaceTertiary: "#EAECEF",
  onSurfaceTertiary: "#4B5563",
  surfaceInverse: "#1C1F23",
  onSurfaceInverse: "#FFFFFF",
  brand: "#BA4A34",
  brandPrimary: "#BA4A34",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#E8705B",
  brandTertiary: "#FCECE9",
  onBrandTertiary: "#BA4A34",
  success: "#2D7D46",
  warning: "#D97706",
  error: "#DC2626",
  info: "#4B5563",
  border: "#E5E7EB",
  borderStrong: "#D1D5DB",
  divider: "#F3F4F6",
  onError: "#FFFFFF",
  onSuccess: "#FFFFFF",
  onWarning: "#FFFFFF",
};

export const spacing = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48,
};

export const radius = { sm: 6, md: 12, lg: 20, pill: 999 };

export const typography = {
  h1: { fontSize: 28, fontWeight: "700" as const, color: colors.onSurface, letterSpacing: -0.5 },
  h2: { fontSize: 24, fontWeight: "700" as const, color: colors.onSurface, letterSpacing: -0.3 },
  h3: { fontSize: 20, fontWeight: "600" as const, color: colors.onSurface },
  body: { fontSize: 16, color: colors.onSurface },
  bodySm: { fontSize: 14, color: colors.onSurfaceSecondary },
  caption: { fontSize: 12, color: colors.onSurfaceTertiary },
  label: { fontSize: 14, fontWeight: "600" as const, color: colors.onSurface },
};

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
};

export const statusColors: Record<string, { bg: string; fg: string; label: string }> = {
  solicitada: { bg: "#FEF3C7", fg: "#92400E", label: "Solicitada" },
  asignada: { bg: "#DBEAFE", fg: "#1E40AF", label: "Asignada" },
  en_ejecucion: { bg: "#FCECE9", fg: "#BA4A34", label: "En ejecución" },
  cerrada: { bg: "#E5E7EB", fg: "#374151", label: "Cerrada" },
  aprobada: { bg: "#D1FAE5", fg: "#065F46", label: "Aprobada" },
};

export const IMAGES = {
  hero: "https://images.unsplash.com/photo-1508450859948-4e04fabaa4ea?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDQ2Mzl8MHwxfHNlYXJjaHwxfHxpbmZyYXN0cnVjdHVyZSUyMGNvbnN0cnVjdGlvbiUyMG1vZGVybnxlbnwwfHx8fDE3ODQyMDQ5MDh8MA&ixlib=rb-4.1.0&q=85",
  tools: "https://images.unsplash.com/photo-1581166397057-235af2b3c6dd?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1ODR8MHwxfHNlYXJjaHwxfHxpbmR1c3RyaWFsJTIwbWFpbnRlbmFuY2UlMjB0b29sc3xlbnwwfHx8fDE3ODQyMDQ5MDl8MA&ixlib=rb-4.1.0&q=85",
  empty: "https://images.unsplash.com/photo-1573376670329-0261ea9fde97?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA2ODl8MHwxfHNlYXJjaHwxfHxlbXB0eSUyMGJveCUyMGlsbHVzdHJhdGlvbnxlbnwwfHx8fDE3ODQyMDQ5MDh8MA&ixlib=rb-4.1.0&q=85",
};

export const formatCOP = (v: number) => {
  if (v == null || isNaN(v)) return "$0";
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return `$${Math.round(v)}`;
};

export const formatCOPFull = (v: number) =>
  `$${(v || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })} COP`;

export const globalStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  container: { flex: 1, padding: spacing.lg },
});
