import {
  Image,
  ActivityIndicator as RNActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/hooks/useAuth";
import { useData } from "@/hooks/useData";
import * as Location from "expo-location";
import { 
  shareEmployeeLocationWithPlace, 
  reverseGeocode, 
  updateEmployeeOrderStatus 
} from "@/api/client";
import { fetchEmployeeNotifications, markEmployeeNotificationsRead } from "@/api/client";
import type { Notification, OrderStatus } from "@/types";

export default function EmployeeHome() {
  const { profile, logout, tokens } = useAuth();
  const { employeeOrders, loading, refresh, error } = useData();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [locationSending, setLocationSending] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);

  const initials = (profile?.fullName ?? profile?.email ?? "Employee")
    .split(" ")
    .map((segment) => segment[0]?.toUpperCase())
    .join("")
    .slice(0, 2);

  const token = tokens?.accessToken;

  const loadNotifications = async () => {
    if (!token) return;
    setNotificationsLoading(true);
    try {
      const data = await fetchEmployeeNotifications(token, 20);
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setNotificationsLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [token]);

  const lastKnownLabel = profile?.lastKnownLocation
    ? profile.lastKnownLocation.placeName?.trim()
      ? profile.lastKnownLocation.placeName.trim()
      : `${profile.lastKnownLocation.lat.toFixed(4)}, ${profile.lastKnownLocation.lng.toFixed(4)}`
    : null;
  const lastKnownTime = profile?.lastKnownLocation?.capturedAt
    ? new Date(profile.lastKnownLocation.capturedAt).toLocaleString()
    : null;

  const sendLocation = async () => {
    if (!token || !profile?.id) {
      return;
    }
    if (!profile.locationConsent) {
      setLocationStatus("Enable location sharing in profile first.");
      return;
    }

    setLocationSending(true);
    setLocationStatus("Requesting GPS…");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationStatus("Location permission denied.");
        return;
      }
      
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      
      setLocationStatus("Determining location name…");
      const placeName = await reverseGeocode(lat, lng);
      
      await shareEmployeeLocationWithPlace(profile.id, token, {
        lat,
        lng,
        accuracy: pos.coords.accuracy ?? undefined,
        speed: pos.coords.speed ?? undefined,
        heading: pos.coords.heading ?? undefined,
        placeName: placeName || undefined,
      });
      
      setLocationStatus(
        placeName 
          ? `Location sent: ${placeName}` 
          : "Location sent."
      );
    } catch (err) {
      setLocationStatus(err instanceof Error ? err.message : "Unable to send location");
    } finally {
      setLocationSending(false);
    }
  };

  const cycleStatus = async (orderId: string, current: OrderStatus) => {
    if (!token) return;
    const next: OrderStatus = current === "pending" ? "processing" : current === "processing" ? "complete" : current;
    if (next === current) return;
    try {
      await updateEmployeeOrderStatus(token, orderId, next);
      await refresh();
    } catch {
      // keep UI minimal; errors are shown via useData error on refresh
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.eyebrow}>Employee</Text>
            <Text style={styles.title}>Hey {profile?.fullName ?? "team member"}</Text>
            <Text style={styles.subtitle}>Track your assigned orders and stay on route.</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.notificationButton}
              onPress={async () => {
                const nextOpen = !notificationsOpen;
                setNotificationsOpen(nextOpen);
                if (nextOpen && token) {
                  try {
                    await markEmployeeNotificationsRead(token);
                    setUnreadCount(0);
                  } catch {
                    // ignore
                  }
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Open notifications"
            >
              <MaterialCommunityIcons name="bell-outline" size={20} color="#111827" />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
                </View>
              )}
            </Pressable>
            <TouchableOpacity
              onPress={() => setMenuOpen(true)}
              style={styles.avatarButton}
              accessibilityRole="button"
              accessibilityLabel="Open profile menu"
            >
              {profile?.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarFallbackText}>{initials || "EM"}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.quickActionsRow}>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(employee)/clients")}> 
            <Text style={styles.quickActionLabel}>My Clients</Text>
          </Pressable>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(employee)/products")}> 
            <Text style={styles.quickActionLabel}>Products</Text>
          </Pressable>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(employee)/orders")}> 
            <Text style={styles.quickActionLabel}>Orders</Text>
          </Pressable>
        </View>

        {/* Metrics: Daily / Monthly / Yearly completed by this employee */}
        <View style={styles.metricsRow}
        >
          {(() => {
            const today = (dateStr?: string) => {
              if (!dateStr) return false;
              const d = new Date(dateStr);
              const n = new Date();
              return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
            };
            const completed = employeeOrders.filter((o) => o.status === "complete");
            const daily = completed.filter((o) => today(o.updatedAt ?? o.createdAt)).length;
            const monthly = completed.filter((o) => {
              if (!o.updatedAt && !o.createdAt) return false;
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
              <>
                <View style={styles.metricCard}>
                  <View style={styles.metricIconWrap}>
                    <MaterialCommunityIcons name="calendar-today" size={18} color="#2563eb" />
                  </View>
                  <Text style={styles.metricLabel}>Daily Orders</Text>
                  <Text style={styles.metricValue}>{daily}</Text>
                </View>
                <View style={styles.metricCard}>
                  <View style={styles.metricIconWrap}>
                    <MaterialCommunityIcons name="calendar-month" size={18} color="#059669" />
                  </View>
                  <Text style={styles.metricLabel}>Monthly Orders</Text>
                  <Text style={styles.metricValue}>{monthly}</Text>
                </View>
                <View style={styles.metricCard}>
                  <View style={styles.metricIconWrap}>
                    <MaterialCommunityIcons name="calendar" size={18} color="#d97706" />
                  </View>
                  <Text style={styles.metricLabel}>Yearly Orders</Text>
                  <Text style={styles.metricValue}>{yearly}</Text>
                </View>
              </>
            );
          })()}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Location</Text>
          <Text style={styles.muted}>{locationStatus ?? "Send a GPS ping to HQ."}</Text>
          {lastKnownLabel ? (
            <Text style={styles.muted}>{`Last known: ${lastKnownLabel}${lastKnownTime ? ` · ${lastKnownTime}` : ""}`}</Text>
          ) : null}
          <Pressable style={[styles.primaryButton, locationSending && styles.buttonDisabled]} onPress={sendLocation} disabled={locationSending || !profile?.locationConsent}>
            <Text style={styles.primaryButtonLabel}>{locationSending ? "Sending..." : "Send location"}</Text>
          </Pressable>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Assigned Orders ({employeeOrders.length})</Text>
          {employeeOrders.length === 0 ? (
            <Text style={styles.muted}>No orders assigned yet</Text>
          ) : (
            employeeOrders.map((order) => (
              <View key={order.id} style={styles.listItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listTitle}>{order.customerName ?? "Customer"}</Text>
                  <Text style={styles.listSubtitle}>{order.orderNumber ?? order.id}</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeLabel}>{order.status}</Text>
                </View>
                <Pressable
                  onPress={() => cycleStatus(order.id, order.status)}
                  style={[styles.statusButton, (order.status === "complete" || order.status === "cancelled") && styles.buttonDisabled]}
                  disabled={order.status === "complete" || order.status === "cancelled"}
                >
                  <Text style={styles.statusButtonLabel}>{order.status === "processing" ? "Mark Complete" : order.status === "pending" ? "Start" : "Locked"}</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {notificationsOpen && (
        <View style={styles.notificationOverlayWrap}>
          <Pressable style={styles.notificationOverlayBackdrop} onPress={() => setNotificationsOpen(false)} />
          <View style={styles.notificationPanel}>
            <View style={styles.notificationPanelHeader}>
              <Text style={styles.notificationPanelTitle}>Notifications</Text>
              <Pressable onPress={() => setNotificationsOpen(false)}>
                <Text style={styles.notificationPanelClose}>Close</Text>
              </Pressable>
            </View>
            {notificationsLoading ? (
              <RNActivityIndicator size="small" color="#16A34A" />
            ) : notifications.length === 0 ? (
              <Text style={styles.notificationEmpty}>No notifications yet</Text>
            ) : (
              <ScrollView style={{ maxHeight: 280 }}>
                {notifications.map((notification) => (
                  <View key={notification.id} style={styles.notificationItem}>
                    <Text style={styles.notificationItemTitle}>{notification.title}</Text>
                    <Text style={styles.notificationItemBody}>{notification.body}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      )}

      {/* Profile Drawer Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuOpen(false)}
      >
        <TouchableOpacity 
          style={styles.drawerOverlay} 
          activeOpacity={1}
          onPress={() => setMenuOpen(false)}
        >
          <TouchableOpacity 
            activeOpacity={1}
            style={styles.drawerContainer}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Profile Header */}
            <View style={styles.drawerHeader}>
              <View style={styles.drawerProfileSection}>
                {profile?.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={styles.drawerAvatar} />
                ) : (
                  <View style={styles.drawerAvatarFallback}>
                    <Text style={styles.drawerAvatarText}>{initials || "EM"}</Text>
                  </View>
                )}
                <View style={styles.drawerProfileInfo}>
                  <Text style={styles.drawerProfileName}>{profile?.fullName ?? "Employee"}</Text>
                  <Text style={styles.drawerProfileEmail}>{profile?.email ?? ""}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setMenuOpen(false)} style={styles.drawerCloseButton}>
                <Text style={styles.drawerCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Menu Items */}
            <View style={styles.drawerContent}>
              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setMenuOpen(false);
                  router.push("/(employee)/profile");
                }}
              >
                <Text style={styles.drawerMenuIcon}>👤</Text>
                <Text style={styles.drawerMenuText}>Edit Profile</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setMenuOpen(false);
                  router.push("/(employee)/password");
                }}
              >
                <Text style={styles.drawerMenuIcon}>🔒</Text>
                <Text style={styles.drawerMenuText}>Change Password</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.drawerMenuItem}
                onPress={() => {
                  setMenuOpen(false);
                  router.push("/(employee)/clients");
                }}
              >
                <Text style={styles.drawerMenuIcon}>🏢</Text>
                <Text style={styles.drawerMenuText}>My Clients</Text>
              </TouchableOpacity>

              <View style={styles.drawerDivider} />

              <TouchableOpacity
                style={[styles.drawerMenuItem, styles.drawerMenuItemDanger]}
                onPress={async () => {
                  setMenuOpen(false);
                  await logout();
                  router.replace("/(auth)/login");
                }}
              >
                <Text style={styles.drawerMenuIcon}>🚪</Text>
                <Text style={styles.drawerMenuTextDanger}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f9fafb",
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
  headerLeft: {
    maxWidth: "70%",
    paddingRight: 6,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    padding: 1,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.7)",
    borderWidth: 1,
    borderColor: "rgba(17,24,39,0.06)",
    justifyContent: "flex-end",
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
  logoutButton: {
    backgroundColor: "#111827",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutLabel: {
    color: "#fff",
    fontWeight: "600",
  },
  profileMenuWrap: {
    position: "relative",
    alignItems: "flex-end",
  },
  avatarButton: {
    height: 48,
    width: 48,
    borderRadius: 999,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#ffffff",
    backgroundColor: "#ffffff",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
  notificationButton: {
    height: 48,
    width: 48,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DCFCE7",
    borderWidth: 1,
    borderColor: "rgba(22,163,74,0.18)",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
  notificationBadge: {
    position: "absolute",
    top: -2,
    right: 5,
    backgroundColor: "#16A34A",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 2,
    borderColor: "#fff",
  },
  notificationBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
  },
  avatarImage: {
    height: 48,
    width: 48,
  },
  avatarFallback: {
    height: 48,
    width: 48,
    borderRadius: 999,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  avatarFallbackText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
  },
  profileMenu: {
    position: "absolute",
    top: 46,
    right: 0,
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    minWidth: 140,
    overflow: "hidden",
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  notificationOverlayWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-start",
    alignItems: "flex-end",
    zIndex: 40,
  },
  notificationOverlayBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(15,23,42,0.25)",
  },
  notificationPanel: {
    marginTop: 90,
    marginRight: 16,
    width: "80%",
    maxWidth: 320,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  notificationPanelHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  notificationPanelTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  notificationPanelClose: {
    color: "#16A34A",
    fontWeight: "700",
    fontSize: 13,
  },
  notificationEmpty: {
    color: "#6b7280",
    fontSize: 13,
    paddingVertical: 8,
  },
  notificationItem: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e7eb",
  },
  notificationItemTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  notificationItemBody: {
    marginTop: 3,
    fontSize: 12,
    color: "#4b5563",
    lineHeight: 16,
  },
  drawerContainer: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 34,
    maxHeight: "80%",
  },
  drawerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  drawerProfileSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  drawerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  drawerAvatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  drawerAvatarText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 20,
  },
  drawerProfileInfo: {
    marginLeft: 16,
    flex: 1,
  },
  drawerProfileName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 4,
  },
  drawerProfileEmail: {
    fontSize: 14,
    color: "#6B7280",
  },
  drawerCloseButton: {
    padding: 4,
  },
  drawerCloseText: {
    fontSize: 28,
    color: "#6B7280",
    fontWeight: "300",
  },
  drawerContent: {
    padding: 8,
  },
  drawerMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    marginVertical: 4,
  },
  drawerMenuItemDanger: {
    backgroundColor: "#FEF2F2",
  },
  drawerMenuIcon: {
    fontSize: 24,
    marginRight: 16,
  },
  drawerMenuText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  drawerMenuTextDanger: {
    fontSize: 16,
    fontWeight: "600",
    color: "#DC2626",
  },
  drawerDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 12,
  },
  menuItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  menuItemText: {
    color: "#111827",
    fontWeight: "600",
  },
  menuItemDanger: {
    color: "#dc2626",
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    gap: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  section: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    gap: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  quickActionsRow: {
    flexDirection: "row",
    gap: 12,
  },
  quickAction: {
    flex: 1,
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  quickActionLabel: {
    color: "#fff",
    fontWeight: "700",
  },
  primaryButton: {
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  primaryButtonLabel: {
    color: "#fff",
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 18,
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
    backgroundColor: "#dcfce7",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#15803d",
  },
  statusButton: {
    marginLeft: 10,
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  statusButtonLabel: {
    fontWeight: "700",
    color: "#111827",
    fontSize: 12,
  },
  muted: {
    color: "#6b7280",
  },
  error: {
    color: "#dc2626",
  },
  metricsRow: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  metricCard: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 12,
    alignItems: "flex-start",
  },
  metricIconWrap: {
    backgroundColor: "#f3f4f6",
    padding: 6,
    borderRadius: 8,
    marginBottom: 8,
  },
  metricLabel: {
    color: "#6b7280",
    fontSize: 12,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
    marginTop: 6,
  },
});
