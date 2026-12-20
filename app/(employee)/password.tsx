import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { changeEmployeePassword } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function EmployeePasswordScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!token) {
      Alert.alert("Missing session", "Please log in again");
      return;
    }
    if (!currentPassword || !newPassword) {
      Alert.alert("Missing info", "Enter current and new password");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Weak password", "New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "New passwords do not match");
      return;
    }

    setSaving(true);
    try {
      await changeEmployeePassword(token, currentPassword, newPassword);
      Alert.alert("Password changed", "Use your new password next time you sign in.");
      router.back();
    } catch (err) {
      Alert.alert("Update failed", err instanceof Error ? err.message : "Unable to update password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <MaterialCommunityIcons name="lock-reset" size={18} color="#A7F3D0" />
                <Text style={styles.heroBadgeText}>Security</Text>
              </View>
              <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                <MaterialCommunityIcons name="chevron-left" size={20} color="#E2E8F0" />
                <Text style={styles.backButtonText}>Back</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.title}>Change password</Text>
            <Text style={styles.subtitle}>Update your workforce portal password.</Text>
          </View>

          <View style={styles.card}>
            <Field icon="lock-outline" label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secure disabled={saving} />
            <Field icon="key-outline" label="New password" value={newPassword} onChangeText={setNewPassword} secure disabled={saving} />
            <Field icon="check-decagram-outline" label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} secure disabled={saving} />

            <View style={styles.actionsRow}>
              <Pressable style={styles.secondaryButton} onPress={() => router.back()} disabled={saving}>
                <Text style={styles.secondaryButtonLabel}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.primaryButton, saving && styles.buttonDisabled]} onPress={handleSave} disabled={saving}>
                <Text style={styles.primaryButtonLabel}>{saving ? "Saving..." : "Save"}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  secure,
  disabled,
  icon,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  secure?: boolean;
  disabled: boolean;
  icon: string;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputShell}>
        <MaterialCommunityIcons name={icon as any} size={18} color="#94A3B8" />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          style={styles.input}
          editable={!disabled}
          secureTextEntry={Boolean(secure)}
          autoCapitalize="none"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#07111f" },
  container: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 24 },
  heroCard: {
    borderRadius: 28,
    padding: 18,
    backgroundColor: "rgba(15,23,42,0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    gap: 12,
  },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(167,243,208,0.12)",
    borderWidth: 1,
    borderColor: "rgba(167,243,208,0.16)",
  },
  heroBadgeText: { color: "#A7F3D0", fontWeight: "800", fontSize: 12, letterSpacing: 0.6 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  backButtonText: { color: "#E2E8F0", fontWeight: "700", fontSize: 13 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#94A3B8", fontSize: 12 },
  title: { fontSize: 30, fontWeight: "900", color: "#F8FAFC", marginTop: 4 },
  subtitle: { color: "#CBD5E1", marginTop: 6, lineHeight: 20 },
  card: {
    backgroundColor: "#fff",
    padding: 18,
    borderRadius: 28,
    gap: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.16)",
  },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, color: "#475569", fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  inputShell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 54,
    borderWidth: 1,
    borderColor: "#D7DCE3",
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: "#F8FAFC",
  },
  input: { flex: 1, minHeight: 22, paddingVertical: 0, backgroundColor: "transparent", borderWidth: 0, color: "#111827" },
  actionsRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 6 },
  primaryButton: { backgroundColor: "#16A34A", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16 },
  primaryButtonLabel: { color: "#fff", fontWeight: "800" },
  secondaryButton: { borderWidth: 1, borderColor: "#d1d5db", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: "#fff" },
  secondaryButtonLabel: { color: "#111827", fontWeight: "800" },
  buttonDisabled: { opacity: 0.6 },
});
