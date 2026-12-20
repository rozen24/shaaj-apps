import { useState } from "react";
import { View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { API_BASE_URL } from "@/api/client";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function AddClientScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    organization: "",
    phone: "",
    email: "",
    address: "",
    comments: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) newErrors.name = "Name is required";
    if (!formData.phone.trim()) newErrors.phone = "Phone is required";
    if (!formData.address.trim()) newErrors.address = "Address is required";
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/clients`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens?.accessToken}`,
        },
        body: JSON.stringify({
          ...formData,
          organization: formData.organization || null,
          email: formData.email || null,
          comments: formData.comments || null,
        }),
      });

      if (res.ok) {
        router.back();
      } else {
        const json = await res.json();
        setErrors({ submit: json.message || "Failed to create client" });
      }
    } catch (error) {
      setErrors({ submit: "Network error. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.container}>
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.formContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <MaterialCommunityIcons name="account-plus-outline" size={18} color="#A7F3D0" />
                <Text style={styles.heroBadgeText}>New client</Text>
              </View>
              <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                <MaterialCommunityIcons name="chevron-left" size={20} color="#E2E8F0" />
                <Text style={styles.backButtonText}>Back</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.title}>Add Client</Text>
            <Text style={styles.subtitle}>Create a polished client profile with contact details, address, and notes.</Text>

            <View style={styles.heroStatsRow}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatValue}>01</Text>
                <Text style={styles.heroStatLabel}>Client at a time</Text>
              </View>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatValue}>100%</Text>
                <Text style={styles.heroStatLabel}>Mobile friendly</Text>
              </View>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Client details</Text>

            <View style={styles.fieldContainer}>
              <Text style={styles.label}>
                Name <Text style={styles.required}>*</Text>
              </Text>
              <View style={[styles.inputShell, errors.name && styles.inputShellError]}>
                <MaterialCommunityIcons name="account-outline" size={18} color="#94A3B8" />
                <TextInput
                  style={styles.input}
                  value={formData.name}
                  onChangeText={(text) => setFormData({ ...formData, name: text })}
                  placeholder="Enter client name"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
            </View>

            <View style={styles.fieldContainer}>
              <Text style={styles.label}>Organization</Text>
              <View style={styles.inputShell}>
                <MaterialCommunityIcons name="office-building-outline" size={18} color="#94A3B8" />
                <TextInput
                  style={styles.input}
                  value={formData.organization}
                  onChangeText={(text) => setFormData({ ...formData, organization: text })}
                  placeholder="Enter organization name"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <View style={styles.gridRow}>
              <View style={[styles.gridItem, styles.gridItemLeft]}>
                <Text style={styles.label}>
                  Phone <Text style={styles.required}>*</Text>
                </Text>
                <View style={[styles.inputShell, errors.phone && styles.inputShellError]}>
                  <MaterialCommunityIcons name="phone-outline" size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.input}
                    value={formData.phone}
                    onChangeText={(text) => setFormData({ ...formData, phone: text })}
                    placeholder="Phone number"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                  />
                </View>
                {errors.phone && <Text style={styles.errorText}>{errors.phone}</Text>}
              </View>

              <View style={[styles.gridItem, styles.gridItemRight]}>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputShell, errors.email && styles.inputShellError]}>
                  <MaterialCommunityIcons name="email-outline" size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.input}
                    value={formData.email}
                    onChangeText={(text) => setFormData({ ...formData, email: text })}
                    placeholder="Email address"
                    placeholderTextColor="#94A3B8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
                {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
              </View>
            </View>

            <View style={styles.fieldContainer}>
              <Text style={styles.label}>
                Address <Text style={styles.required}>*</Text>
              </Text>
              <View style={[styles.textAreaShell, errors.address && styles.inputShellError]}>
                <MaterialCommunityIcons name="map-marker-outline" size={18} color="#94A3B8" style={styles.textAreaIcon} />
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={formData.address}
                  onChangeText={(text) => setFormData({ ...formData, address: text })}
                  placeholder="Enter full address"
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>
              {errors.address && <Text style={styles.errorText}>{errors.address}</Text>}
            </View>

            <View style={styles.fieldContainer}>
              <Text style={styles.label}>Comments</Text>
              <View style={styles.textAreaShell}>
                <MaterialCommunityIcons name="text-box-outline" size={18} color="#94A3B8" style={styles.textAreaIcon} />
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={formData.comments}
                  onChangeText={(text) => setFormData({ ...formData, comments: text })}
                  placeholder="Add any additional notes"
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>
            </View>

            {errors.submit && (
              <View style={styles.submitErrorContainer}>
                <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                <Text style={styles.submitErrorText}>{errors.submit}</Text>
              </View>
            )}
          </View>
        </ScrollView>

        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => router.back()}
            disabled={loading}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialCommunityIcons name="check-bold" size={18} color="#FFFFFF" />
                <Text style={styles.submitButtonText}>Add Client</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#07111f",
  },
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  formContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 120,
    gap: 16,
  },
  heroCard: {
    borderRadius: 28,
    padding: 18,
    backgroundColor: "rgba(15,23,42,0.78)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 20,
    elevation: 6,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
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
  heroBadgeText: {
    color: "#A7F3D0",
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.6,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  backButtonText: {
    color: "#E2E8F0",
    fontWeight: "700",
    fontSize: 13,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900",
    color: "#F8FAFC",
  },
  subtitle: {
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 21,
  },
  heroStatsRow: {
    flexDirection: "row",
    gap: 12,
  },
  heroStat: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },
  heroStatValue: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
  },
  heroStatLabel: {
    color: "#94A3B8",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 18,
    gap: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.18)",
    shadowColor: "#0f172a",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  gridRow: {
    flexDirection: "row",
    gap: 12,
  },
  gridItem: {
    flex: 1,
  },
  gridItemLeft: {
    flex: 1,
  },
  gridItemRight: {
    flex: 1,
  },
  fieldContainer: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  required: {
    color: "#EF4444",
  },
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
  inputShellError: {
    borderColor: "#EF4444",
    backgroundColor: "#FEF2F2",
  },
  textAreaShell: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1,
    borderColor: "#D7DCE3",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 14,
    backgroundColor: "#F8FAFC",
  },
  textAreaIcon: {
    marginTop: 2,
  },
  input: {
    flex: 1,
    minHeight: 22,
    fontSize: 16,
    color: "#111827",
    paddingVertical: 0,
    backgroundColor: "transparent",
  },
  inputError: {
    borderColor: "#EF4444",
  },
  textArea: {
    minHeight: 80,
    paddingTop: 0,
    paddingBottom: 12,
  },
  errorText: {
    color: "#EF4444",
    fontSize: 12,
  },
  submitErrorContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 14,
    backgroundColor: "#FEF2F2",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(220,38,38,0.12)",
  },
  submitErrorText: {
    flex: 1,
    color: "#B91C1C",
    fontSize: 13,
    fontWeight: "600",
  },
  bottomActions: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 12,
    padding: 16,
    backgroundColor: "rgba(7,17,31,0.9)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#E2E8F0",
  },
  submitButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: "#16A34A",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
