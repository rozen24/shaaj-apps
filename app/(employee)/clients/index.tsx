import { useEffect, useMemo, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { API_BASE_URL } from "@/api/client";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

type Client = {
  id: number;
  name: string;
  organization: string | null;
  phone: string;
  email: string | null;
  address: string;
  visitCount: number;
  lastVisitDate: string | null;
  nextVisitDate: string | null;
  lastVisitStatus: string | null;
};

export default function ClientsScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "today" | "completed" | "incomplete">("all");

  useEffect(() => {
    if (tokens?.accessToken) {
      fetchClients();
    }
  }, [tokens]);

  const fetchClients = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/clients/my-clients`, {
        headers: { Authorization: `Bearer ${tokens?.accessToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        setClients(json.data || []);
      }
    } catch (error) {
      console.error("Failed to fetch clients:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchClients();
  };

  const getFilteredClients = () => {
    const today = new Date().toDateString();

    switch (filter) {
      case "today":
        return clients.filter((c) => c.lastVisitDate && new Date(c.lastVisitDate).toDateString() === today);
      case "completed":
        return clients.filter(
          (c) => c.lastVisitDate && new Date(c.lastVisitDate).toDateString() === today && c.lastVisitStatus === "completed"
        );
      case "incomplete":
        return clients.filter(
          (c) => c.lastVisitDate && new Date(c.lastVisitDate).toDateString() === today && c.lastVisitStatus === "incomplete"
        );
      default:
        return clients;
    }
  };

  const getStatusIcon = (status: string | null) => {
    if (!status) return "⏱️";
    if (status === "completed") return "✅";
    if (status === "incomplete") return "❌";
    return "⏳";
  };

  const filteredClients = getFilteredClients();

  if (loading) {
    return (
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.loadingScreen}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color="#A7F3D0" />
          <Text style={styles.loadingTitle}>Loading clients</Text>
          <Text style={styles.loadingSubtitle}>Preparing your client list</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <FlatList
          data={filteredClients}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#A7F3D0" colors={["#A7F3D0"]} />}
          contentContainerStyle={styles.listContainer}
          ListHeaderComponent={
            <View style={styles.headerWrap}>
              <View style={styles.header}>
                <View style={styles.headerLeft}>
                  <Text style={styles.eyebrow}>Employee</Text>
                  <Text style={styles.title}>My Clients</Text>
                  <Text style={styles.subtitle}>Manage your assigned clients & schedules.</Text>
                </View>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                  <MaterialCommunityIcons name="chevron-left" size={20} color="#07111f" />
                  <Text style={styles.backButtonLabel}>Back</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.heroCard}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroValue}>{clients.length}</Text>
                  <Text style={styles.heroLabel}>Total Clients</Text>
                </View>
                <View style={styles.heroStat}>
                  <Text style={styles.heroValue}>{clients.filter((c) => c.nextVisitDate).length}</Text>
                  <Text style={styles.heroLabel}>Upcoming</Text>
                </View>
              </View>

              <View style={styles.filterContainer}>
                <TouchableOpacity style={[styles.filterTab, filter === "all" && styles.filterTabActive]} onPress={() => setFilter("all")}>
                  <Text style={[styles.filterText, filter === "all" && styles.filterTextActive]}>All ({clients.length})</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.filterTab, filter === "today" && styles.filterTabActive]} onPress={() => setFilter("today")}>
                  <Text style={[styles.filterText, filter === "today" && styles.filterTextActive]}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.filterTab, filter === "completed" && styles.filterTabActive]} onPress={() => setFilter("completed")}>
                  <Text style={[styles.filterText, filter === "completed" && styles.filterTextActive]}>✓ Done</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.filterTab, filter === "incomplete" && styles.filterTabActive]} onPress={() => setFilter("incomplete")}>
                  <Text style={[styles.filterText, filter === "incomplete" && styles.filterTextActive]}>✗ Pending</Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconWrap}>
                <MaterialCommunityIcons name="office-building-outline" size={36} color="#A7F3D0" />
              </View>
              <Text style={styles.emptyText}>No clients found</Text>
              <Text style={styles.emptySubtext}>Add your first client to get started</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.clientCard} onPress={() => router.push(`/(employee)/clients/${item.id}`)}>
              <View style={styles.clientHeader}>
                <View style={styles.clientAvatar}>
                  <Text style={styles.clientAvatarText}>{item.name.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={styles.clientInfo}>
                  <Text style={styles.clientName}>{item.name}</Text>
                  {item.organization && <Text style={styles.clientOrg}>{item.organization}</Text>}
                </View>
                <Text style={styles.statusBadge}>{getStatusIcon(item.lastVisitStatus)}</Text>
              </View>

              <View style={styles.clientDetails}>
                <Text style={styles.clientPhone}>{item.phone}</Text>
                <Text style={styles.clientStats}>
                  {item.visitCount} visit{item.visitCount !== 1 ? "s" : ""}
                </Text>
              </View>

              {item.nextVisitDate && (
                <View style={styles.nextVisit}>
                  <Text style={styles.nextVisitIcon}>📅</Text>
                  <Text style={styles.nextVisitText}>Next: {new Date(item.nextVisitDate).toLocaleDateString()}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        />

        <TouchableOpacity style={styles.fab} onPress={() => router.push("/(employee)/clients/add") }>
          <MaterialCommunityIcons name="plus" size={24} color="#07111f" />
        </TouchableOpacity>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: 16 },
  loadingScreen: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loadingCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "rgba(15, 23, 42, 0.8)",
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  loadingTitle: { color: "#F8FAFC", fontSize: 18, fontWeight: "800", marginTop: 14 },
  loadingSubtitle: { color: "#94A3B8", fontSize: 13, marginTop: 6, textAlign: "center" },
  headerWrap: { gap: 14, marginBottom: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  headerLeft: { flex: 1 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#94A3B8", fontSize: 12, fontWeight: "700" },
  title: { fontSize: 30, fontWeight: "900", color: "#F8FAFC", marginTop: 4 },
  subtitle: { color: "#CBD5E1", marginTop: 6, lineHeight: 20 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#A7F3D0" },
  backButtonLabel: { color: "#07111f", fontSize: 13, fontWeight: "800" },
  heroCard: { flexDirection: "row", gap: 12, borderRadius: 24, padding: 16, backgroundColor: "rgba(15,23,42,0.78)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  heroStat: { flex: 1, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 18, padding: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  heroValue: { color: "#fff", fontSize: 22, fontWeight: "900" },
  heroLabel: { color: "#94A3B8", marginTop: 4, fontSize: 12, fontWeight: "700" },
  filterContainer: { flexDirection: "row", flexWrap: "wrap", gap: 10, backgroundColor: "rgba(15,23,42,0.7)", padding: 12, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  filterTab: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.06)" },
  filterTabActive: { backgroundColor: "#A7F3D0" },
  filterText: { color: "#CBD5E1", fontWeight: "700", fontSize: 12 },
  filterTextActive: { color: "#07111f" },
  listContainer: { paddingBottom: 88, gap: 12 },
  clientCard: { backgroundColor: "#fff", borderRadius: 22, borderWidth: 1, borderColor: "rgba(148,163,184,0.16)", padding: 16, shadowColor: "#0f172a", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3, gap: 12 },
  clientHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  clientAvatar: { width: 46, height: 46, borderRadius: 16, backgroundColor: "rgba(124,58,237,0.12)", alignItems: "center", justifyContent: "center" },
  clientAvatarText: { color: "#7C3AED", fontSize: 18, fontWeight: "900" },
  clientInfo: { flex: 1 },
  clientName: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  clientOrg: { fontSize: 13, color: "#64748B", marginTop: 3, fontWeight: "600" },
  statusBadge: { fontSize: 18 },
  clientDetails: { gap: 4 },
  clientPhone: { fontSize: 14, color: "#334155", fontWeight: "600" },
  clientStats: { fontSize: 12, color: "#64748B", fontWeight: "700" },
  nextVisit: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(148,163,184,0.16)" },
  nextVisitIcon: { fontSize: 16 },
  nextVisitText: { fontSize: 12, color: "#475569", fontWeight: "600" },
  emptyContainer: { alignItems: "center", marginTop: 42, paddingHorizontal: 20 },
  emptyIconWrap: { width: 72, height: 72, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(167,243,208,0.12)", marginBottom: 14 },
  emptyText: { fontSize: 18, color: "#E2E8F0", fontWeight: "900", marginBottom: 8, textAlign: "center" },
  emptySubtext: { fontSize: 14, color: "#94A3B8", textAlign: "center", lineHeight: 20 },
  fab: { position: "absolute", right: 20, bottom: 24, width: 58, height: 58, borderRadius: 20, backgroundColor: "#A7F3D0", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowOffset: { width: 0, height: 10 }, shadowRadius: 14, elevation: 6 },
});
