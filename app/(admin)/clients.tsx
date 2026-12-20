import { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  ScrollView,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchAllClients,
  createClient,
  updateClient,
  deleteClient,
  fetchAdminEmployees,
} from "@/api/client";
import type { Client, Employee } from "@/types";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Modal } from "@/components/Modal";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

type ClientEmployeeRef = {
  id: number;
  fullName: string;
  email?: string;
};

type ClientWithEmployee = Client & {
  employee?: ClientEmployeeRef | null;
};

export default function AdminClientsScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState("all");
  const [selectedVisitFilter, setSelectedVisitFilter] = useState("all");
  const [formData, setFormData] = useState({
    name: "",
    organization: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    zipCode: "",
    assignedEmployeeId: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);

  function getEmployeeName(employeeId?: number) {
    if (!employeeId) return "Unassigned";
    const employee = employees.find((e) => parseInt(e.id) === employeeId);
    if (employee?.fullName) return employee.fullName;

    const clientEmployee = (clients as ClientWithEmployee[]).find((client) => client.employee?.id === employeeId)?.employee;
    return clientEmployee?.fullName || "Unknown";
  }

  const filteredClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const today = new Date().toDateString();

    return clients.filter((client) => {
      if (selectedEmployeeFilter !== "all") {
        if (selectedEmployeeFilter === "unassigned") {
          if (client.assignedEmployeeId) return false;
        } else if (client.assignedEmployeeId?.toString() !== selectedEmployeeFilter) {
          return false;
        }
      }

      if (selectedVisitFilter !== "all") {
        const lastVisitStatus = client.lastVisitStatus ?? null;
        const lastVisitDate = client.lastVisitDate ? new Date(client.lastVisitDate).toDateString() : null;

        if (selectedVisitFilter === "today" && lastVisitDate !== today) return false;
        if (selectedVisitFilter === "completed" && (lastVisitDate !== today || lastVisitStatus !== "completed")) return false;
        if (selectedVisitFilter === "incomplete" && (lastVisitDate !== today || lastVisitStatus !== "incomplete")) return false;
      }

      if (!query) return true;
      return [client.name, client.organization, client.phone, client.email, client.address, client.city, client.state]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query));
    });
  }, [clients, searchQuery, selectedEmployeeFilter, selectedVisitFilter]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedEmployeeFilter !== "all" || selectedVisitFilter !== "all";

  const totalClients = clients.length;
  const assignedClients = clients.filter((client) => Boolean(client.assignedEmployeeId)).length;
  const activeVisits = clients.filter((client) => (client.visitCount ?? 0) > 0).length;

  const employeeFilterOptions = useMemo(() => {
    return employees
      .map((employee) => ({ id: employee.id, fullName: employee.fullName }))
      .sort((left, right) => left.fullName.localeCompare(right.fullName));
  }, [employees]);

  const loadData = useCallback(async () => {
    if (!tokens?.accessToken) return;
    try {
      const [clientsData, employeesData] = await Promise.all([
        fetchAllClients(tokens.accessToken),
        fetchAdminEmployees(tokens.accessToken),
      ]);
      setClients(clientsData);
      setEmployees(employeesData.items || []);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to load data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tokens?.accessToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const openAddModal = () => {
    setEditingClient(null);
    setFormData({
      name: "",
      organization: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      state: "",
      zipCode: "",
      assignedEmployeeId: employees[0]?.id ? String(employees[0].id) : "",
      notes: "",
    });
    setModalVisible(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setFormData({
      name: client.name,
      organization: client.organization || "",
      phone: client.phone,
      email: client.email || "",
      address: client.address,
      city: client.city || "",
      state: client.state || "",
      zipCode: client.zipCode || "",
      assignedEmployeeId: client.assignedEmployeeId?.toString() || "",
      notes: client.notes || "",
    });
    setModalVisible(true);
  };

  const handleSubmit = async () => {
    if (!formData.name.trim() || !formData.phone.trim() || !formData.address.trim()) {
      Alert.alert("Validation Error", "Name, phone, and address are required");
      return;
    }

    if (!tokens?.accessToken) return;

    setSubmitting(true);
    try {
      const assignedEmployeeId = formData.assignedEmployeeId || employees[0]?.id?.toString();

      if (!assignedEmployeeId) {
        Alert.alert("Validation Error", "Please select an assigned employee");
        return;
      }

      const payload = {
        name: formData.name,
        organization: formData.organization || undefined,
        phone: formData.phone,
        email: formData.email || undefined,
        address: formData.address,
        city: formData.city || undefined,
        state: formData.state || undefined,
        zipCode: formData.zipCode || undefined,
        assignedEmployeeId: parseInt(assignedEmployeeId),
        notes: formData.notes || undefined,
      };

      if (editingClient) {
        const updated = await updateClient(tokens.accessToken, editingClient.id, payload);
        setClients((prev) =>
          prev.map((client) => (client.id === updated.id ? updated : client))
        );
        Alert.alert("Success", "Client updated successfully");
      } else {
        const created = await createClient(tokens.accessToken, payload);
        setClients((prev) => [created, ...prev]);
        Alert.alert("Success", "Client created successfully");
      }
      setModalVisible(false);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to save client");
    } finally {
      setSubmitting(false);
    }
  };

  const performDeleteClient = async (client: Client) => {
    if (!tokens?.accessToken) {
      Alert.alert("Error", "You are not signed in. Please sign in and try again.");
      return;
    }

    try {
      await deleteClient(tokens.accessToken, client.id);
      setClients((prev) => prev.filter((item) => item.id !== client.id));
      Alert.alert("Success", "Client deleted successfully");
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to delete client");
    }
  };

  const handleDelete = (client: Client) => {
    if (!tokens?.accessToken) {
      Alert.alert("Error", "You are not signed in. Please sign in and try again.");
      return;
    }

    Alert.alert(
      "Delete Client",
      `Are you sure you want to delete "${client.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void performDeleteClient(client);
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <LinearGradient colors={["#071a30", "#0b2f4d", "#0b6b6b"]} style={styles.loadingScreen}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color="#A7F3D0" />
          <Text style={styles.loadingTitle}>Loading clients</Text>
          <Text style={styles.loadingSubtitle}>Preparing your client dashboard</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={["#071a30", "#0b2f4d", "#0b6b6b"]} style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <FlatList
          data={filteredClients}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <Card>
              <View style={styles.clientCard}>
                <View style={styles.clientHeader}>
                  <View style={styles.clientAvatar}>
                    <Text style={styles.clientAvatarText}>{item.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                  <View style={styles.clientInfo}>
                    <View style={styles.clientNameRow}>
                      <Text style={styles.clientName}>{item.name}</Text>
                      {item.visitCount !== undefined && (
                        <View style={styles.visitBadge}>
                          <MaterialCommunityIcons name="map-marker-radius" size={12} color="#0F766E" />
                          <Text style={styles.visitBadgeText}>{item.visitCount} visit{item.visitCount !== 1 ? "s" : ""}</Text>
                        </View>
                      )}
                    </View>
                    {item.organization && <Text style={styles.organization}>{item.organization}</Text>}
                    <View style={styles.chipRow}>
                      <View style={styles.statusChip}>
                        <MaterialCommunityIcons name="account-tie" size={12} color="#7C3AED" />
                        <Text style={styles.statusChipText}>{getEmployeeName(item.assignedEmployeeId)}</Text>
                      </View>
                      {item.city ? (
                        <View style={styles.metaChip}>
                          <MaterialCommunityIcons name="map-marker-outline" size={12} color="#64748B" />
                          <Text style={styles.metaChipText}>{item.city}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>

                <View style={styles.clientDetails}>
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="phone-outline" size={14} color="#94A3B8" />
                    <Text style={styles.detail}>{item.phone}</Text>
                  </View>
                  {item.email && (
                    <View style={styles.detailRow}>
                      <MaterialCommunityIcons name="email-outline" size={14} color="#94A3B8" />
                      <Text style={styles.detail}>{item.email}</Text>
                    </View>
                  )}
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="office-building-marker-outline" size={14} color="#94A3B8" />
                    <Text style={styles.detail}>{item.address}</Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity onPress={() => openEditModal(item)} style={styles.actionButtonSecondary}>
                    <MaterialCommunityIcons name="pencil-outline" size={16} color="#7C3AED" />
                    <Text style={styles.actionTextSecondary}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(item)} style={styles.actionButtonDanger}>
                    <MaterialCommunityIcons name="trash-can-outline" size={16} color="#DC2626" />
                    <Text style={styles.actionTextDanger}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Card>
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#A7F3D0" colors={["#A7F3D0"]} />}
          ListHeaderComponent={
            <View style={styles.heroWrap}>
              <View style={styles.headerTopRow}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                  <MaterialCommunityIcons name="chevron-left" size={20} color="#E2E8F0" />
                  <Text style={styles.backText}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={openAddModal} style={styles.addButton}>
                  <MaterialCommunityIcons name="plus" size={18} color="#07111F" />
                  <Text style={styles.addText}>Add Client</Text>
                </TouchableOpacity>
              </View>

              <LinearGradient colors={["rgba(34,197,94,0.22)", "rgba(124,58,237,0.18)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroCard}>
                <Text style={styles.eyebrow}>Client management</Text>
                <Text style={styles.title}>Clients</Text>
                <Text style={styles.subtitle}>Track accounts, assignments, and activity in one polished view.</Text>

                <View style={styles.statsRow}>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>{totalClients}</Text>
                    <Text style={styles.statLabel}>Total</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>{assignedClients}</Text>
                    <Text style={styles.statLabel}>Assigned</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>{activeVisits}</Text>
                    <Text style={styles.statLabel}>Visited</Text>
                  </View>
                </View>
              </LinearGradient>

              <View style={styles.searchWrap}>
                <MaterialCommunityIcons name="magnify" size={18} color="#94A3B8" />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search clients, phone, city..."
                  placeholderTextColor="#64748B"
                  style={styles.searchInput}
                />
                {searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery("")}>
                    <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.filtersWrap}>
                <View style={styles.filterSection}>
                  <View style={styles.filterSectionHeader}>
                    <Text style={styles.filterSectionLabel}>Employees</Text>
                    {selectedEmployeeFilter !== "all" ? (
                      <TouchableOpacity onPress={() => setSelectedEmployeeFilter("all")}> 
                        <Text style={styles.clearFilterText}>Clear</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScrollRow}>
                    <TouchableOpacity
                      style={[styles.filterChip, selectedEmployeeFilter === "all" && styles.filterChipActive]}
                      onPress={() => setSelectedEmployeeFilter("all")}
                    >
                      <Text style={[styles.filterChipText, selectedEmployeeFilter === "all" && styles.filterChipTextActive]}>All employees</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.filterChip, selectedEmployeeFilter === "unassigned" && styles.filterChipActive]}
                      onPress={() => setSelectedEmployeeFilter("unassigned")}
                    >
                      <Text style={[styles.filterChipText, selectedEmployeeFilter === "unassigned" && styles.filterChipTextActive]}>Unassigned</Text>
                    </TouchableOpacity>
                    {employeeFilterOptions.map((employee) => (
                      <TouchableOpacity
                        key={employee.id}
                        style={[styles.filterChip, selectedEmployeeFilter === employee.id && styles.filterChipActive]}
                        onPress={() => setSelectedEmployeeFilter(employee.id)}
                      >
                        <Text style={[styles.filterChipText, selectedEmployeeFilter === employee.id && styles.filterChipTextActive]} numberOfLines={1}>
                          {employee.fullName}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                <View style={styles.filterSection}>
                  <View style={styles.filterSectionHeader}>
                    <Text style={styles.filterSectionLabel}>Today&apos;s Visits</Text>
                    {selectedVisitFilter !== "all" ? (
                      <TouchableOpacity onPress={() => setSelectedVisitFilter("all")}>
                        <Text style={styles.clearFilterText}>Clear</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScrollRow}>
                    {[
                      { key: "all", label: "All clients" },
                      { key: "today", label: "Today's visits" },
                      { key: "completed", label: "Today's completed" },
                      { key: "incomplete", label: "Today's incomplete" },
                    ].map((filter) => (
                      <TouchableOpacity
                        key={filter.key}
                        style={[styles.filterChip, selectedVisitFilter === filter.key && styles.filterChipActive]}
                        onPress={() => setSelectedVisitFilter(filter.key)}
                      >
                        <Text style={[styles.filterChipText, selectedVisitFilter === filter.key && styles.filterChipTextActive]}>
                          {filter.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconWrap}>
                <MaterialCommunityIcons name="account-group-outline" size={36} color="#A7F3D0" />
              </View>
              <Text style={styles.emptyTitle}>{hasActiveFilters ? "No matching clients" : "No clients yet"}</Text>
              <Text style={styles.emptyText}>
                {hasActiveFilters
                  ? "Try clearing the employee or today's visit filters, or use a different search term."
                  : "Create your first client to start tracking accounts."}
              </Text>
              <Button title="Add Client" onPress={openAddModal} />
            </View>
          }
        />

      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editingClient ? "Edit Client" : "Add Client"}
        style={styles.modalCard}
        fullScreen
      >
        <ScrollView
          style={styles.formScrollView}
          contentContainerStyle={styles.formScrollContent}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          persistentScrollbar
          showsVerticalScrollIndicator
        >
          <Input
            label="Name *"
            value={formData.name}
            onChangeText={(name) => setFormData((prev) => ({ ...prev, name }))}
            placeholder="Client name"
          />
          <Input
            label="Organization"
            value={formData.organization}
            onChangeText={(organization) =>
              setFormData((prev) => ({ ...prev, organization }))
            }
            placeholder="Company name"
          />
          <Input
            label="Phone *"
            value={formData.phone}
            onChangeText={(phone) => setFormData((prev) => ({ ...prev, phone }))}
            placeholder="+1234567890"
            keyboardType="phone-pad"
          />
          <Input
            label="Email"
            value={formData.email}
            onChangeText={(email) => setFormData((prev) => ({ ...prev, email }))}
            placeholder="email@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Input
            label="Address *"
            value={formData.address}
            onChangeText={(address) => setFormData((prev) => ({ ...prev, address }))}
            placeholder="Street address"
          />
          <Input
            label="City"
            value={formData.city}
            onChangeText={(city) => setFormData((prev) => ({ ...prev, city }))}
            placeholder="City"
          />
          <Input
            label="State"
            value={formData.state}
            onChangeText={(state) => setFormData((prev) => ({ ...prev, state }))}
            placeholder="State"
          />
          <Input
            label="ZIP Code"
            value={formData.zipCode}
            onChangeText={(zipCode) => setFormData((prev) => ({ ...prev, zipCode }))}
            placeholder="12345"
            keyboardType="numeric"
          />
          <Input
            label="Notes"
            value={formData.notes}
            onChangeText={(notes) => setFormData((prev) => ({ ...prev, notes }))}
            placeholder="Additional notes"
            multiline
            numberOfLines={3}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              onPress={() => setModalVisible(false)}
              variant="outline"
              style={{ flex: 1, marginRight: 8 }}
            />
            <Button
              title={editingClient ? "Update" : "Create"}
              onPress={handleSubmit}
              loading={submitting}
              style={{ flex: 1, marginLeft: 8 }}
            />
          </View>
        </ScrollView>
      </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 16,
  },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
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
  loadingTitle: {
    color: "#F8FAFC",
    fontSize: 18,
    fontWeight: "800",
    marginTop: 14,
  },
  loadingSubtitle: {
    color: "#94A3B8",
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
  },
  heroWrap: {
    gap: 14,
    marginBottom: 16,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  backText: {
    color: "#E2E8F0",
    fontSize: 14,
    fontWeight: "700",
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#A7F3D0",
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 10,
    elevation: 4,
  },
  addText: {
    color: "#08111F",
    fontSize: 14,
    fontWeight: "800",
  },
  heroCard: {
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(15,23,42,0.7)",
  },
  eyebrow: {
    color: "#A7F3D0",
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    color: "#F8FAFC",
    marginTop: 6,
  },
  subtitle: {
    color: "#CBD5E1",
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  statCard: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  statValue: {
    color: "#F8FAFC",
    fontSize: 22,
    fontWeight: "900",
  },
  statLabel: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.16)",
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    color: "#F8FAFC",
    fontSize: 14,
    paddingVertical: 0,
  },
  listContent: {
    paddingBottom: 36,
  },
  clientCard: {
    paddingVertical: 4,
    gap: 14,
  },
  clientHeader: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  clientAvatar: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "rgba(124,58,237,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  clientAvatarText: {
    color: "#7C3AED",
    fontSize: 18,
    fontWeight: "900",
  },
  clientInfo: { flex: 1, gap: 8 },
  clientNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  clientName: {
    flex: 1,
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  organization: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "600",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(124,58,237,0.08)",
  },
  statusChipText: {
    color: "#4C1D95",
    fontSize: 12,
    fontWeight: "700",
  },
  visitBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(167,243,208,0.18)",
  },
  visitBadgeText: {
    color: "#0F766E",
    fontSize: 12,
    fontWeight: "800",
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(148,163,184,0.12)",
  },
  metaChipText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
  },
  filtersWrap: {
    gap: 14,
  },
  filterSection: {
    gap: 8,
  },
  filterSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  filterSectionLabel: {
    color: "#CBD5E1",
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  clearFilterText: {
    color: "#A7F3D0",
    fontSize: 12,
    fontWeight: "800",
  },
  filterScrollRow: {
    gap: 10,
    paddingRight: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  filterChipActive: {
    backgroundColor: "#A7F3D0",
    borderColor: "#A7F3D0",
  },
  filterChipText: {
    color: "#CBD5E1",
    fontSize: 12,
    fontWeight: "800",
  },
  filterChipTextActive: {
    color: "#08111F",
  },
  clientDetails: {
    gap: 8,
    paddingTop: 2,
  },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  detail: {
    fontSize: 13,
    color: "#475569",
    flex: 1,
    fontWeight: "500",
  },
  visitCount: {
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 4,
  },
  cardActions: {
    flexDirection: "row",
    gap: 10,
  },
  actionButtonSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(124,58,237,0.08)",
  },
  actionTextSecondary: {
    color: "#6D28D9",
    fontWeight: "800",
    fontSize: 13,
  },
  actionButtonDanger: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(220,38,38,0.08)",
  },
  actionTextDanger: {
    color: "#B91C1C",
    fontWeight: "800",
    fontSize: 13,
  },
  emptyContainer: {
    alignItems: "center",
    marginTop: 42,
    paddingHorizontal: 20,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(167,243,208,0.12)",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 18,
    color: "#E2E8F0",
    fontWeight: "900",
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: "#94A3B8",
    marginBottom: 16,
    textAlign: "center",
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: "row",
    marginTop: 16,
  },
  modalCard: {
    height: "100%",
  },
  formScrollView: {
    flex: 1,
  },
  formScrollContent: {
    flexGrow: 1,
    paddingBottom: 8,
  },
});