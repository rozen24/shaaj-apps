import { useState, useEffect, useMemo, useRef } from "react";
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View, Modal, Image, Animated, Easing, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { useAuth } from "@/hooks/useAuth";
import { fetchEmployeeOrders, reverseGeocode, shareEmployeeLocationWithPlace, updateEmployeeOrderStatus } from "@/api/client";
import type { Order, OrderStatus } from "@/types";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: "#f59e0b",
  processing: "#3b82f6",
  complete: "#10b981",
  cancelled: "#ef4444",
};

export default function EmployeeOrdersScreen() {
  const router = useRouter();
  const { tokens, profile } = useAuth();
  const token = tokens?.accessToken;

  const [items, setItems] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updating, setUpdating] = useState(false);
  const [locationSending, setLocationSending] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const detailAnim = useRef(new Animated.Value(0)).current;
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchEmployeeOrders(token);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load orders");
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const data = await fetchEmployeeOrders(token);
      setItems(data);
    } catch (err) {
      console.warn("Refresh failed:", err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  // Set up polling every 5 seconds
  useEffect(() => {
    if (!token) return;
    pollIntervalRef.current = setInterval(() => {
      load().catch(console.warn);
    }, 5000);
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [token]);

  useEffect(() => {
    if (selectedOrder) {
      detailAnim.setValue(0.9);
      Animated.timing(detailAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [selectedOrder, detailAnim]);

  function extractAssignedEmployee(notes?: string) {
    if (!notes) return null;
    const match = notes.match(/Assigned to:\s*(.+)/i);
    return match?.[1]?.trim() ?? null;
  }

  function extractAssignedQuantity(notes?: string) {
    if (!notes) return null;
    const match = notes.match(/Quantity:\s*(\d+)/i);
    return match ? Number.parseInt(match[1], 10) : null;
  }

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return items.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }
      if (!trimmed) return true;
      const searchable = `${order.orderNumber ?? ""} ${order.customerName ?? ""} ${order.notes ?? ""}`.toLowerCase();
      return searchable.includes(trimmed);
    });
  }, [items, query, statusFilter, profile]);

  const getOrderTotal = (order: Order) => {
    const assigned = extractAssignedQuantity(order.notes);
    const items = order.items ?? [];
    if (assigned !== null && items.length === 1) {
      const item = items[0];
      const product = typeof item.product === "object" ? item.product : null;
      const price = Number(product?.price ?? 0);
      return price * assigned;
    }
    return items.reduce((total, item) => {
      const product = typeof item.product === "object" ? item.product : null;
      const price = Number(product?.price ?? 0);
      const quantity = Number(item.quantity ?? 0);
      return total + price * quantity;
    }, 0);
  };

  const getStoredOrderTotal = (order: Order) => {
    const stored = Number(order.value ?? 0);
    return stored > 0 ? stored : getOrderTotal(order);
  };

  const summary = useMemo(() => {
    return items.reduce(
      (acc, order) => {
        acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
      },
      { pending: 0, processing: 0, complete: 0, cancelled: 0 }
    );
  }, [items]);

  const updateOrderStatus = async (order: Order, newStatus: OrderStatus, opts?: { openDetails?: boolean }) => {
    if (!token) return;
    const openDetails = opts?.openDetails ?? false;
    setUpdating(true);
    const prevItems = items;
    const prevSelected = selectedOrder;
    // Optimistically update UI; only set selectedOrder (open modal) when requested
    setItems((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: newStatus } : o)));
    if (openDetails) {
      setSelectedOrder((s) => (s && s.id === order.id ? { ...s, status: newStatus } : s));
    }
    try {
      if (newStatus === "complete") {
        await sendLocation();
      }
      const updated = await updateEmployeeOrderStatus(
        token,
        order.id,
        newStatus,
        newStatus === "complete" ? { value: Number(order.value ?? getStoredOrderTotal(order)) } : undefined
      );
      setItems((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      if (openDetails) setSelectedOrder(updated);
      Alert.alert(
        "Success",
        newStatus === "complete" ? "Location sent and order marked completed" : `Order updated to ${newStatus}`,
        [{ text: "OK" }]
      );
    } catch (err) {
      // Revert optimistic update on failure
      setItems(prevItems);
      if (openDetails) setSelectedOrder(prevSelected ?? null);
      Alert.alert("Update failed", err instanceof Error ? err.message : "Unable to update order");
    } finally {
      setUpdating(false);
    }
  };

  const cycleStatus = async (order: Order) => {
    if (order.status === "processing") {
      await updateOrderStatus(order, "complete", { openDetails: false });
    }
  };

  const sendLocation = async (): Promise<string | null> => {
    if (!token || !profile?.id) {
      return null;
    }

    setLocationSending(true);
    setLocationStatus("Requesting GPS…");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationStatus("Location permission denied.");
        return null;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      setLocationStatus("Determining location name…");
      const placeName = await reverseGeocode(lat, lng);

      await shareEmployeeLocationWithPlace(profile.id, token, {
        lat,
        lng,
        accuracy: position.coords.accuracy ?? undefined,
        speed: position.coords.speed ?? undefined,
        heading: position.coords.heading ?? undefined,
        placeName: placeName || undefined,
      });

      setLocationStatus(placeName ? `Location sent: ${placeName}` : "Location sent.");
      return placeName ?? null;
    } catch (err) {
      setLocationStatus(err instanceof Error ? err.message : "Unable to send location");
      throw err;
    } finally {
      setLocationSending(false);
    }
  };

  const firstProductImage = useMemo(() => {
    if (!selectedOrder?.items?.[0]) return null;
    const item = selectedOrder.items[0];
    if (typeof item.product === "object" && item.product?.image) {
      return item.product.image;
    }
    return null;
  }, [selectedOrder]);

  return (
    <LinearGradient colors={["#f0f4ff", "#ffe8f0", "#f0fff5"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>Employee</Text>
              <Text style={styles.title}>Your Orders</Text>
              <Text style={styles.subtitle}>Manage assigned orders</Text>
            </View>
            <Pressable onPress={() => router.back()} style={styles.backButton}>
              <Text style={styles.backButtonLabel}>Back</Text>
            </Pressable>
          </View>

          {/* Status Summary */}
          <View style={styles.summaryRow}>
            {Object.entries(summary).map(([status, count]) => (
              <View key={status} style={styles.summaryCard}>
                <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[status as OrderStatus] }]} />
                <Text style={styles.summaryLabel}>{status}</Text>
                <Text style={styles.summaryCount}>{count}</Text>
              </View>
            ))}
          </View>

          {/* Search */}
          <View style={styles.searchArea}>
            <MaterialCommunityIcons name="magnify" size={20} color="#9ca3af" style={{ position: "absolute", left: 12, top: 12, zIndex: 1 }} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search orders..."
              style={styles.searchInput}
              placeholderTextColor="#9ca3af"
            />
          </View>

          {/* Filter */}
          <View style={styles.filterRow}>
            {(["all", "pending", "processing", "complete"] as const).map((status) => (
              <Pressable
                key={status}
                style={[styles.filterTab, statusFilter === status && styles.filterTabActive]}
                onPress={() => setStatusFilter(status as any)}
              >
                <Text style={[styles.filterLabel, statusFilter === status && styles.filterLabelActive]}>{status}</Text>
              </Pressable>
            ))}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {/* Order List */}
          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <Pressable style={styles.card} onPress={() => setSelectedOrder(item)}>
                {(() => {
                  const firstItem = item.items?.[0];
                  const productLabel =
                    typeof firstItem?.product === "string"
                      ? firstItem.product
                      : firstItem?.product?.name ?? firstItem?.product?.code ?? "Product";

                  return (
                <LinearGradient colors={["#ffffff", "#fafbff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cardInner}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.orderNumber}>{item.orderNumber || `Order ${item.id}`}</Text>
                      <Text style={styles.customerName}>{item.customerName || "Customer"}</Text>
                      <Text style={styles.productLabel}>{productLabel}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status] + "20" }]}>
                      <View style={[styles.statusBadgeDot, { backgroundColor: STATUS_COLORS[item.status] }]} />
                      <Text style={[styles.statusBadgeText, { color: STATUS_COLORS[item.status] }]}>{item.status.toUpperCase()}</Text>
                    </View>
                  </View>

                  <View style={styles.valueRow}>
                    <Text style={styles.valueLabel}>Order Value</Text>
                    <Text style={styles.valueAmount}>৳{getStoredOrderTotal(item).toFixed(2)}</Text>
                  </View>

                  {item.channel && <Text style={styles.channelLabel}>Channel: {item.channel.toUpperCase()}</Text>}

                  {item.notes && <Text style={styles.notesText}>{item.notes}</Text>}

                  <Pressable
                    style={[styles.actionButton, (item.status === "complete" || item.status === "cancelled") && styles.actionButtonDisabled]}
                    onPress={() => cycleStatus(item)}
                    disabled={item.status !== "processing"}
                  >
                    <MaterialCommunityIcons name={item.status === "complete" ? "check-circle" : "check-circle"} size={18} color="#fff" />
                    <Text style={styles.actionButtonText}>{item.status === "processing" ? "Mark Complete" : item.status === "complete" ? "Completed" : "Pending"}</Text>
                  </Pressable>
                </LinearGradient>
                  );
                })()}
              </Pressable>
            )}
            contentContainerStyle={styles.listContainer}
            scrollEnabled={true}
            refreshControl={<RefreshControl refreshing={refreshing || loading} onRefresh={onRefresh} />}
            ListEmptyComponent={
              !loading && !error ? <Text style={styles.emptyText}>{items.length === 0 ? "No orders assigned yet" : "No orders match filters"}</Text> : undefined
            }
          />
        </View>

        {/* Detail Modal */}
        <Modal transparent visible={selectedOrder !== null} animationType="fade" onRequestClose={() => setSelectedOrder(null)}>
          <View style={styles.modalBackdrop}>
            <Pressable style={styles.modalBackdrop} onPress={() => setSelectedOrder(null)} />
            {selectedOrder && (
              <Animated.View style={[styles.modalCard, { transform: [{ scale: detailAnim }] }]}>
                <LinearGradient colors={["#f9f3ff", "#f3f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modalInner}>
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={styles.modalTitle}>Order Details</Text>
                      <Text style={styles.modalSubtitle}>{selectedOrder.orderNumber || selectedOrder.id}</Text>
                    </View>
                    <Pressable onPress={() => setSelectedOrder(null)}>
                      <MaterialCommunityIcons name="close" size={24} color="#111827" />
                    </Pressable>
                  </View>

                  {firstProductImage && <Image source={{ uri: firstProductImage }} style={styles.detailProductImage} resizeMode="cover" />}

                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Customer</Text>
                    <Text style={styles.detailValue}>{selectedOrder.customerName || "N/A"}</Text>
                  </View>

                  {selectedOrder.items?.map((item, index) => (
                    <View key={index} style={styles.detailSection}>
                      {(() => {
                        const assigned = extractAssignedQuantity(selectedOrder.notes);
                        const quantity = assigned !== null && (selectedOrder.items?.length ?? 0) === 1 ? assigned : Number(item.quantity ?? 0);
                        const price = Number(typeof item.product === "object" ? item.product?.price ?? 0 : 0);
                        const lineTotal = Number(selectedOrder.value ?? 0) > 0 ? Number(selectedOrder.value ?? 0) : price * quantity;
                        return (
                          <>
                            <Text style={styles.detailLabel}>{typeof item.product === "string" ? item.product : item.product?.name ?? "Product"}</Text>
                            <Text style={styles.detailValue}>Quantity: {quantity}</Text>
                            <Text style={styles.detailValuePrice}>Order Value: ৳{lineTotal.toFixed(2)}</Text>
                          </>
                        );
                      })()}
                    </View>
                  ))}

                  

                  {selectedOrder.channel && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Channel</Text>
                      <Text style={styles.detailValue}>{selectedOrder.channel.toUpperCase()}</Text>
                    </View>
                  )}

                  {selectedOrder.notes && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Notes</Text>
                      <Text style={styles.detailValue}>{selectedOrder.notes}</Text>
                    </View>
                  )}

                  

                  <View style={styles.modalFooter}>
                    {selectedOrder.status === "processing" ? (
                      <Pressable
                        style={[styles.modalButton, (updating || locationSending) && styles.modalButtonDisabled]}
                        onPress={() => updateOrderStatus(selectedOrder, "complete", { openDetails: true })}
                        disabled={updating || locationSending}
                      >
                        {updating || locationSending ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>Mark Complete</Text>}
                      </Pressable>
                    ) : (
                      <View style={[styles.modalButton, styles.completedBadge]}>
                        <Text style={styles.modalButtonText}>Completed</Text>
                      </View>
                    )}
                    <Pressable style={styles.modalCancelButton} onPress={() => setSelectedOrder(null)}>
                      <Text style={styles.modalCancelButtonText}>Close</Text>
                    </Pressable>
                  </View>
                  {locationStatus ? <Text style={styles.locationStatusText}>{locationStatus}</Text> : null}
                </LinearGradient>
              </Animated.View>
            )}
          </View>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safeArea: { flex: 1 },
  container: { flex: 1, backgroundColor: "transparent" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingHorizontal: 20, paddingTop: 20, gap: 12 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#6b7280", fontSize: 12, fontWeight: "600" },
  title: { fontSize: 28, fontWeight: "800", color: "#111827", marginTop: 6 },
  subtitle: { color: "#6b7280", marginTop: 4, fontSize: 14 },
  backButton: { borderWidth: 1, borderColor: "#d1d5db", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12 },
  backButtonLabel: { color: "#111827", fontWeight: "700", fontSize: 12 },
  summaryRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginBottom: 16 },
  summaryCard: { flex: 1, backgroundColor: "#ffffff", borderRadius: 14, padding: 12, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  summaryLabel: { fontSize: 10, color: "#6b7280", fontWeight: "600", textTransform: "capitalize" },
  summaryCount: { fontSize: 18, fontWeight: "800", color: "#111827", marginTop: 2 },
  searchArea: { paddingHorizontal: 20, marginBottom: 12, position: "relative" },
  searchInput: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(107, 114, 128, 0.2)", borderRadius: 12, paddingLeft: 40, paddingRight: 12, paddingVertical: 10, color: "#111827", fontSize: 14 },
  filterRow: { flexDirection: "row", paddingHorizontal: 20, marginBottom: 16, gap: 8 },
  filterTab: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: "#ffffff", borderWidth: 1.5, borderColor: "rgba(0, 0, 0, 0.1)" },
  filterTabActive: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" },
  filterLabel: { fontSize: 11, color: "#6b7280", fontWeight: "600", textTransform: "capitalize" },
  filterLabelActive: { color: "#fff" },
  error: { color: "#dc2626", paddingHorizontal: 20, marginBottom: 12, fontSize: 13 },
  listContainer: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  card: { borderRadius: 16, overflow: "hidden" },
  cardInner: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(0, 0, 0, 0.05)", gap: 10, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 3 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  cardInfo: { flex: 1 },
  orderNumber: { fontSize: 14, fontWeight: "700", color: "#111827" },
  customerName: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  productLabel: { fontSize: 12, color: "#8b5cf6", fontWeight: "600", marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 4 },
  statusBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  valueRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1, borderTopColor: "rgba(0, 0, 0, 0.05)" },
  valueLabel: { fontSize: 12, color: "#6b7280", fontWeight: "600" },
  valueAmount: { fontSize: 14, fontWeight: "800", color: "#10b981" },
  channelLabel: { fontSize: 11, color: "#8b5cf6", fontWeight: "600" },
  notesText: { fontSize: 12, color: "#6b7280", lineHeight: 16 },
  actionButton: { backgroundColor: "#7c3aed", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 10, marginTop: 8 },
  actionButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  actionButtonDisabled: { backgroundColor: "#d1d5db" },
  emptyText: { textAlign: "center", color: "#9ca3af", marginTop: 60, fontSize: 16 },
  modalBackdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0, 0, 0, 0.4)", justifyContent: "center", alignItems: "center" },
  modalCard: { width: "85%", maxWidth: 360, borderRadius: 20, overflow: "hidden" },
  modalInner: { padding: 18, gap: 12 },
  modalHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  modalTitle: { fontSize: 20, fontWeight: "800", color: "#111827" },
  modalSubtitle: { color: "#6b7280", marginTop: 2, fontSize: 13 },
  detailProductImage: { width: "100%", height: 180, borderRadius: 12, marginBottom: 12 },
  detailSection: { marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)" },
  detailLabel: { fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8, color: "#6b7280", fontWeight: "600", marginBottom: 4 },
  detailValue: { fontSize: 14, fontWeight: "600", color: "#111827" },
  detailValuePrice: { fontSize: 16, fontWeight: "800", color: "#10b981" },
  statusGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statusOption: { flex: 1, minWidth: "45%", paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: "rgba(0, 0, 0, 0.1)", backgroundColor: "#ffffff", alignItems: "center" },
  statusOptionActive: { borderColor: "transparent" },
  statusOptionText: { fontSize: 11, fontWeight: "700", color: "#111827", textTransform: "capitalize" },
  statusOptionTextActive: { color: "#fff" },
  modalFooter: { flexDirection: "row", gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.05)" },
  modalButton: { flex: 1, backgroundColor: "#7c3aed", paddingVertical: 11, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 },
  completedBadge: { backgroundColor: "#10b981" },
  modalButtonText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  modalButtonDisabled: { opacity: 0.6 },
  modalCancelButton: { flex: 1, borderWidth: 1.5, borderColor: "rgba(0, 0, 0, 0.1)", paddingVertical: 11, borderRadius: 10, alignItems: "center" },
  modalCancelButtonText: { color: "#111827", fontWeight: "700", fontSize: 13 },
  locationStatusText: { color: "#6b7280", fontSize: 12, marginTop: 4 },
});
