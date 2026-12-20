import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function EmployeeProfileScreen() {
  const router = useRouter();
  const { profile, updateProfile, authLoading } = useAuth();

  const [fullName, setFullName] = useState(profile?.fullName ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [locationConsent, setLocationConsent] = useState(Boolean(profile?.locationConsent));

  useEffect(() => {
    setFullName(profile?.fullName ?? "");
    setPhone(profile?.phone ?? "");
    setLocationConsent(Boolean(profile?.locationConsent));
  }, [profile?.fullName, profile?.phone, profile?.locationConsent]);

  const initials = useMemo(() => {
    const value = (profile?.fullName ?? profile?.email ?? "Employee")
      .split(" ")
      .map((segment) => segment[0]?.toUpperCase())
      .join("")
      .slice(0, 2);
    return value || "EM";
  }, [profile?.email, profile?.fullName]);

  const handleSave = async () => {
    if (!fullName.trim()) {
      Alert.alert("Missing info", "Full name is required");
      return;
    }

    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        locationConsent,
      });
      router.back();
    } catch (err) {
      Alert.alert("Update failed", err instanceof Error ? err.message : "Unable to update profile");
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <MaterialCommunityIcons name="account-edit-outline" size={18} color="#A7F3D0" />
                <Text style={styles.heroBadgeText}>Account</Text>
              </View>
              <View style={styles.initialsBadge}>
                <Text style={styles.initialsText}>{initials}</Text>
              </View>
            </View>
            <Text style={styles.title}>Edit profile</Text>
            <Text style={styles.subtitle}>Update your details and sharing preferences.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Details</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Full name</Text>
              <View style={styles.inputShell}>
                <MaterialCommunityIcons name="account-outline" size={18} color="#94A3B8" />
                <TextInput value={fullName} onChangeText={setFullName} style={styles.input} editable={!authLoading} placeholderTextColor="#94A3B8" />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email</Text>
              <View style={[styles.inputShell, styles.inputShellDisabled]}>
                <MaterialCommunityIcons name="email-outline" size={18} color="#94A3B8" />
                <TextInput value={profile?.email ?? ""} style={[styles.input, styles.inputDisabled]} editable={false} />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Phone</Text>
              <View style={styles.inputShell}>
                <MaterialCommunityIcons name="phone-outline" size={18} color="#94A3B8" />
                <TextInput value={phone} onChangeText={setPhone} style={styles.input} editable={!authLoading} placeholderTextColor="#94A3B8" />
              </View>
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Location sharing</Text>
                <Text style={styles.helpText}>Enable sharing before sending GPS updates.</Text>
              </View>
              <Switch value={locationConsent} onValueChange={setLocationConsent} disabled={authLoading} />
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => {
                  setFullName(profile?.fullName ?? "");
                  setPhone(profile?.phone ?? "");
                  setLocationConsent(Boolean(profile?.locationConsent));
                  router.back();
                }}
                disabled={authLoading}
              >
                <Text style={styles.secondaryButtonLabel}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.primaryButton, authLoading && styles.buttonDisabled]} onPress={handleSave} disabled={authLoading}>
                <Text style={styles.primaryButtonLabel}>{authLoading ? "Saving..." : "Save profile"}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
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
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 20,
    elevation: 6,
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
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#94A3B8", fontSize: 12 },
  title: { fontSize: 30, fontWeight: "900", color: "#F8FAFC", marginTop: 4 },
  subtitle: { color: "#CBD5E1", marginTop: 6, lineHeight: 20 },
  initialsBadge: {
    height: 48,
    width: 48,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#A7F3D0",
  },
  initialsText: { color: "#07111f", fontWeight: "900" },
  card: {
    backgroundColor: "#fff",
    padding: 18,
    borderRadius: 28,
    gap: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.16)",
    shadowColor: "#0f172a",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 4,
  },
  sectionTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, color: "#475569", fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  helpText: { color: "#6b7280", fontSize: 12, marginTop: 4 },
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
  inputShellDisabled: { backgroundColor: "#EEF2F7" },
  input: {
    flex: 1,
    minHeight: 22,
    paddingVertical: 0,
    backgroundColor: "transparent",
    borderWidth: 0,
    color: "#111827",
  },
  inputDisabled: { color: "#6b7280" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  actionsRow: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  primaryButton: { backgroundColor: "#16A34A", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16 },
  primaryButtonLabel: { color: "#fff", fontWeight: "800" },
  secondaryButton: { borderWidth: 1, borderColor: "#d1d5db", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: "#fff" },
  secondaryButtonLabel: { color: "#111827", fontWeight: "800" },
  buttonDisabled: { opacity: 0.6 },
});
