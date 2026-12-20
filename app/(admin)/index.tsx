import { useMemo, useState, useEffect } from "react";
import type { ComponentProps } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { useData } from "@/hooks/useData";
import { fetchAdminEmployees, fetchKPIs, fetchAdminNotifications, markAdminNotificationsRead } from "@/api/client";
import type { KPIData, Notification, Employee } from "@/types";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const webShadowSmall = Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)" } : {};
const webShadowMedium = Platform.OS === "web" ? { boxShadow: "0 4px 10px rgba(0, 0, 0, 0.12)" } : {};
const webShadowLarge = Platform.OS === "web" ? { boxShadow: "0 6px 12px rgba(0, 0, 0, 0.15)" } : {};

export default function AdminDashboard() {
  const { profile, tokens, logout } = useAuth();
  const { orders, products, loading, refresh, error } = useData();
  const router = useRouter();
  const [kpis, setKpis] = useState<KPIData | null>(null);
  const [kpisLoading, setKpisLoading] = useState(false);
  const [employeeCount, setEmployeeCount] = useState<number | null>(null);
  const [employeeList, setEmployeeList] = useState<Employee[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    loadKPIs();
    loadEmployees();
    loadNotifications();
  }, [tokens?.accessToken]);

  const loadKPIs = async () => {
    if (!tokens?.accessToken) return;
    setKpisLoading(true);
    try {
      const data = await fetchKPIs(tokens.accessToken);
      setKpis(data);
    } catch (error) {
      console.error("Failed to load KPIs:", error);
      setKpis(null);
    } finally {
      setKpisLoading(false);
    }
  };

  const loadEmployees = async () => {
    if (!tokens?.accessToken) return;
    try {
      const data = await fetchAdminEmployees(tokens.accessToken, { status: "active" });
      setEmployeeCount(data.total ?? data.items.length);
      setEmployeeList(data.items ?? []);
    } catch (error) {
      console.error("Failed to load employees:", error);
      setEmployeeCount(null);
    }
  };

  const loadNotifications = async () => {
    if (!tokens?.accessToken) return;
    setNotificationsLoading(true);
    try {
      const data = await fetchAdminNotifications(tokens.accessToken, 20);
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch (error) {
      console.error("Failed to load notifications:", error);
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setNotificationsLoading(false);
    }
  };

  const handleRefresh = () => {
    refresh();
    loadKPIs();
    loadNotifications();
  };

  const initials = (profile?.fullName ?? profile?.email ?? "Admin")
    .split(" ")
    .map((segment) => segment[0]?.toUpperCase())
    .join("")
    .slice(0, 2);

  const revenue = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    return orders.reduce((sum, order) => {
      const completedAt = order.updatedAt ? new Date(order.updatedAt) : null;
      if (!completedAt) return sum;
      if (
        order.status === "complete" &&
        completedAt.getMonth() === currentMonth &&
        completedAt.getFullYear() === currentYear
      ) {
        const val = Number(order.value ?? 0) || 0;
        return sum + val;
      }
      return sum;
    }, 0);
  }, [orders]);

  const completedOrderCount = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    return orders.filter((order) => {
      const completedAt = order.updatedAt ? new Date(order.updatedAt) : null;
      return (
        order.status === "complete" &&
        completedAt !== null &&
        completedAt.getMonth() === currentMonth &&
        completedAt.getFullYear() === currentYear
      );
    }).length;
  }, [orders]);

  const completedOrderValues = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    return orders
      .filter((order) => {
        const completedAt = order.updatedAt ? new Date(order.updatedAt) : null;
        return (
          order.status === "complete" &&
          completedAt !== null &&
          completedAt.getMonth() === currentMonth &&
          completedAt.getFullYear() === currentYear
        );
      })
      .map((order) => Math.round(Number(order.value ?? 0) || 0));
  }, [orders]);

  const monthlyRevenue = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of orders) {
      if (order.status !== "complete") continue;
      const completedAt = order.updatedAt ? new Date(order.updatedAt) : null;
      if (!completedAt) continue;
      const monthKey = `${completedAt.getFullYear()}-${String(completedAt.getMonth() + 1).padStart(2, "0")}`;
      const val = Number(order.value ?? 0) || 0;
      map.set(monthKey, (map.get(monthKey) ?? 0) + val);
    }
    const list = Array.from(map.entries()).map(([month, total]) => ({ month, total }));
    // sort descending so latest month shows first
    list.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
    return list;
  }, [orders]);

  const pipelineCount = useMemo(() => {
    return orders.filter((order) => !["complete", "cancelled"].includes(order.status)).length;
  }, [orders]);

  const formatDateTime = (value?: string | null) => {
    if (!value) return "N/A";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
  };

  const getNotificationStatusDetails = (notification: Notification) => {
    const metadata = (notification.metadata ?? {}) as Record<string, unknown>;
    const locationName =
      (metadata.locationName as string | undefined) ??
      notification.location?.placeName ??
      "N/A";

    if (notification.status === "processing") {
      const employeeName = (metadata.employeeName as string | undefined) ?? notification.clientName ?? "N/A";
      const quantity = (metadata.quantity as number | string | undefined) ?? "N/A";
      return [`Assigning Employee: ${employeeName}`, `Assigning Quantity: ${quantity}`];
    }

    if (notification.status === "complete") {
      const employeeName = (metadata.employeeName as string | undefined) ?? "N/A";
      const completionTime = formatDateTime((metadata.completionTime as string | undefined) ?? notification.createdAt);
      return [`Completed By: ${employeeName}`, `Completed Date: ${completionTime}`, `Location: ${locationName}`];
    }

    return [];
  };

  return (
    <LinearGradient colors={["#d9f4ee", "#e6eefb", "#f1e8fb"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={<RefreshControl refreshing={loading || kpisLoading} onRefresh={handleRefresh} />}
        >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>Admin</Text>
            <Text style={styles.title}>Welcome back{profile?.fullName ? `, ${profile.fullName}` : ""}</Text>
            <Text style={styles.subtitle}>Keep an eye on orders and product health.</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.notificationButton}
              onPress={async () => {
                const nextOpen = !notificationsOpen;
                setNotificationsOpen(nextOpen);
                if (nextOpen && tokens?.accessToken) {
                  try {
                    await markAdminNotificationsRead(tokens.accessToken);
                    setUnreadCount(0);
                  } catch {
                    // ignore
                  }
                }
              }}
            >
              <MaterialCommunityIcons name="bell-outline" size={20} color="#111827" />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
                </View>
              )}
            </Pressable>
            <Pressable style={styles.avatarButton} onPress={() => setDrawerOpen(true)}>
              {profile?.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarFallbackText}>{initials || "AD"}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.metricsRow}>
          <View style={[styles.metricCard, styles.metricCardPrimary]}>
            <View style={styles.metricIconWrap}>
              <MaterialCommunityIcons name="cash-multiple" size={20} color="#6d28d9" />
            </View>
            <Text style={styles.metricLabel}>Monthly revenue</Text>
            <Text style={styles.metricValue}>৳{Math.round(revenue).toLocaleString()}</Text>
            <Text style={styles.metricSubtext}>
              Completed orders: {completedOrderCount} • Total completed value: ৳{Math.round(revenue).toLocaleString()}
            </Text>
            <Text style={styles.metricSubtext}>
              Completed values:
            </Text>
            {completedOrderValues.length ? (
              <View style={styles.completedValuesList}>
                {completedOrderValues.map((value, index) => (
                  <Text key={`${value}-${index}`} style={styles.completedValueItem}>
                    {index + 1}. ৳{value.toLocaleString()}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={styles.metricSubtext}>None</Text>
            )}
            {typeof kpis?.revenueChange === "number" && (
              <Text style={[styles.metricChange, kpis.revenueChange >= 0 ? styles.positive : styles.negative]}>
                {kpis.revenueChange >= 0 ? "+" : ""}{kpis.revenueChange.toFixed(1)}%
              </Text>
            )}
          </View>
          <View style={[styles.metricCard, styles.metricCardSecondary]}>
            <View style={styles.metricIconWrap}>
              <MaterialCommunityIcons name="cube-outline" size={20} color="#0f766e" />
            </View>
            <Text style={styles.metricLabel}>Active SKUs</Text>
            <Text style={styles.metricValue}>{kpis?.products ?? products.length}</Text>
            {typeof kpis?.productsChange === "number" && (
              <Text style={[styles.metricChange, kpis.productsChange >= 0 ? styles.positive : styles.negative]}>
                {kpis.productsChange >= 0 ? "+" : ""}{kpis.productsChange.toFixed(1)}%
              </Text>
            )}
          </View>
          <View style={[styles.metricCard, styles.metricCardTertiary]}>
            <View style={styles.metricIconWrap}>
              <MaterialCommunityIcons name="truck-fast-outline" size={20} color="#b45309" />
            </View>
            <Text style={styles.metricLabel}>Orders in pipeline</Text>
            <Text style={styles.metricValue}>{kpis?.orders ?? pipelineCount}</Text>
            {typeof kpis?.ordersChange === "number" && (
              <Text style={[styles.metricChange, kpis.ordersChange >= 0 ? styles.positive : styles.negative]}>
                {kpis.ordersChange >= 0 ? "+" : ""}{kpis.ordersChange.toFixed(1)}%
              </Text>
            )}
          </View>
          <View style={[styles.metricCard, styles.metricCardQuaternary]}>
            <View style={styles.metricIconWrap}>
              <MaterialCommunityIcons name="account-group-outline" size={20} color="#2563eb" />
            </View>
            <Text style={styles.metricLabel}>Active employees</Text>
            <Text style={styles.metricValue}>{employeeCount ?? "—"}</Text>
          </View>
        </View>

        {/* Overall order totals (daily / monthly / yearly) and optional aggregates */}
        {(() => {
          const isSameDay = (dateStr?: string) => {
            if (!dateStr) return false;
            const d = new Date(dateStr);
            const n = new Date();
            return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
          };
          const isSameMonth = (dateStr?: string) => {
            if (!dateStr) return false;
            const d = new Date(dateStr);
            const n = new Date();
            return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
          };
          const isSameYear = (dateStr?: string) => {
            if (!dateStr) return false;
            const d = new Date(dateStr);
            const n = new Date();
            return d.getFullYear() === n.getFullYear();
          };

          const completedOrders = orders.filter((o) => o.status === "complete");
          const dailyTotal = completedOrders.filter((o) => isSameDay(o.updatedAt ?? o.createdAt)).length;
          const monthlyTotal = completedOrders.filter((o) => isSameMonth(o.updatedAt ?? o.createdAt)).length;
          const yearlyTotal = completedOrders.filter((o) => isSameYear(o.updatedAt ?? o.createdAt)).length;
          const totalCompleted = completedOrders.length;
          const totalPending = orders.filter((o) => o.status === "pending" || o.status === "processing").length;

          const perfMap: Record<string, number> = {};
          for (const o of completedOrders) {
            const match = o.notes?.match(/Assigned to:\s*(.+)/i);
            const name = match?.[1]?.trim() ?? "Unassigned";
            perfMap[name] = (perfMap[name] || 0) + 1;
          }
          const topPerformer = Object.entries(perfMap).sort((a, b) => b[1] - a[1])[0];

          return (
            <View style={styles.metricsRow}>
              <View style={[styles.metricCard, styles.metricCardPrimary]}>
                <View style={styles.metricIconWrap}>
                  <MaterialCommunityIcons name="calendar-today" size={18} color="#6d28d9" />
                </View>
                <Text style={styles.metricLabel}>Daily Total Orders</Text>
                <Text style={styles.metricValue}>{dailyTotal}</Text>
              </View>
              <View style={[styles.metricCard, styles.metricCardSecondary]}>
                <View style={styles.metricIconWrap}>
                  <MaterialCommunityIcons name="calendar-month" size={18} color="#0f766e" />
                </View>
                <Text style={styles.metricLabel}>Monthly Total Orders</Text>
                <Text style={styles.metricValue}>{monthlyTotal}</Text>
              </View>
              <View style={[styles.metricCard, styles.metricCardTertiary]}>
                <View style={styles.metricIconWrap}>
                  <MaterialCommunityIcons name="calendar" size={18} color="#b45309" />
                </View>
                <Text style={styles.metricLabel}>Yearly Total Orders</Text>
                <Text style={styles.metricValue}>{yearlyTotal}</Text>
              </View>
              <View style={[styles.metricCard, styles.metricCardQuaternary]}>
                <View style={styles.metricIconWrap}>
                  <MaterialCommunityIcons name="check-circle-outline" size={18} color="#2563eb" />
                </View>
                <Text style={styles.metricLabel}>Total Completed</Text>
                <Text style={styles.metricValue}>{totalCompleted}</Text>
                <Text style={styles.metricLabel}>Pending: {totalPending}</Text>
                {topPerformer ? <Text style={styles.metricLabel}>Top: {topPerformer[0]} ({topPerformer[1]})</Text> : null}
              </View>
            </View>
          );
        })()}

        {/* Employee performance: daily/monthly/yearly completed per employee */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Employee Performance</Text>
          {employeeList.length === 0 ? (
            <Text style={styles.muted}>No employees found</Text>
          ) : (
            employeeList.map((emp) => {
              // compute counts for this employee
              const name = emp.fullName?.trim() ?? "";
              const completed = orders.filter((o) => o.status === "complete" && o.notes?.includes(`Assigned to: ${name}`));
              const today = (dStr?: string) => {
                if (!dStr) return false;
                const d = new Date(dStr);
                const n = new Date();
                return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
              };
              const daily = completed.filter((o) => today(o.updatedAt ?? o.createdAt)).length;
              const monthly = completed.filter((o) => {
                const d = new Date(o.updatedAt ?? o.createdAt);
                const n = new Date();
                return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
              }).length;
              const yearly = completed.filter((o) => {
                const d = new Date(o.updatedAt ?? o.createdAt);
                const n = new Date();
                return d.getFullYear() === n.getFullYear();
              }).length;

              return (
                <View key={emp.id} style={styles.listItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{emp.fullName}</Text>
                    <Text style={styles.listSubtitle}>{emp.email ?? ""}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.metricLabel}>Daily: {daily}</Text>
                    <Text style={styles.metricLabel}>Monthly: {monthly}</Text>
                    <Text style={styles.metricLabel}>Yearly: {yearly}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={styles.quickActionsGrid}>
          <Pressable style={styles.quickActionCard} onPress={() => router.push("/(admin)/orders")}>
            <LinearGradient colors={["#f7ecff", "#f2f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickActionCardInner}>
              <View style={styles.quickActionIconWrap}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={22} color="#6d28d9" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickActionTitle}>Orders</Text>
                <Text style={styles.quickActionSubtitle}>Track pipeline</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6b7280" />
            </LinearGradient>
          </Pressable>

          <Pressable style={styles.quickActionCard} onPress={() => router.push("/(admin)/products")}>
            <LinearGradient colors={["#ecfff6", "#f2fff9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickActionCardInner}>
              <View style={styles.quickActionIconWrap}>
                <MaterialCommunityIcons name="cube-outline" size={22} color="#0f766e" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickActionTitle}>Products</Text>
                <Text style={styles.quickActionSubtitle}>Manage catalog</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6b7280" />
            </LinearGradient>
          </Pressable>

          <Pressable style={styles.quickActionCard} onPress={() => router.push("/(admin)/clients")}>
            <LinearGradient colors={["#fff6ea", "#fff1f1"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickActionCardInner}>
              <View style={styles.quickActionIconWrap}>
                <MaterialCommunityIcons name="account-multiple-outline" size={22} color="#b45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickActionTitle}>Clients</Text>
                <Text style={styles.quickActionSubtitle}>Build relationships</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6b7280" />
            </LinearGradient>
          </Pressable>

          <Pressable style={styles.quickActionCard} onPress={() => router.push("/(admin)/employees")}>
            <LinearGradient colors={["#eef6ff", "#f3f8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickActionCardInner}>
              <View style={styles.quickActionIconWrap}>
                <MaterialCommunityIcons name="account-group-outline" size={22} color="#2563eb" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickActionTitle}>Employees</Text>
                <Text style={styles.quickActionSubtitle}>Team overview</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6b7280" />
            </LinearGradient>
          </Pressable>
        </View>

        <LinearGradient colors={["#ffffff", "#f7f2ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sectionGradient}>
          <View style={styles.section}>
            <SectionHeader title="Recent Orders" icon="truck-fast-outline" onRefresh={refresh} />
          {orders.length === 0 ? (
            <EmptyState message="No orders yet" />
          ) : (
            orders.slice(0, 5).map((order) => (
              <View key={order.id} style={styles.listItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listTitle}>{order.customerName ?? "Unnamed customer"}</Text>
                  <Text style={styles.listSubtitle}>{order.orderNumber ?? order.id}</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeLabel}>{order.status}</Text>
                </View>
              </View>
            ))
          )}
          </View>
        </LinearGradient>

        <LinearGradient colors={["#ffffff", "#edf8ff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sectionGradient}>
          <View style={styles.section}>
            <SectionHeader title="Products" icon="cube-outline" onRefresh={refresh} />
          {products.length === 0 ? (
            <EmptyState message="No products published" />
          ) : (
            products.slice(0, 5).map((product) => (
              <View key={product.id} style={styles.listItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listTitle}>{product.name}</Text>
                  <Text style={styles.listSubtitle}>{product.category ?? "General"}</Text>
                </View>
                <Text style={styles.muted}>{product.stock ?? 0} in stock</Text>
              </View>
            ))
          )}
          </View>
        </LinearGradient>
        </ScrollView>
        {notificationsOpen && (
          <View style={styles.overlayWrap}>
            <Pressable style={styles.overlayBackdrop} onPress={() => setNotificationsOpen(false)} />
            <View style={styles.notificationsPanel}>
              <View style={styles.notificationsHeader}>
                <Text style={styles.sectionTitle}>Notifications</Text>
                <Pressable onPress={() => setNotificationsOpen(false)}>
                  <Text style={styles.sectionAction}>Close</Text>
                </Pressable>
              </View>
              {notificationsLoading ? (
                <ActivityIndicator size="small" color="#16A34A" />
              ) : notifications.length === 0 ? (
                <EmptyState message="No notifications yet" />
              ) : (
                <ScrollView style={{ maxHeight: 280 }}>
                  {notifications.map((notification) => (
                    <View key={notification.id} style={styles.notificationItem}>
                      <Text style={styles.listTitle}>{notification.title}</Text>
                      {notification.status ? <Text style={styles.notificationStatus}>Status: {notification.status}</Text> : null}
                      {getNotificationStatusDetails(notification).map((line) => (
                        <Text key={line} style={styles.notificationMetaLine}>
                          {line}
                        </Text>
                      ))}
                      <Text style={styles.listSubtitle}>{notification.body}</Text>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        )}
        {drawerOpen && (
          <View style={styles.overlayWrap}>
            <Pressable style={styles.overlayBackdrop} onPress={() => setDrawerOpen(false)} />
            <View style={styles.drawerPanel}>
              <View style={styles.drawerHeader}>
                {profile?.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={styles.drawerAvatar} />
                ) : (
                  <View style={styles.drawerAvatarFallback}>
                    <Text style={styles.avatarFallbackText}>{initials || "AD"}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.drawerName}>{profile?.fullName ?? "Admin"}</Text>
                  <Text style={styles.drawerEmail}>{profile?.email ?? ""}</Text>
                </View>
              </View>
              <Pressable style={styles.drawerItem} onPress={() => { setDrawerOpen(false); router.push("/(admin)/orders"); }}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={18} color="#111827" />
                <Text style={styles.drawerItemText}>Orders</Text>
              </Pressable>
              <Pressable style={styles.drawerItem} onPress={() => { setDrawerOpen(false); router.push("/(admin)/products"); }}>
                <MaterialCommunityIcons name="cube-outline" size={18} color="#111827" />
                <Text style={styles.drawerItemText}>Products</Text>
              </Pressable>
              <Pressable style={styles.drawerItem} onPress={() => { setDrawerOpen(false); router.push("/(admin)/clients"); }}>
                <MaterialCommunityIcons name="account-multiple-outline" size={18} color="#111827" />
                <Text style={styles.drawerItemText}>Clients</Text>
              </Pressable>
              <Pressable style={styles.drawerItem} onPress={() => { setDrawerOpen(false); router.push("/(admin)/employees"); }}>
                <MaterialCommunityIcons name="account-group-outline" size={18} color="#111827" />
                <Text style={styles.drawerItemText}>Employees</Text>
              </Pressable>
              <Pressable style={styles.drawerItem} onPress={() => { setDrawerOpen(false); router.push("/(admin)/profile"); }}>
                <MaterialCommunityIcons name="account-circle-outline" size={18} color="#111827" />
                <Text style={styles.drawerItemText}>Edit profile</Text>
              </Pressable>
              <Pressable
                style={[styles.drawerItem, styles.drawerItemDanger]}
                onPress={async () => {
                  setDrawerOpen(false);
                  await logout();
                  router.replace("/(auth)/login");
                }}
              >
                <MaterialCommunityIcons name="logout" size={18} color="#dc2626" />
                <Text style={styles.drawerItemDangerText}>Log out</Text>
              </Pressable>
            </View>
          </View>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

function SectionHeader({ title, icon, onRefresh }: { title: string; icon: string; onRefresh: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleWrap}>
        <MaterialCommunityIcons name={icon as ComponentProps<typeof MaterialCommunityIcons>["name"]} size={18} color="#111827" />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <Pressable onPress={onRefresh}>
        <Text style={styles.sectionAction}>Refresh</Text>
      </Pressable>
    </View>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.muted}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "transparent",
  },
  gradient: {
    flex: 1,
  },
  container: {
    padding: 20,
    gap: 24,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  eyebrow: {
    textTransform: "uppercase",
    letterSpacing: 1.5,
    color: "#6b7280",
    fontSize: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#111827",
  },
  subtitle: {
    color: "#4b5563",
    marginTop: 4,
  },
  profileMenuWrap: {
    position: "relative",
    alignItems: "flex-end",
    zIndex: 50,
  },
  avatarButton: {
    height: 40,
    width: 40,
    borderRadius: 999,
    overflow: "hidden",
  },
  notificationButton: {
    height: 40,
    width: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.8)",
    borderWidth: 1,
    borderColor: "rgba(17,24,39,0.08)",
  },
  notificationBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#16A34A",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  notificationBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  avatarImage: {
    height: 40,
    width: 40,
  },
  avatarFallback: {
    height: 40,
    width: 40,
    borderRadius: 999,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
  },
  metricsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  quickActionsGrid: {
    gap: 12,
  },
  quickActionCard: {
    borderRadius: 18,
    overflow: "hidden",
  },
  quickActionCardInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  quickActionIconWrap: {
    height: 40,
    width: 40,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickActionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  quickActionSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: "#6b7280",
  },
  metricChange: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  positive: {
    color: "#16A34A",
  },
  negative: {
    color: "#DC2626",
  },
  metricCard: {
    width: "48%",
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 14,
    elevation: 2,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.6)",
    ...webShadowSmall,
  },
  metricCardPrimary: {
    backgroundColor: "rgba(255, 245, 255, 0.9)",
  },
  metricCardSecondary: {
    backgroundColor: "rgba(240, 255, 252, 0.9)",
  },
  metricCardTertiary: {
    backgroundColor: "rgba(255, 248, 235, 0.9)",
  },
  metricCardQuaternary: {
    backgroundColor: "rgba(235, 244, 255, 0.9)",
  },
  metricIconWrap: {
    height: 34,
    width: 34,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  metricLabel: {
    color: "#6b7280",
    fontSize: 12,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 8,
  },
  metricSubtext: {
    marginTop: 4,
    color: "#6b7280",
    fontSize: 12,
    fontWeight: "600",
  },
  completedValuesList: {
    marginTop: 4,
    gap: 2,
  },
  completedValueItem: {
    color: "#6b7280",
    fontSize: 12,
    fontWeight: "600",
  },
  section: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    gap: 16,
    elevation: 2,
    ...webShadowSmall,
  },
  sectionGradient: {
    borderRadius: 18,
    padding: 1,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  sectionAction: {
    color: "#2563eb",
    fontWeight: "600",
  },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  listTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#111827",
  },
  listSubtitle: {
    color: "#6b7280",
    marginTop: 2,
  },
  badge: {
    backgroundColor: "#eef2ff",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4338ca",
  },
  muted: {
    color: "#6b7280",
  },
  emptyState: {
    paddingVertical: 20,
    alignItems: "center",
  },
  error: {
    color: "#dc2626",
  },
  overlayWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-start",
    alignItems: "flex-end",
  },
  overlayBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(15,23,42,0.25)",
  },
  notificationsPanel: {
    marginTop: 90,
    marginRight: 16,
    width: "80%",
    maxWidth: 320,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    elevation: 6,
    ...webShadowMedium,
  },
  notificationsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  notificationItem: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  notificationStatus: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#111827",
  },
  notificationMetaLine: {
    marginTop: 2,
    fontSize: 12,
    color: "#4b5563",
    lineHeight: 16,
  },
  drawerPanel: {
    marginTop: 40,
    marginRight: 16,
    width: "85%",
    maxWidth: 320,
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    elevation: 8,
    ...webShadowLarge,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  drawerAvatar: {
    height: 48,
    width: 48,
    borderRadius: 999,
  },
  drawerAvatarFallback: {
    height: 48,
    width: 48,
    borderRadius: 999,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  drawerName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  drawerEmail: {
    color: "#6b7280",
    marginTop: 2,
  },
  drawerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  drawerItemText: {
    fontWeight: "600",
    color: "#111827",
  },
  drawerItemDanger: {
    borderBottomWidth: 0,
  },
  drawerItemDangerText: {
    fontWeight: "600",
    color: "#dc2626",
  },
});