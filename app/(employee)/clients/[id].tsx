import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CalendarPicker } from "@/components/CalendarPicker";
import { useAuth } from "@/hooks/useAuth";
import { API_BASE_URL } from "@/api/client";

type Client = {
  id: number;
  name: string;
  organization: string | null;
  phone: string;
  email: string | null;
  address: string;
  comments: string | null;
};

type Visit = {
  id: number;
  visitDate: string;
  visitTimeSlot: string;
  status: "pending" | "completed" | "incomplete";
  nextVisitDate: string | null;
  nextVisitTimeSlot: string | null;
  comments: string | null;
  createdAt: string;
};

export default function ClientDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { tokens } = useAuth();

  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<Client | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState<false | "visit" | "next">(false);
  const [scheduleForm, setScheduleForm] = useState({
    visitDate: new Date().toISOString().split("T")[0],
    visitTimeSlot: "morning",
    nextVisitDate: "",
    nextVisitTimeSlot: "morning",
    comments: "",
  });

  useEffect(() => {
    if (tokens?.accessToken && id) {
      void fetchClientDetails();
      void fetchVisits();
    }
  }, [tokens, id]);

  const fetchClientDetails = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/clients/${id}`, {
        headers: { Authorization: `Bearer ${tokens?.accessToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setClient(json.data);
      }
    } catch (error) {
      console.error("Failed to fetch client:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchVisits = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/visits/client/${id}`, {
        headers: { Authorization: `Bearer ${tokens?.accessToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setVisits(json.data || []);
      }
    } catch (error) {
      console.error("Failed to fetch visits:", error);
    }
  };

  const handleDeleteClient = () => {
    Alert.alert("Delete Client", "Are you sure you want to delete this client? This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            const res = await fetch(`${API_BASE_URL}/api/clients/${id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${tokens?.accessToken}` },
            });
            if (res.ok) {
              Alert.alert("Success", "Client deleted.", [{ text: "OK", onPress: () => router.back() }]);
            }
          } catch {
            Alert.alert("Error", "Failed to delete client");
          }
        },
      },
    ]);
  };

  const handleScheduleVisit = async () => {
    if (!id || !tokens?.accessToken) return;
    setScheduleLoading(true);
    try {
      const visitDateIso = new Date(`${scheduleForm.visitDate}T00:00:00`).toISOString();
      const nextVisitDateIso = scheduleForm.nextVisitDate
        ? new Date(`${scheduleForm.nextVisitDate}T00:00:00`).toISOString()
        : null;

      const payload = {
        clientId: parseInt(String(id), 10),
        visitDate: visitDateIso,
        visitTimeSlot: scheduleForm.visitTimeSlot,
        status: "pending" as const,
        comments: scheduleForm.comments || null,
        nextVisitDate: nextVisitDateIso,
        nextVisitTimeSlot: scheduleForm.nextVisitTimeSlot || undefined,
      };

      const res = await fetch(`${API_BASE_URL}/api/visits`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens?.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setShowScheduleModal(false);
        setScheduleForm({
          visitDate: new Date().toISOString().split("T")[0],
          visitTimeSlot: "morning",
          nextVisitDate: "",
          nextVisitTimeSlot: "morning",
          comments: "",
        });
        setShowDatePicker(false);
        await fetchVisits();
        Alert.alert("Success", "Visit scheduled successfully.");
      } else {
        const json = await res.json().catch(() => ({} as any));
        Alert.alert("Error", (json?.error as string) || (json?.message as string) || "Failed to schedule visit");
      }
    } catch {
      Alert.alert("Error", "Network error. Please try again.");
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleUpdateVisitStatus = async (visitId: number, status: "completed" | "incomplete") => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/visits/${visitId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens?.accessToken}`,
        },
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        await fetchVisits();
        Alert.alert("Success", `Visit marked ${status}.`);
      }
    } catch {
      Alert.alert("Error", "Failed to update visit status");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "#10B981";
      case "incomplete":
        return "#EF4444";
      default:
        return "#F59E0B";
    }
  };

  if (loading) {
    return (
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.loadingScreen}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color="#A7F3D0" />
          <Text style={styles.loadingTitle}>Loading client</Text>
          <Text style={styles.loadingSubtitle}>Preparing details and visits</Text>
        </View>
      </LinearGradient>
    );
  }

  if (!client) {
    return (
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.loadingScreen}>
        <View style={styles.loadingCard}>
          <Text style={styles.errorStateText}>Client not found</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <MaterialCommunityIcons name="office-building-outline" size={18} color="#A7F3D0" />
                <Text style={styles.heroBadgeText}>Client profile</Text>
              </View>
              <View style={styles.heroActions}>
                <TouchableOpacity style={styles.iconButton}>
                  <MaterialCommunityIcons name="pencil-outline" size={18} color="#0F172A" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconButton} onPress={handleDeleteClient}>
                  <MaterialCommunityIcons name="trash-can-outline" size={18} color="#B91C1C" />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.clientName}>{client.name}</Text>
            {client.organization ? <Text style={styles.clientOrg}>{client.organization}</Text> : null}

            <View style={styles.infoRowWrap}>
              <View style={styles.infoChip}>
                <MaterialCommunityIcons name="phone-outline" size={14} color="#0F172A" />
                <Text style={styles.infoText}>{client.phone}</Text>
              </View>
              {client.email ? (
                <View style={styles.infoChip}>
                  <MaterialCommunityIcons name="email-outline" size={14} color="#0F172A" />
                  <Text style={styles.infoText}>{client.email}</Text>
                </View>
              ) : null}
              <View style={styles.infoChip}>
                <MaterialCommunityIcons name="map-marker-outline" size={14} color="#0F172A" />
                <Text style={styles.infoText}>{client.address}</Text>
              </View>
            </View>
          </View>

          {client.comments ? (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>Comments</Text>
              <Text style={styles.commentsText}>{client.comments}</Text>
            </View>
          ) : null}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Visit History</Text>
            <TouchableOpacity style={styles.scheduleButton} onPress={() => setShowScheduleModal(true)}>
              <Text style={styles.scheduleButtonIcon}>+</Text>
              <Text style={styles.scheduleButtonText}>Schedule Visit</Text>
            </TouchableOpacity>
          </View>

          {visits.length === 0 ? (
            <View style={styles.emptyVisits}>
              <Text style={styles.emptyIcon}>📅</Text>
              <Text style={styles.emptyText}>No visits scheduled yet</Text>
            </View>
          ) : (
            visits.map((visit) => (
              <View key={visit.id} style={styles.visitCard}>
                <View style={styles.visitHeader}>
                  <Text style={styles.visitDate}>{new Date(visit.visitDate).toLocaleDateString()}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(visit.status) }]}>
                    <Text style={styles.statusText}>{visit.status}</Text>
                  </View>
                </View>
                <Text style={styles.visitTime}>Time: {visit.visitTimeSlot}</Text>
                {visit.comments ? <Text style={styles.visitComments}>{visit.comments}</Text> : null}
                {visit.nextVisitDate ? (
                  <View style={styles.nextVisitInfo}>
                    <Text style={styles.nextVisitIcon}>📅</Text>
                    <Text style={styles.nextVisitText}>
                      Next: {new Date(visit.nextVisitDate).toLocaleDateString()} ({visit.nextVisitTimeSlot})
                    </Text>
                  </View>
                ) : null}
                {visit.status === "pending" ? (
                  <View style={styles.visitActions}>
                    <TouchableOpacity style={[styles.statusButton, styles.completeButton]} onPress={() => handleUpdateVisitStatus(visit.id, "completed")}>
                      <Text style={styles.statusButtonText}>Mark Complete</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.statusButton, styles.incompleteButton]} onPress={() => handleUpdateVisitStatus(visit.id, "incomplete")}>
                      <Text style={styles.statusButtonText}>Mark Incomplete</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>

        <Modal visible={showScheduleModal} animationType="slide" transparent onRequestClose={() => setShowScheduleModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <ScrollView contentContainerStyle={styles.modalScrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.modalTitle}>Schedule Visit</Text>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Visit Date *</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={scheduleForm.visitDate}
                    onChangeText={(text) => setScheduleForm((prev) => ({ ...prev, visitDate: text }))}
                    placeholder="YYYY-MM-DD"
                  />
                  <TouchableOpacity style={[styles.timeSlotButton, styles.datePickButton]} onPress={() => setShowDatePicker("visit")}>
                    <Text style={styles.datePickText}>Pick Date</Text>
                  </TouchableOpacity>
                  {showDatePicker === "visit" ? (
                    <View style={styles.datePickerWrap}>
                      <CalendarPicker
                        initialDate={scheduleForm.visitDate}
                        onSelect={(dateStr) => {
                          setScheduleForm((prev) => ({ ...prev, visitDate: dateStr }));
                          setShowDatePicker(false);
                        }}
                      />
                    </View>
                  ) : null}
                </View>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Visit Time Slot *</Text>
                  <View style={styles.slotRow}>
                    {["morning", "afternoon", "evening"].map((slot) => (
                      <TouchableOpacity
                        key={slot}
                        style={[styles.slotButton, scheduleForm.visitTimeSlot === slot && styles.slotButtonActive]}
                        onPress={() => setScheduleForm((prev) => ({ ...prev, visitTimeSlot: slot }))}
                      >
                        <Text style={[styles.slotText, scheduleForm.visitTimeSlot === slot && styles.slotTextActive]}>{slot}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Next Visit Date</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={scheduleForm.nextVisitDate}
                    onChangeText={(text) => setScheduleForm((prev) => ({ ...prev, nextVisitDate: text }))}
                    placeholder="YYYY-MM-DD"
                  />
                  <TouchableOpacity style={[styles.timeSlotButton, styles.datePickButton]} onPress={() => setShowDatePicker("next")}>
                    <Text style={styles.datePickText}>Pick Next Date</Text>
                  </TouchableOpacity>
                  {showDatePicker === "next" ? (
                    <View style={styles.datePickerWrap}>
                      <CalendarPicker
                        initialDate={scheduleForm.nextVisitDate || undefined}
                        onSelect={(dateStr) => {
                          setScheduleForm((prev) => ({ ...prev, nextVisitDate: dateStr }));
                          setShowDatePicker(false);
                        }}
                      />
                    </View>
                  ) : null}
                </View>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Next Visit Time Slot</Text>
                  <View style={styles.slotRow}>
                    {["morning", "afternoon", "evening"].map((slot) => (
                      <TouchableOpacity
                        key={slot}
                        style={[styles.slotButton, scheduleForm.nextVisitTimeSlot === slot && styles.slotButtonActive]}
                        onPress={() => setScheduleForm((prev) => ({ ...prev, nextVisitTimeSlot: slot }))}
                      >
                        <Text style={[styles.slotText, scheduleForm.nextVisitTimeSlot === slot && styles.slotTextActive]}>{slot}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>Comments</Text>
                  <TextInput
                    style={[styles.modalInput, styles.modalMultiline]}
                    value={scheduleForm.comments}
                    onChangeText={(text) => setScheduleForm((prev) => ({ ...prev, comments: text }))}
                    placeholder="Add notes for the visit"
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                  />
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity style={[styles.modalButton, styles.modalCancelButton]} onPress={() => setShowScheduleModal(false)}>
                    <Text style={[styles.modalButtonText, styles.modalCancelButtonText]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalButton, scheduleLoading && styles.modalButtonDisabled]} onPress={handleScheduleVisit} disabled={scheduleLoading}>
                    {scheduleLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>Schedule</Text>}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#07111f" },
  container: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 24 },
  loadingScreen: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loadingCard: { width: "100%", maxWidth: 320, backgroundColor: "rgba(15,23,42,0.8)", borderRadius: 24, paddingVertical: 28, paddingHorizontal: 20, alignItems: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  loadingTitle: { color: "#F8FAFC", fontSize: 18, fontWeight: "800", marginTop: 14 },
  loadingSubtitle: { color: "#94A3B8", fontSize: 13, marginTop: 6, textAlign: "center" },
  errorStateText: { color: "#F8FAFC", fontSize: 16, fontWeight: "800" },
  heroCard: { borderRadius: 28, padding: 18, backgroundColor: "rgba(15,23,42,0.78)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", gap: 12 },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(167,243,208,0.12)", borderWidth: 1, borderColor: "rgba(167,243,208,0.16)" },
  heroBadgeText: { color: "#A7F3D0", fontWeight: "800", fontSize: 12, letterSpacing: 0.6 },
  heroActions: { flexDirection: "row", gap: 8 },
  iconButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  clientName: { fontSize: 28, fontWeight: "900", color: "#F8FAFC" },
  clientOrg: { fontSize: 14, color: "#CBD5E1", fontWeight: "600" },
  infoRowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  infoChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, backgroundColor: "#E2E8F0" },
  infoText: { color: "#0F172A", fontSize: 12, fontWeight: "700" },
  card: { backgroundColor: "#fff", borderRadius: 28, padding: 18, borderWidth: 1, borderColor: "rgba(148,163,184,0.16)" },
  sectionLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8, fontWeight: "800", color: "#475569", marginBottom: 8 },
  commentsText: { fontSize: 14, color: "#334155", lineHeight: 20 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontWeight: "900", color: "#F8FAFC" },
  scheduleButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: "#A7F3D0" },
  scheduleButtonIcon: { color: "#07111f", fontSize: 18, fontWeight: "900" },
  scheduleButtonText: { color: "#07111f", fontWeight: "800", fontSize: 13 },
  emptyVisits: { alignItems: "center", paddingVertical: 24, gap: 8 },
  emptyIcon: { fontSize: 32 },
  emptyText: { color: "#E2E8F0", fontWeight: "800" },
  visitCard: { backgroundColor: "#fff", borderRadius: 22, padding: 16, gap: 10 },
  visitHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  visitDate: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  statusText: { color: "#fff", fontSize: 12, fontWeight: "800", textTransform: "capitalize" },
  visitTime: { color: "#334155", fontWeight: "700" },
  visitComments: { color: "#475569", lineHeight: 20 },
  nextVisitInfo: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: "rgba(148,163,184,0.16)" },
  nextVisitIcon: { fontSize: 16 },
  nextVisitText: { color: "#475569", fontWeight: "600" },
  visitActions: { flexDirection: "row", gap: 10 },
  statusButton: { flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: "center" },
  completeButton: { backgroundColor: "#10B981" },
  incompleteButton: { backgroundColor: "#EF4444" },
  statusButtonText: { color: "#fff", fontWeight: "800" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(7,17,31,0.7)", justifyContent: "center", padding: 16 },
  modalContent: { backgroundColor: "#fff", borderRadius: 28, maxHeight: "90%", overflow: "hidden" },
  modalScrollContent: { padding: 18, gap: 12, paddingBottom: 24 },
  modalTitle: { fontSize: 22, fontWeight: "900", color: "#0F172A" },
  modalField: { gap: 8 },
  modalLabel: { fontSize: 12, fontWeight: "800", color: "#475569", textTransform: "uppercase", letterSpacing: 0.8 },
  modalInput: { borderWidth: 1, borderColor: "#D7DCE3", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: "#F8FAFC", color: "#111827" },
  modalMultiline: { minHeight: 100, textAlignVertical: "top" },
  datePickButton: { alignItems: "center" },
  timeSlotButton: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: "#D7DCE3", backgroundColor: "#fff" },
  timeSlotText: { color: "#334155", fontWeight: "700" },
  datePickText: { color: "#0F172A" },
  datePickerWrap: { borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "rgba(148,163,184,0.16)" },
  slotRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slotButton: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, backgroundColor: "#F1F5F9", borderWidth: 1, borderColor: "#E2E8F0" },
  slotButtonActive: { backgroundColor: "#A7F3D0", borderColor: "#A7F3D0" },
  slotText: { color: "#334155", fontWeight: "700", fontSize: 12, textTransform: "capitalize" },
  slotTextActive: { color: "#07111f" },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  modalButton: { flex: 1, paddingVertical: 13, borderRadius: 16, alignItems: "center", backgroundColor: "#16A34A" },
  modalCancelButton: { backgroundColor: "#E2E8F0" },
  modalButtonDisabled: { opacity: 0.6 },
  modalButtonText: { color: "#fff", fontWeight: "800" },
  modalCancelButtonText: { color: "#0F172A" },
});
