import { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
  Linking,
  ScrollView,
  Modal,
  SafeAreaView,
} from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/AdminPageUI";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchAdminEmployees,
  fetchEmployeeLocations,
  updateEmployeeStatus,
  forceEmployeePasswordReset,
  notifyEmployee,
} from "@/api/client";
import type { Employee, EmployeeLocation } from "@/types";

type EmployeeStatus = NonNullable<Employee["status"]>;

type EmployeeFilters = {
  search: string;
  role: string;
  status: EmployeeStatus | "all";
  department: string;
  locationConsent: "" | "yes" | "no";
};

const initialFilters: EmployeeFilters = {
  search: "",
  role: "all",
  status: "all",
  department: "",
  locationConsent: "",
};

const roleOptions = [
  { label: "All roles", value: "all" },
  { label: "Operations", value: "operations" },
  { label: "Sales", value: "sales" },
  { label: "Merchandising", value: "merchandising" },
  { label: "Admin", value: "admin" },
];

const statusOptions: { label: string; value: EmployeeStatus | "all" }[] = [
  { label: "All statuses", value: "all" },
  { label: "Active", value: "active" },
  { label: "Onboarding", value: "onboarding" },
  { label: "Suspended", value: "suspended" },
  { label: "Inactive", value: "inactive" },
];

const locationOptions = [
  { label: "All locations", value: "" },
  { label: "Sharing enabled", value: "yes" },
  { label: "Tracking paused", value: "no" },
];

export default function EmployeesScreen() {
  const router = useRouter();
  const { tokens, profile } = useAuth();
  const token = tokens?.accessToken;
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState<EmployeeFilters>(initialFilters);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [locationHistory, setLocationHistory] = useState<EmployeeLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState<string | null>(null);

  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyTarget, setNotifyTarget] = useState<Employee | null>(null);
  const [notifyMessage, setNotifyMessage] = useState("");

  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (token) {
      fetchEmployees();
    }
  }, [token, filters]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    const loadLocations = async () => {
      if (!token || !selectedEmployee) {
        setLocationHistory([]);
        return;
      }
      setLocationsLoading(true);
      setLocationsError(null);
      try {
        const data = await fetchEmployeeLocations(token, selectedEmployee.id, 1);
        setLocationHistory(data ?? []);
      } catch (err) {
        setLocationsError(err instanceof Error ? err.message : "Unable to load locations");
      } finally {
        setLocationsLoading(false);
      }
    };

    void loadLocations();

    if (token && selectedEmployee) {
      interval = setInterval(loadLocations, 30 * 60 * 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [selectedEmployee, token]);

  const fetchEmployees = async () => {
    if (!token) return;

    try {
      setLoading(true);
      const requestFilters: any = {};

      if (filters.search.trim()) requestFilters.search = filters.search.trim();
      if (filters.role !== "all") requestFilters.role = filters.role;
      if (filters.status !== "all") requestFilters.status = filters.status;
      if (filters.department.trim()) requestFilters.department = filters.department.trim();
      if (filters.locationConsent) requestFilters.locationConsent = filters.locationConsent === "yes";

      const data = await fetchAdminEmployees(token, requestFilters);
      setEmployees(data.items || []);
    } catch (error) {
      Alert.alert("Error", "Failed to fetch employees");
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchEmployees();
    setRefreshing(false);
  };

  const departments = useMemo(() => {
    const unique = new Set<string>();
    employees.forEach((emp) => {
      if (emp.department) unique.add(emp.department);
    });
    return Array.from(unique);
  }, [employees]);

  const toggleSelection = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  };

  const selectAll = () => {
    if (selectedIds.length === employees.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(employees.map((emp) => emp.id));
    }
  };

  const handleBulkStatus = async (nextStatus: EmployeeStatus) => {
    if (!token || selectedIds.length === 0) return;

    setActionLoading(true);
    try {
      await Promise.all(selectedIds.map((id) => updateEmployeeStatus(id, nextStatus, token)));
      Alert.alert("Success", `${selectedIds.length} employees updated to ${nextStatus}`);
      setSelectedIds([]);
      fetchEmployees();
    } catch {
      Alert.alert("Error", "Failed to update employees");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkReminder = async () => {
    if (!token || selectedIds.length === 0) return;

    setActionLoading(true);
    try {
      await Promise.all(
        selectedIds.map((id) =>
          notifyEmployee(id, token, {
            title: "Check-in reminder",
            body: "Please update your profile and share your current location.",
          })
        )
      );
      Alert.alert("Success", `Reminder sent to ${selectedIds.length} employees`);
      setSelectedIds([]);
    } catch {
      Alert.alert("Error", "Failed to send reminders");
    } finally {
      setActionLoading(false);
    }
  };

  const handleForceReset = async (employee: Employee) => {
    if (!token) return;

    const newPassword = `Shaaj${Math.random().toString(36).slice(-6)}!`;

    Alert.alert("Force Password Reset", `Reset password for ${employee.fullName}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reset",
        style: "destructive",
        onPress: async () => {
          try {
            await forceEmployeePasswordReset(employee.id, newPassword, token);
            Alert.alert(
              "Password Reset",
              `New password: ${newPassword}\n\nShare this with ${employee.fullName} securely.`
            );
            fetchEmployees();
          } catch {
            Alert.alert("Error", "Failed to reset password");
          }
        },
      },
    ]);
  };

  const openNotify = (employee: Employee) => {
    setNotifyTarget(employee);
    setNotifyMessage(`Hi ${employee.fullName.split(" ")[0]}, quick check-in from Shaaj HQ.`);
    setNotifyModalOpen(true);
  };

  const submitNotify = async () => {
    if (!token || !notifyTarget || !notifyMessage.trim()) return;

    try {
      await notifyEmployee(notifyTarget.id, token, {
        title: "Ops alert",
        body: notifyMessage.trim(),
      });
      Alert.alert("Success", `Notification sent to ${notifyTarget.fullName}`);
    } catch {
      Alert.alert("Error", "Failed to send notification");
    } finally {
      setNotifyModalOpen(false);
      setNotifyTarget(null);
      setNotifyMessage("");
    }
  };

  const handleOpenMap = (employee: Employee) => {
    if (!employee.lastKnownLocation) {
      Alert.alert("No Location", "This employee hasn't shared their location yet");
      return;
    }
    const { lat, lng } = employee.lastKnownLocation;
    Linking.openURL(`https://www.google.com/maps?q=${lat},${lng}`);
  };

  const resetFilters = () => setFilters(initialFilters);

  const getStatusColor = (status: EmployeeStatus) => {
    switch (status) {
      case "active":
        return "#10B981";
      case "onboarding":
        return "#3B82F6";
      case "suspended":
        return "#F59E0B";
      case "inactive":
        return "#6B7280";
      default:
        return "#6B7280";
    }
  };

  const formatRelative = (value?: string) => {
    if (!value) return "—";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "—";
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const formatLocationName = (location?: { placeName?: string; lat: number; lng: number }) => {
    if (!location) return "—";
    if (location.placeName?.trim()) return location.placeName.trim();
    return `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
  };

  const lastLocation = useMemo(() => locationHistory[0], [locationHistory]);

  const getInitials = (name: string) =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((segment) => segment[0]?.toUpperCase() ?? "")
      .join("");

  const outstandingTasks = (employee: Employee) => {
    const tasks: string[] = [];
    if (!employee.phone) tasks.push("Missing phone");
    if (!employee.locationConsent) tasks.push("Location off");
    if (employee.mustResetPassword) tasks.push("Password reset pending");
    return tasks;
  };

  if (loading && !refreshing) {
    return (
      <Screen>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#16A34A" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>Admin</Text>
          <Text style={styles.title}>Team Management</Text>
          <Text style={styles.subtitle}>
            {employees.length} employee{employees.length !== 1 ? "s" : ""}
            {selectedIds.length > 0 && ` • ${selectedIds.length} selected`}
          </Text>
        </View>
        <View style={styles.headerActions}>
          {isAdmin && (
            <TouchableOpacity
              onPress={() => router.push({ pathname: "/(admin)/employee", params: { mode: "create" } })}
              style={styles.addButton}
            >
              <Text style={styles.addButtonLabel}>Add Employee</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backButtonLabel}>Back</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          value={filters.search}
          onChangeText={(text) => setFilters((prev) => ({ ...prev, search: text }))}
          placeholder="Search by name, email, or ID..."
          style={styles.searchInput}
          placeholderTextColor="#9CA3AF"
        />
        <TouchableOpacity onPress={() => setShowFilters(!showFilters)} style={styles.filterToggle}>
          <Text style={styles.filterToggleText}>{showFilters ? "Hide" : "Show"} Filters</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Panel */}
      {showFilters && (
        <View style={styles.filterPanel}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Role</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {roleOptions.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.filterChip,
                      filters.role === option.value && styles.filterChipActive,
                    ]}
                    onPress={() => setFilters((prev) => ({ ...prev, role: option.value }))}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filters.role === option.value && styles.filterChipTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Status</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {statusOptions.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.filterChip,
                      filters.status === option.value && styles.filterChipActive,
                    ]}
                    onPress={() => setFilters((prev) => ({ ...prev, status: option.value }))}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filters.status === option.value && styles.filterChipTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {departments.length > 0 && (
              <View style={styles.filterGroup}>
                <Text style={styles.filterLabel}>Department</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <TouchableOpacity
                    style={[
                      styles.filterChip,
                      filters.department === "" && styles.filterChipActive,
                    ]}
                    onPress={() => setFilters((prev) => ({ ...prev, department: "" }))}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filters.department === "" && styles.filterChipTextActive,
                      ]}
                    >
                      All departments
                    </Text>
                  </TouchableOpacity>
                  {departments.map((dept) => (
                    <TouchableOpacity
                      key={dept}
                      style={[
                        styles.filterChip,
                        filters.department === dept && styles.filterChipActive,
                      ]}
                      onPress={() => setFilters((prev) => ({ ...prev, department: dept }))}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          filters.department === dept && styles.filterChipTextActive,
                        ]}
                      >
                        {dept}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.filterGroup}>
              <Text style={styles.filterLabel}>Location</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {locationOptions.map((option) => (
                  <TouchableOpacity
                    key={option.value || "all"}
                    style={[
                      styles.filterChip,
                      filters.locationConsent === option.value && styles.filterChipActive,
                    ]}
                    onPress={() =>
                      setFilters((prev) => ({
                        ...prev,
                        locationConsent: option.value as "" | "yes" | "no",
                      }))
                    }
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filters.locationConsent === option.value && styles.filterChipTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </ScrollView>

          <TouchableOpacity onPress={resetFilters} style={styles.resetButton}>
            <Text style={styles.resetButtonText}>Reset Filters</Text>
          </TouchableOpacity>
        </View>
      )}

      {selectedIds.length > 0 && (
        <View style={styles.bulkActions}>
          <TouchableOpacity onPress={selectAll} style={styles.bulkActionButton}>
            <Text style={styles.bulkActionText}>
              {selectedIds.length === employees.length ? "Deselect All" : "Select All"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleBulkStatus("active")}
            style={[styles.bulkActionButton, styles.bulkActionPrimary]}
            disabled={actionLoading}
          >
            <Text style={styles.bulkActionTextPrimary}>Activate</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleBulkStatus("inactive")}
            style={styles.bulkActionButton}
            disabled={actionLoading}
          >
            <Text style={styles.bulkActionText}>Deactivate</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleBulkReminder}
            style={styles.bulkActionButton}
            disabled={actionLoading}
          >
            <Text style={styles.bulkActionText}>Remind</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={employees}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>👥</Text>
            <Text style={styles.emptyText}>No employees found</Text>
            <Text style={styles.emptySubtext}>Adjust your filters or add new employees</Text>
          </View>
        }
        renderItem={({ item }) => {
          const tasks = outstandingTasks(item);
          const isSelected = selectedIds.includes(item.id);
          const status = item.status ?? "inactive";

          return (
            <TouchableOpacity
              style={[styles.employeeCard, isSelected && styles.employeeCardSelected]}
              onPress={() => setSelectedEmployee(item)}
              onLongPress={() => toggleSelection(item.id)}
            >
              {isSelected && <View style={styles.selectionIndicator} />}

              <View style={styles.employeeHeader}>
                <View style={styles.employeeAvatar}>
                  <Text style={styles.employeeInitials}>{getInitials(item.fullName)}</Text>
                </View>
                <View style={styles.employeeInfo}>
                  <Text style={styles.employeeName}>{item.fullName}</Text>
                  <Text style={styles.employeeId}>{item.employeeId}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: `${getStatusColor(status)}20` },
                  ]}
                >
                  <Text style={[styles.statusText, { color: getStatusColor(status) }]}>
                    {status}
                  </Text>
                </View>
              </View>

              <View style={styles.employeeDetails}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Role:</Text>
                  <Text style={styles.detailValue}>{item.role}</Text>
                </View>
                {item.department && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Dept:</Text>
                    <Text style={styles.detailValue}>{item.department}</Text>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Last seen:</Text>
                  <Text style={styles.detailValue}>
                    {formatRelative(item.lastKnownLocation?.capturedAt)}
                  </Text>
                </View>
                {item.lastKnownLocation && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Location:</Text>
                    <Text style={styles.detailValue}>
                      {formatLocationName(item.lastKnownLocation)}
                      {` • ${formatRelative(item.lastKnownLocation.capturedAt)}`}
                    </Text>
                  </View>
                )}
              </View>

              {tasks.length > 0 && (
                <View style={styles.taskContainer}>
                  {tasks.map((task) => (
                    <View key={task} style={styles.taskBadge}>
                      <Text style={styles.taskText}>{task}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.quickActions}>
                <TouchableOpacity
                  style={styles.quickActionButton}
                  onPress={() => {
                    if (item.phone) {
                      Linking.openURL(`tel:${item.phone}`);
                    } else {
                      Alert.alert("No Phone", "This employee hasn't provided a phone number");
                    }
                  }}
                >
                  <Text style={styles.quickActionText}>📞</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quickActionButton}
                  onPress={() => Linking.openURL(`mailto:${item.email}`)}
                >
                  <Text style={styles.quickActionText}>✉️</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.quickActionButton} onPress={() => handleOpenMap(item)}>
                  <Text style={styles.quickActionText}>📍</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {selectedEmployee && (
        <Modal
          visible={!!selectedEmployee}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setSelectedEmployee(null)}
        >
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selectedEmployee.fullName}</Text>
              <TouchableOpacity onPress={() => setSelectedEmployee(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent}>
              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>Contact Information</Text>
                <Text style={styles.modalText}>Email: {selectedEmployee.email}</Text>
                <Text style={styles.modalText}>
                  Phone: {selectedEmployee.phone || "Not provided"}
                </Text>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>Work Details</Text>
                <Text style={styles.modalText}>Role: {selectedEmployee.role}</Text>
                <Text style={styles.modalText}>
                  Department: {selectedEmployee.department || "Not assigned"}
                </Text>
                <Text style={styles.modalText}>Status: {selectedEmployee.status}</Text>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.modalSectionTitle}>Location</Text>
                {locationsLoading ? (
                  <Text style={styles.modalSubText}>Loading locations…</Text>
                ) : locationsError ? (
                  <Text style={styles.modalErrorText}>{locationsError}</Text>
                ) : lastLocation ? (
                  <>
                    <Text style={styles.modalText}>
                      Last: {formatLocationName(lastLocation)}
                    </Text>
                    <Text style={styles.modalSubText}>{formatRelative(lastLocation.capturedAt)}</Text>
                  </>
                ) : (
                  <Text style={styles.modalSubText}>No recent location updates.</Text>
                )}
              </View>


              <View style={styles.modalActions}>
                {isAdmin && (
                  <>
                    <TouchableOpacity
                      style={styles.modalActionButton}
                      onPress={() => handleForceReset(selectedEmployee)}
                    >
                      <Text style={styles.modalActionText}>🔐 Force Reset Password</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.modalActionButton}
                      onPress={() => openNotify(selectedEmployee)}
                    >
                      <Text style={styles.modalActionText}>🔔 Send Notification</Text>
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity
                  style={styles.modalActionButton}
                  onPress={() => handleOpenMap(selectedEmployee)}
                >
                  <Text style={styles.modalActionText}>🗺️ Open Location Map</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}

      {/* Notify Modal */}
      <Modal visible={notifyModalOpen} animationType="fade" transparent onRequestClose={() => setNotifyModalOpen(false)}>
        <View style={styles.notifyOverlay}>
          <View style={styles.notifyCard}>
            <Text style={styles.notifyTitle}>Send Notification</Text>
            <Text style={styles.notifySubtitle}>
              To: {notifyTarget?.fullName ?? "Employee"}
            </Text>
            <TextInput
              value={notifyMessage}
              onChangeText={setNotifyMessage}
              placeholder="Type your message..."
              style={styles.notifyInput}
              multiline
            />
            <View style={styles.notifyActions}>
              <TouchableOpacity
                style={[styles.notifyButton, styles.notifyCancel]}
                onPress={() => setNotifyModalOpen(false)}
              >
                <Text style={styles.notifyButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.notifyButton} onPress={submitNotify}>
                <Text style={styles.notifyButtonText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerActions: {
    alignItems: "flex-end",
    gap: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#111827",
    marginTop: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 4,
  },
  backButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#F3F4F6",
    borderRadius: 20,
  },
  backButtonLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },
  addButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#16A34A",
    borderRadius: 20,
  },
  addButtonLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  searchContainer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
    backgroundColor: "#FFFFFF",
  },
  searchInput: {
    flex: 1,
    height: 44,
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 14,
    color: "#111827",
  },
  filterToggle: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#16A34A",
    borderRadius: 12,
    justifyContent: "center",
  },
  filterToggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  filterPanel: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    maxHeight: 300,
  },
  filterGroup: {
    marginBottom: 12,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#F3F4F6",
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  filterChipActive: {
    backgroundColor: "#16A34A20",
    borderColor: "#16A34A",
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#6B7280",
  },
  filterChipTextActive: {
    color: "#16A34A",
    fontWeight: "600",
  },
  resetButton: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  resetButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  bulkActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
    backgroundColor: "#FFFBEB",
    borderBottomWidth: 1,
    borderBottomColor: "#FDE68A",
  },
  bulkActionButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  bulkActionPrimary: {
    backgroundColor: "#16A34A",
    borderColor: "#16A34A",
  },
  bulkActionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    textTransform: "uppercase",
  },
  bulkActionTextPrimary: {
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
    textTransform: "uppercase",
  },
  listContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 14,
    color: "#6B7280",
  },
  employeeCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    position: "relative",
  },
  employeeCardSelected: {
    borderColor: "#16A34A",
    borderWidth: 2,
    backgroundColor: "#F0FDF4",
  },
  selectionIndicator: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 24,
    height: 24,
    backgroundColor: "#16A34A",
    borderRadius: 12,
  },
  employeeHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  employeeAvatar: {
    width: 48,
    height: 48,
    backgroundColor: "#16A34A20",
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  employeeInitials: {
    fontSize: 16,
    fontWeight: "700",
    color: "#16A34A",
  },
  employeeInfo: {
    flex: 1,
  },
  employeeName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  employeeId: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  employeeDetails: {
    gap: 6,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
  },
  detailLabel: {
    fontSize: 13,
    color: "#6B7280",
    width: 90,
  },
  detailValue: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "500",
    flex: 1,
  },
  taskContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 12,
  },
  taskBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
  },
  taskText: {
    fontSize: 11,
    color: "#92400E",
    fontWeight: "600",
  },
  quickActions: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  quickActionButton: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    alignItems: "center",
  },
  quickActionText: {
    fontSize: 18,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
  },
  modalClose: {
    fontSize: 24,
    color: "#6B7280",
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalSection: {
    marginBottom: 24,
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  modalText: {
    fontSize: 14,
    color: "#374151",
    marginBottom: 6,
  },
  modalSubText: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 6,
  },
  modalErrorText: {
    fontSize: 12,
    color: "#B91C1C",
    marginBottom: 6,
  },
  modalActions: {
    gap: 12,
    marginTop: 12,
  },
  modalActionButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  modalActionText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    textAlign: "center",
  },
  notifyOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  notifyCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
  },
  notifyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  notifySubtitle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    marginBottom: 12,
  },
  notifyInput: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    textAlignVertical: "top",
    color: "#111827",
  },
  notifyActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  notifyButton: {
    flex: 1,
    backgroundColor: "#16A34A",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  notifyCancel: {
    backgroundColor: "#E5E7EB",
  },
  notifyButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
});