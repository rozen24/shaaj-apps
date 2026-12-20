import { useEffect, useMemo, useState, useRef } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
  TextInput,
  Animated,
  Easing,
  Image,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  fetchOrders,
  createOrder,
  assignOrder,
  deleteOrder,
  fetchProducts,
  fetchAdminClients,
  fetchAdminEmployees,
  fetchAdminNotifications,
  API_BASE_URL,
} from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import type { Order, OrderStatus, Product, Employee, Notification } from "@/types";
import { CalendarPicker } from "@/components/CalendarPicker";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: "#f59e0b",
  processing: "#3b82f6",
  complete: "#10b981",
  cancelled: "#ef4444",
};

function extractAssignmentDetails(notes?: string) {
  const employeeMatch = notes?.match(/Assigned to:\s*(.+)/i);
  const quantityMatch = notes?.match(/Quantity:\s*(\d+)/i);
  const dateMatch = notes?.match(/Delivery Date:\s*(.+)/i);

  return {
    employeeName: employeeMatch?.[1]?.trim() ?? "",
    quantity: quantityMatch?.[1]?.trim() ?? "1",
    deliveryDate: dateMatch?.[1]?.trim() ?? "",
  };
}

function extractAssignedQuantity(notes?: string) {
  if (!notes) return null;
  const m = notes.match(/Quantity:\s*(\d+)/i);
  return m ? Number.parseInt(m[1], 10) : null;
}

function getOrderTotal(order: Order) {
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
}

function resolveProductImageUri(image?: string | null) {
  if (!image) return null;
  const trimmed = image.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${API_BASE_URL}${trimmed}`;
  return `${API_BASE_URL}/${trimmed.replace(/^\/+/, "")}`;
}

export default function AdminOrdersScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [items, setItems] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [updateOrder, setUpdateOrder] = useState<Order | null>(null);
  const [updateEmployeeId, setUpdateEmployeeId] = useState("");
  const [updateQuantity, setUpdateQuantity] = useState("1");
  const [updateDeliveryDate, setUpdateDeliveryDate] = useState("");
  const [showUpdateCalendar, setShowUpdateCalendar] = useState(false);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingSubmit, setCreatingSubmit] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [finishedOrder, setFinishedOrder] = useState<Order | null>(null);
  const [finishedNotification, setFinishedNotification] = useState<Notification | null>(null);
  const [finishedLoading, setFinishedLoading] = useState(false);
  const [cancelingOrderId, setCancelingOrderId] = useState<string | null>(null);

  const detailAnim = useRef(new Animated.Value(0)).current;
  const updateAnim = useRef(new Animated.Value(0)).current;
  const createAnim = useRef(new Animated.Value(0)).current;
  const pollIntervalRef = useRef<ReturnType<typeof window.setInterval> | null>(null);

  const [clients, setClients] = useState<any[]>([]);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showClientPicker, setShowClientPicker] = useState(false);
  const [createForm, setCreateForm] = useState({
    orderNumber: `ADM-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    clientId: "",
    productId: "",
    channel: "phone" as const,
    notes: "",
  });

  const selectedProductName = products.find((p) => p.id === createForm.productId)?.name ?? "";
  const selectedClientName = clients.find((c) => String(c.id) === String(createForm.clientId))?.name ?? "";

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrders(token);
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
      const data = await fetchOrders(token);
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
    if (!createOpen || !token) return;
    let cancelled = false;
    setLoadingOptions(true);
    Promise.all([fetchProducts(token), fetchAdminClients(token)])
      .then(([productData, clientData]) => {
        if (!cancelled) {
          setProducts(productData);
          setClients(clientData);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCreateError("Failed to load options");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, token]);

  useEffect(() => {
    if (!updateOrder || !token) return;
    let cancelled = false;
    setLoadingOptions(true);
    fetchAdminEmployees(token)
      .then((employeeData) => {
        if (!cancelled) {
          setEmployees(employeeData.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCreateError("Failed to load employees");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [updateOrder, token]);

  useEffect(() => {
    if (detailOrder) {
      detailAnim.setValue(0.9);
      Animated.timing(detailAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [detailOrder, detailAnim]);

  const openFinishedForOrder = async (order: Order) => {
    if (!token) return;
    setFinishedOrder(order);
    setFinishedLoading(true);
    try {
      const resp = await fetchAdminNotifications(token, 100);
      const match = (resp.items || []).filter((n) => n.orderId === order.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null;
      setFinishedNotification(match);
    } catch (err) {
      console.warn("Failed to load notifications:", err);
      setFinishedNotification(null);
    } finally {
      setFinishedLoading(false);
    }
  };

  useEffect(() => {
    if (updateOrder) {
      updateAnim.setValue(0.9);
      Animated.timing(updateAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      const assignment = extractAssignmentDetails(updateOrder.notes);
      setUpdateQuantity(assignment.quantity || String(updateOrder.items?.[0]?.quantity ?? 1));
      setUpdateDeliveryDate(assignment.deliveryDate);
      setShowUpdateCalendar(false);
      setUpdateEmployeeId("");
    }
  }, [updateOrder, updateAnim]);

  useEffect(() => {
    if (!updateOrder || employees.length === 0) return;
    const assignment = extractAssignmentDetails(updateOrder.notes);
    const matchedEmployee = employees.find((employee) => employee.fullName.trim().toLowerCase() === assignment.employeeName.trim().toLowerCase());
    if (matchedEmployee) {
      setUpdateEmployeeId(String(matchedEmployee.id));
    }
  }, [employees, updateOrder]);

  useEffect(() => {
    if (createOpen) {
      createAnim.setValue(0.9);
      Animated.timing(createAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [createOpen, createAnim]);

  const saveOrderUpdate = async () => {
    if (!token || !updateOrder) return;
    if (!updateEmployeeId) {
      Alert.alert("Update failed", "Please select an employee");
      return;
    }

    const quantity = Number.parseInt(updateQuantity, 10);
    if (!Number.isFinite(quantity) || quantity < 1) {
      Alert.alert("Update failed", "Please enter a valid quantity");
      return;
    }

    if (!updateDeliveryDate.trim()) {
      Alert.alert("Update failed", "Please set a delivery date");
      return;
    }

    setSavingUpdate(true);
    try {
      const updated = await assignOrder(token, updateOrder.id, {
        employeeId: updateEmployeeId,
        quantity,
        deliveryDate: updateDeliveryDate,
      });
      setItems((prev) => prev.map((o) => (o.id === updateOrder.id ? updated : o)));
      if (detailOrder?.id === updateOrder.id) {
        setDetailOrder(updated);
      }
      setUpdateOrder(null);
      Alert.alert("Success", "Order updated and assigned");
    } catch (err) {
      Alert.alert("Update failed", err instanceof Error ? err.message : "Unable to update");
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleCancelOrder = (order: Order) => {
    if (!token || cancelingOrderId) return;
    setCancelingOrderId(order.id);
    (async () => {
      try {
        await deleteOrder(token, order.id);
        setItems((prev) => prev.filter((o) => o.id !== order.id));
        if (detailOrder?.id === order.id) {
          setDetailOrder(null);
        }
        if (updateOrder?.id === order.id) {
          setUpdateOrder(null);
        }
        await load();
        Alert.alert("Success", "Order canceled and deleted.");
      } catch (err) {
        Alert.alert("Cancel failed", err instanceof Error ? err.message : "Unable to cancel order");
      } finally {
        setCancelingOrderId(null);
      }
    })();
  };

  const handleCreateOrder = async () => {
    if (!token) return;
    if (!createForm.clientId || !createForm.productId) {
      setCreateError("Please fill all required fields");
      return;
    }
    // default quantity to 1 (quantity field removed from UI)
    const quantity = 1;

    setCreatingSubmit(true);
    setCreateError(null);
    try {
      const selectedProduct = products.find((p) => p.id === createForm.productId);
      const numericValue = Number(selectedProduct?.price ?? 0) * quantity;
      if (!numericValue || numericValue <= 0) {
        setCreateError("Selected product must have a valid price");
        setCreatingSubmit(false);
        return;
      }
      const client = clients.find((c) => String(c.id) === String(createForm.clientId));
      const order = await createOrder(token, {
        orderNumber: createForm.orderNumber,
        customerName: client?.name ?? "Customer",
        value: numericValue,
        status: "pending",
        channel: createForm.channel,
        items: [{ product: createForm.productId, quantity }],
        notes: createForm.notes || undefined,
      });
      setItems((prev) => [order, ...prev]);
      Alert.alert("Success", "Order created");
      setCreateOpen(false);
      setCreateForm({
        orderNumber: `ADM-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        clientId: "",
        productId: "",
        channel: "phone",
        notes: "",
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to create order");
    } finally {
      setCreatingSubmit(false);
    }
  };

  const firstProductImage = useMemo(() => {
    if (!detailOrder?.items?.[0]) return null;
    const item = detailOrder.items[0];
    if (typeof item.product === "object" && item.product?.image) {
      return resolveProductImageUri(item.product.image);
    }
    return null;
  }, [detailOrder]);

  const statusSummary = useMemo(() => {
    return {
      pending: items.filter((o) => o.status === "pending").length,
      processing: items.filter((o) => o.status === "processing").length,
      complete: items.filter((o) => o.status === "complete").length,
      cancelled: items.filter((o) => o.status === "cancelled").length,
    };
  }, [items]);

  const assignedOrders = useMemo(() => {
    return items.filter((order) => Boolean(extractAssignmentDetails(order.notes).employeeName));
  }, [items]);

  return (
    <LinearGradient colors={["#d9f4ee", "#e6eefb", "#f1e8fb"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={refreshing || loading} onRefresh={onRefresh} />}>
          <View style={styles.header}>
            <Pressable onPress={() => router.push("/(admin)")} style={styles.backButton}>
              <Text style={styles.backButtonLabel}>Back</Text>
            </Pressable>
            <View>
              <Text style={styles.eyebrow}>Admin</Text>
              <Text style={styles.title}>Orders</Text>
              <Text style={styles.subtitle}>Manage and track order pipeline</Text>
            </View>
            <Pressable style={styles.createButton} onPress={() => setCreateOpen(true)}>
              <MaterialCommunityIcons name="plus" size={20} color="#fff" />
              <Text style={styles.createButtonLabel}>Create</Text>
            </Pressable>
          </View>

          <View style={styles.summaryRow}>
            {Object.entries(statusSummary).map(([status, count]) => (
              <View key={status} style={styles.summaryCard}>
                <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[status as OrderStatus] }]} />
                <Text style={styles.summaryLabel}>{status}</Text>
                <Text style={styles.summaryCount}>{count}</Text>
              </View>
            ))}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {items.map((order) => {
            const firstItem = order.items?.[0];
            const productLabel = typeof firstItem?.product === "string" ? firstItem.product : firstItem?.product?.name ?? firstItem?.product?.code ?? "Product";
            const productImage = typeof firstItem?.product === "object" ? resolveProductImageUri(firstItem?.product?.image) : null;
            const productPrice = typeof firstItem?.product === "object" ? firstItem?.product?.price : null;
            const productStock = typeof firstItem?.product === "object" ? firstItem?.product?.stock : null;

            return (
              <View key={order.id} style={styles.card}>
                <LinearGradient colors={["#ffffff", "#fafbff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cardInner}>
                  <View style={styles.cardContent}>
                    {productImage && <Image source={{ uri: productImage }} style={styles.productImage} resizeMode="cover" />}
                    <View style={styles.cardInfo}>
                      <Text style={styles.orderNumber}>{order.orderNumber || `Order ${order.id}`}</Text>
                      <Text style={styles.customerName}>{order.customerName || "Customer"}</Text>
                      <Text style={styles.productLabel}>{productLabel}</Text>
                      {productPrice !== null && productPrice !== undefined && <Text style={styles.productMeta}>Price: ৳{Number(productPrice).toFixed(2)}</Text>}
                      {productStock !== null && productStock !== undefined && <Text style={styles.productMeta}>Stock: {productStock}</Text>}
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[order.status] + "20" }]}>
                      <View style={[styles.statusBadgeDot, { backgroundColor: STATUS_COLORS[order.status] }]} />
                      <Text style={[styles.statusBadgeText, { color: STATUS_COLORS[order.status] }]}>{order.status.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.cardActions}>
                    <Pressable style={styles.actionButton} onPress={() => setDetailOrder(order)}>
                      <MaterialCommunityIcons name="eye-outline" size={16} color="#3b82f6" />
                      <Text style={[styles.actionButtonText, { color: "#3b82f6" }]}>View</Text>
                    </Pressable>
                    {order.status === "complete" ? (
                      <Pressable style={styles.actionButton} onPress={() => openFinishedForOrder(order)}>
                        <MaterialCommunityIcons name="check-circle-outline" size={16} color="#10b981" />
                        <Text style={[styles.actionButtonText, { color: "#10b981" }]}>Finished</Text>
                      </Pressable>
                    ) : (
                      <Pressable style={styles.actionButton} onPress={() => { setDetailOrder(null); setUpdateOrder(order); }}>
                        <MaterialCommunityIcons name="pencil-outline" size={16} color="#8b5cf6" />
                        <Text style={[styles.actionButtonText, { color: "#8b5cf6" }]}>Update Order</Text>
                      </Pressable>
                    )}
                    {order.status !== "complete" ? (
                      <Pressable
                        style={[styles.actionButton, cancelingOrderId === order.id && styles.actionButtonDisabled]}
                        onPress={() => handleCancelOrder(order)}
                        disabled={cancelingOrderId === order.id}
                      >
                        {cancelingOrderId === order.id ? (
                          <ActivityIndicator size="small" color="#ef4444" />
                        ) : (
                          <MaterialCommunityIcons name="cancel" size={16} color="#ef4444" />
                        )}
                        <Text style={[styles.actionButtonText, { color: "#ef4444" }]}>Cancel</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </LinearGradient>
            </View>
            );
          })}

          {items.length === 0 && !loading && <Text style={styles.emptyText}>No orders yet</Text>}
        </ScrollView>

        <Modal transparent visible={detailOrder !== null} animationType="fade" onRequestClose={() => setDetailOrder(null)}>
          <View style={styles.modalBackdrop}>
            <Pressable style={styles.modalBackdrop} onPress={() => setDetailOrder(null)} />
            {detailOrder && (
              <Animated.View style={[styles.modalCard, { transform: [{ scale: detailAnim }] }]}>
                <LinearGradient colors={["#f9f3ff", "#f3f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modalInner}>
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={styles.modalTitle}>Order Details</Text>
                      <Text style={styles.modalSubtitle}>{detailOrder.orderNumber || detailOrder.id}</Text>
                    </View>
                    <Pressable onPress={() => setDetailOrder(null)}>
                      <MaterialCommunityIcons name="close" size={24} color="#111827" />
                    </Pressable>
                  </View>
                  {firstProductImage && <Image source={{ uri: firstProductImage }} style={styles.detailProductImage} resizeMode="cover" />}
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Customer</Text>
                    <Text style={styles.detailValue}>{detailOrder.customerName || "N/A"}</Text>
                  </View>
                  {detailOrder.items?.map((item, index) => (
                    <View key={index} style={styles.detailSection}>
                      {(() => {
                        const assigned = extractAssignedQuantity(detailOrder.notes);
                        const quantity = assigned !== null && (detailOrder.items?.length ?? 0) === 1 ? assigned : Number(item.quantity ?? 0);
                        const price = Number(typeof item.product === "object" ? item.product?.price ?? 0 : 0);
                        const lineTotal = Number(detailOrder.value ?? 0) > 0 ? Number(detailOrder.value ?? 0) : price * quantity;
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
                  
                  {detailOrder.channel && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Channel</Text>
                      <Text style={styles.detailValue}>{detailOrder.channel.toUpperCase()}</Text>
                    </View>
                  )}
                  {detailOrder.notes && (
                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Notes</Text>
                      <Text style={styles.detailValue}>{detailOrder.notes}</Text>
                    </View>
                  )}
                  
                </LinearGradient>
              </Animated.View>
            )}
          </View>
        </Modal>

        <Modal transparent visible={finishedOrder !== null} animationType="fade" onRequestClose={() => setFinishedOrder(null)}>
          <View style={styles.modalBackdrop}>
            <Pressable style={styles.modalBackdrop} onPress={() => setFinishedOrder(null)} />
            {finishedOrder && (
              <Animated.View style={[styles.modalCard, { transform: [{ scale: detailAnim }] }]}>
                <LinearGradient colors={["#f9fff9", "#f3f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modalInner}>
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={styles.modalTitle}>Finished</Text>
                      <Text style={styles.modalSubtitle}>{finishedOrder.orderNumber || finishedOrder.id}</Text>
                    </View>
                    <Pressable onPress={() => setFinishedOrder(null)}>
                      <MaterialCommunityIcons name="close" size={24} color="#111827" />
                    </Pressable>
                  </View>
                  {finishedLoading ? (
                    <ActivityIndicator />
                  ) : (
                    <>
                      <View style={styles.detailSection}>
                        <Text style={styles.detailLabel}>Completed by</Text>
                        <Text style={styles.detailValue}>{(finishedNotification?.metadata as any)?.employeeName ?? finishedNotification?.title ?? "N/A"}</Text>
                      </View>
                      <View style={styles.detailSection}>
                        <Text style={styles.detailLabel}>Completed date</Text>
                        <Text style={styles.detailValue}>{(finishedNotification?.metadata as any)?.completionTime ? new Date(String((finishedNotification?.metadata as any).completionTime)).toLocaleString() : finishedNotification?.createdAt ? new Date(finishedNotification.createdAt).toLocaleString() : "N/A"}</Text>
                      </View>
                      <View style={styles.detailSection}>
                        <Text style={styles.detailLabel}>Location</Text>
                        <Text style={styles.detailValue}>{(finishedNotification?.metadata as any)?.locationName ?? finishedNotification?.location?.placeName ?? "N/A"}</Text>
                      </View>
                    </>
                  )}
                </LinearGradient>
              </Animated.View>
            )}
          </View>
        </Modal>

        <Modal transparent visible={updateOrder !== null} animationType="fade" onRequestClose={() => setUpdateOrder(null)}>
          <View style={styles.modalBackdrop}>
            <Pressable style={styles.modalBackdrop} onPress={() => setUpdateOrder(null)} />
            {updateOrder && (
              <Animated.View style={[styles.modalCard, { transform: [{ scale: updateAnim }] }]}>
                <LinearGradient colors={["#ecfff6", "#f2fff9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modalInner}>
                  <View style={styles.modalHeader}>
                    <View>
                      <Text style={styles.modalTitle}>Update Order</Text>
                      <Text style={styles.modalSubtitle}>{updateOrder.orderNumber || updateOrder.id}</Text>
                    </View>
                    <Pressable onPress={() => setUpdateOrder(null)}>
                      <MaterialCommunityIcons name="close" size={24} color="#111827" />
                    </Pressable>
                  </View>
                  <Text style={styles.formLabel}>Assign Employee</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.productSelectRow}>
                    {loadingOptions ? (
                      <ActivityIndicator color="#8b5cf6" style={{ marginRight: 16 }} />
                    ) : (
                      employees.map((emp) => (
                        <Pressable key={String(emp.id)} style={[styles.productSelectItem, updateEmployeeId === String(emp.id) && styles.productSelectItemActive]} onPress={() => setUpdateEmployeeId(String(emp.id))}>
                          <Text style={[styles.productSelectItemText, updateEmployeeId === String(emp.id) && styles.productSelectItemTextActive]} numberOfLines={1}>
                            {emp.fullName}
                          </Text>
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                  <Text style={styles.formLabel}>QTY</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="1"
                    placeholderTextColor="#9ca3af"
                    value={updateQuantity}
                    onChangeText={(value) => {
                      const digitsOnly = value.replace(/[^0-9]/g, "");
                      setUpdateQuantity(digitsOnly);
                    }}
                    keyboardType="numeric"
                  />
                  <Text style={styles.formLabel}>Set Date</Text>
                  <Pressable style={styles.dateTrigger} onPress={() => setShowUpdateCalendar((prev) => !prev)}>
                    <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#7c3aed" />
                    <Text style={styles.dateTriggerText}>{updateDeliveryDate || "Select delivery date"}</Text>
                  </Pressable>
                  {showUpdateCalendar ? (
                    <View style={styles.calendarWrap}>
                      <CalendarPicker
                        initialDate={updateDeliveryDate || undefined}
                        onSelect={(dateStr) => {
                          setUpdateDeliveryDate(dateStr);
                          setShowUpdateCalendar(false);
                        }}
                      />
                    </View>
                  ) : null}
                  <View style={styles.modalFooter}>
                    <Pressable style={styles.modalCancelButton} onPress={() => setUpdateOrder(null)}>
                      <Text style={styles.modalCancelButtonText}>Cancel</Text>
                    </Pressable>
                    <Pressable style={[styles.modalButton, savingUpdate && styles.modalButtonDisabled]} onPress={saveOrderUpdate} disabled={savingUpdate}>
                      {savingUpdate ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>Save Changes</Text>}
                    </Pressable>
                  </View>
                </LinearGradient>
              </Animated.View>
            )}
          </View>
        </Modal>

        <Modal transparent visible={createOpen} animationType="fade" onRequestClose={() => setCreateOpen(false)}>
          <View style={[styles.modalBackdrop, styles.modalBackdropFullScreen]}>
            <Pressable style={styles.modalBackdrop} onPress={() => setCreateOpen(false)} />
            {createOpen && (
              <Animated.View style={[styles.modalCardLarge, styles.modalCardLargeFullScreen, { transform: [{ scale: createAnim }] }]}>
                <LinearGradient colors={["#fef7ff", "#f7f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modalInner}>
                  <ScrollView
                    style={styles.createScrollView}
                    contentContainerStyle={styles.createScrollContent}
                    showsVerticalScrollIndicator
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <View style={styles.modalHeader}>
                      <View>
                        <Text style={styles.modalTitle}>Create Order</Text>
                        <Text style={styles.modalSubtitle}>New client order</Text>
                      </View>
                      <Pressable onPress={() => setCreateOpen(false)}>
                        <MaterialCommunityIcons name="close" size={24} color="#111827" />
                      </Pressable>
                    </View>
                    {createError && <Text style={styles.error}>{createError}</Text>}
                    <Text style={styles.formLabel}>Order Number</Text>
                    <TextInput style={styles.formInput} value={createForm.orderNumber} onChangeText={(val) => setCreateForm((p) => ({ ...p, orderNumber: val }))} placeholder="Order #" placeholderTextColor="#9ca3af" />
                    <Text style={styles.formLabel}>Product *</Text>
                    <Pressable style={styles.formInput} onPress={() => setShowProductPicker((s) => !s)}>
                      <Text style={{ color: selectedProductName ? "#111827" : "#9ca3af" }}>{selectedProductName || "Select product"}</Text>
                    </Pressable>
                    {showProductPicker && (
                      <ScrollView style={styles.dropdownList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                        {loadingOptions ? (
                          <ActivityIndicator color="#8b5cf6" style={{ margin: 12 }} />
                        ) : (
                          products.map((product) => (
                            <Pressable key={product.id} style={styles.dropdownItem} onPress={() => { setCreateForm((p) => ({ ...p, productId: product.id })); setShowProductPicker(false); }}>
                              <Text style={styles.productSelectItemText}>{product.name}</Text>
                            </Pressable>
                          ))
                        )}
                      </ScrollView>
                    )}
                    <Text style={styles.formLabel}>Client *</Text>
                    <Pressable style={styles.formInput} onPress={() => setShowClientPicker((s) => !s)}>
                      <Text style={{ color: selectedClientName ? "#111827" : "#9ca3af" }}>{selectedClientName || "Select client"}</Text>
                    </Pressable>
                    {showClientPicker && (
                      <ScrollView style={styles.dropdownList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                        {loadingOptions ? (
                          <ActivityIndicator color="#8b5cf6" style={{ margin: 12 }} />
                        ) : (
                          clients.map((client) => (
                            <Pressable key={String(client.id)} style={styles.dropdownItem} onPress={() => { setCreateForm((p) => ({ ...p, clientId: String(client.id) })); setShowClientPicker(false); }}>
                              <Text style={styles.productSelectItemText}>{client.name}</Text>
                            </Pressable>
                          ))
                        )}
                      </ScrollView>
                    )}
                    {/* Quantity removed — default to 1 */}
                    <Text style={styles.formLabel}>Channel</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {["phone", "whatsapp", "website", "email"].map((channel) => (
                        <Pressable key={channel} style={[styles.channelSelectButton, createForm.channel === channel && styles.channelSelectButtonActive]} onPress={() => setCreateForm((p) => ({ ...p, channel: channel as any }))}>
                          <Text style={[styles.channelSelectButtonText, createForm.channel === channel && styles.channelSelectButtonTextActive]}>{channel}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={styles.formLabel}>Notes</Text>
                    <TextInput style={[styles.formInput, { height: 80 }]} value={createForm.notes} onChangeText={(val) => setCreateForm((p) => ({ ...p, notes: val }))} placeholder="Add notes..." placeholderTextColor="#9ca3af" multiline numberOfLines={3} />
                    <View style={styles.modalFooter}>
                      <Pressable style={styles.modalCancelButton} onPress={() => setCreateOpen(false)}>
                        <Text style={styles.modalCancelButtonText}>Cancel</Text>
                      </Pressable>
                      <Pressable style={[styles.modalButton, creatingSubmit && styles.modalButtonDisabled]} onPress={handleCreateOrder} disabled={creatingSubmit}>
                        {creatingSubmit ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>Create Order</Text>}
                      </Pressable>
                    </View>
                  </ScrollView>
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
  container: { padding: 20, gap: 16, paddingBottom: 40 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8, gap: 12 },
  backButton: { borderWidth: 1, borderColor: "#d1d5db", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12 },
  backButtonLabel: { color: "#111827", fontWeight: "700", fontSize: 12 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#6b7280", fontSize: 12, fontWeight: "600" },
  title: { fontSize: 28, fontWeight: "800", color: "#111827", marginTop: 6 },
  subtitle: { color: "#6b7280", marginTop: 4, fontSize: 14 },
  createButton: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#7c3aed", paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12 },
  createButtonLabel: { color: "#fff", fontWeight: "700", fontSize: 13 },
  summaryRow: { flexDirection: "row", gap: 10, marginBottom: 8 },
  summaryCard: { flex: 1, backgroundColor: "#ffffff", borderRadius: 14, padding: 12, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 2 },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  summaryLabel: { fontSize: 10, color: "#6b7280", fontWeight: "600", textTransform: "capitalize" },
  summaryCount: { fontSize: 18, fontWeight: "800", color: "#111827", marginTop: 2 },
  error: { color: "#dc2626", fontSize: 14, marginBottom: 12, fontWeight: "600" },
  card: { borderRadius: 16, overflow: "hidden", marginBottom: 12 },
  cardInner: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(0, 0, 0, 0.05)", gap: 12, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 3 },
  cardContent: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  productImage: { width: 60, height: 60, borderRadius: 12, backgroundColor: "#f3f4f6" },
  cardInfo: { flex: 1 },
  orderNumber: { fontSize: 14, fontWeight: "700", color: "#111827" },
  customerName: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  productLabel: { fontSize: 12, color: "#8b5cf6", fontWeight: "600", marginTop: 2 },
  productMeta: { fontSize: 12, color: "#111827", fontWeight: "600", marginTop: 2 },
  orderValue: { fontSize: 13, fontWeight: "700", color: "#10b981", marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 4 },
  statusBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  cardActions: { flexDirection: "row", gap: 8, justifyContent: "space-between" },
  actionButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: "rgba(0,0,0,0.1)" },
  actionButtonText: { fontSize: 11, fontWeight: "700" },
  actionButtonDisabled: { opacity: 0.5 },
  emptyText: { textAlign: "center", color: "#9ca3af", marginTop: 40, fontSize: 16 },
  modalBackdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0, 0, 0, 0.4)", justifyContent: "center", alignItems: "center" },
  modalBackdropFullScreen: { justifyContent: "flex-start", alignItems: "stretch" },
  modalCard: { width: "85%", maxWidth: 360, borderRadius: 20, overflow: "hidden" },
  modalCardLarge: { width: "90%", maxHeight: "85%", borderRadius: 20, overflow: "hidden" },
  modalCardLargeFullScreen: { width: "100%", height: "100%", maxHeight: "100%", borderRadius: 0 },
  modalInner: { flex: 1, padding: 18, gap: 12 },
  createScrollView: { flex: 1 },
  createScrollContent: { gap: 12, paddingBottom: 12 },
  modalHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  modalTitle: { fontSize: 20, fontWeight: "800", color: "#111827" },
  modalSubtitle: { color: "#6b7280", marginTop: 2, fontSize: 13 },
  detailProductImage: { width: "100%", height: 200, borderRadius: 12, marginBottom: 12 },
  detailSection: { marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)" },
  detailLabel: { fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8, color: "#6b7280", fontWeight: "600", marginBottom: 4 },
  detailValue: { fontSize: 14, fontWeight: "600", color: "#111827" },
  detailValuePrice: { fontSize: 16, fontWeight: "800", color: "#10b981" },
  formLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8, color: "#6b7280", fontWeight: "600", marginTop: 14, marginBottom: 6 },
  formInput: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(107, 114, 128, 0.2)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: "#111827", fontSize: 14 },
  dateTrigger: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "rgba(107, 114, 128, 0.2)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateTriggerText: { color: "#111827", fontSize: 14, fontWeight: "600" },
  calendarWrap: {
    borderWidth: 1,
    borderColor: "rgba(124, 58, 237, 0.2)",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  productSelectRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  productSelectItem: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: "rgba(139, 92, 246, 0.2)", backgroundColor: "rgba(255, 255, 255, 0.7)", minWidth: 90 },
  productSelectItemActive: { backgroundColor: "#8b5cf6", borderColor: "#8b5cf6" },
  productSelectItemText: { fontSize: 12, fontWeight: "600", color: "#8b5cf6" },
  productSelectItemTextActive: { color: "#fff" },
  dropdownList: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)", borderRadius: 10, maxHeight: 220, marginTop: 8, marginBottom: 8, overflow: "hidden" },
  dropdownItem: { paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.03)" },
  channelSelectButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: "rgba(0, 0, 0, 0.1)", backgroundColor: "#ffffff", marginRight: 8, marginBottom: 8 },
  channelSelectButtonActive: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" },
  channelSelectButtonText: { fontSize: 12, fontWeight: "600", color: "#111827" },
  channelSelectButtonTextActive: { color: "#fff" },
  modalFooter: { flexDirection: "row", gap: 10, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.05)" },
  modalButton: { flex: 1, backgroundColor: "#7c3aed", paddingVertical: 12, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 },
  modalButtonText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  modalButtonDisabled: { opacity: 0.6 },
  modalCancelButton: { flex: 1, borderWidth: 1.5, borderColor: "rgba(0, 0, 0, 0.1)", paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  modalCancelButtonText: { color: "#111827", fontWeight: "700", fontSize: 14 },
});