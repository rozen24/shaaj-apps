import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CircleUserRound } from "lucide-react-native";
import {
  createEmployee,
  fetchAdminEmployees,
  fetchEmployeeLocations,
  resetEmployeePassword,
  updateEmployeeAdmin,
} from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import type { Employee, EmployeeLocation } from "@/types";
import { ActionBar, Button, Card, Chip, KeyboardAwareScroll, ScreenHeader, TextField, theme, Screen } from "@/components/AdminPageUI";

const ROLES = ["operations", "sales", "merchandising", "admin"] as const;
const STATUSES = ["active", "onboarding", "suspended", "inactive"] as const;
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

export default function AdminEmployeeEditor() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  const employeeId = params.id;
  const mode = params.mode === "edit" ? "edit" : "create";

  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [loading, setLoading] = useState(false);
  const [existing, setExisting] = useState<Employee | null>(null);
  const [locations, setLocations] = useState<EmployeeLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<string>("operations");
  const [status, setStatus] = useState<string>("onboarding");
  const [department, setDepartment] = useState("");
  const [passwordReset, setPasswordReset] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const title = mode === "edit" ? "Edit employee" : "New employee";

  const goBack = useCallback(() => {
    if (router.canGoBack()) return router.back();
    router.replace("/(admin)/employees");
  }, [router]);

  useEffect(() => {
    const load = async () => {
      if (mode !== "edit" || !employeeId || !token) return;
      setLoading(true);
      try {
        const data = await fetchAdminEmployees(token);
        const found = data.items.find((e) => e.id === employeeId) ?? null;
        setExisting(found);
        if (found) {
          setFullName(found.fullName ?? "");
          setEmail(found.email ?? "");
          setPhone(found.phone ?? "");
          setRole((found.role as string) ?? "operations");
          setStatus((found.status as string) ?? "onboarding");
          setDepartment(found.department ?? "");
        }
      } catch (err) {
        Alert.alert("Load failed", err instanceof Error ? err.message : "Unable to load employee");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [employeeId, mode, token]);

  useEffect(() => {
    const loadLocations = async () => {
      if (mode !== "edit" || !employeeId || !token) return;
      setLocationsLoading(true);
      setLocationsError(null);
      try {
        setLocations((await fetchEmployeeLocations(token, employeeId, 50)) ?? []);
      } catch (err) {
        setLocationsError(err instanceof Error ? err.message : "Unable to load locations");
      } finally {
        setLocationsLoading(false);
      }
    };
    void loadLocations();
  }, [employeeId, mode, token]);

  const sortedLocations = useMemo(
    () => [...locations].sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime()),
    [locations],
  );
  const lastKnownLocation = sortedLocations[0] ?? null;

  const lastFivePlaces = useMemo(() => {
    const fiveHoursAgo = Date.now() - 5 * 60 * 60 * 1000;
    const results: EmployeeLocation[] = [];
    const seen = new Set<string>();
    for (const loc of sortedLocations) {
      const time = new Date(loc.capturedAt).getTime();
      if (Number.isNaN(time) || time < fiveHoursAgo) continue;
      const key = loc.placeName?.trim() ? loc.placeName.trim() : `${loc.lat.toFixed(4)},${loc.lng.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(loc);
      if (results.length >= 5) break;
    }
    return results;
  }, [sortedLocations]);

  const labelFor = (loc: EmployeeLocation | null) => {
    if (!loc) return "—";
    return loc.placeName?.trim() ? loc.placeName.trim() : `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`;
  };

  const relative = (value?: string) => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    const minutes = Math.floor((Date.now() - d.getTime()) / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  const handleSave = async () => {
    if (!token) return Alert.alert("Missing session", "Please log in again");
    const next: Record<string, string> = {};
    if (!fullName.trim()) next.fullName = "Full name is required";
    if (!email.trim()) next.email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "Enter a valid email";
    setErrors(next);
    if (Object.keys(next).length) return;

    const payload = {
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      role: role as any,
      status: status as any,
      department: department.trim() || undefined,
    };

    setLoading(true);
    try {
      if (mode === "create") {
        await createEmployee(token, payload);
      } else {
        if (!employeeId) return;
        await updateEmployeeAdmin(token, employeeId, payload);
      }
      goBack();
    } catch (err) {
      Alert.alert("Save failed", err instanceof Error ? err.message : "Unable to save");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!token || !employeeId) return;
    if (passwordReset.trim().length < 8) return Alert.alert("Invalid password", "Password must be at least 8 characters");
    setLoading(true);
    try {
      await resetEmployeePassword(token, employeeId, passwordReset.trim());
      setPasswordReset("");
      Alert.alert("Password reset", "Employee password has been updated.");
    } catch (err) {
      Alert.alert("Reset failed", err instanceof Error ? err.message : "Unable to reset password");
    } finally {
      setLoading(false);
    }
  };

  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <Screen edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader
        eyebrow="Admin · Team"
        title={title}
        onBack={goBack}
        right={
          <Pressable style={styles.profileButton} onPress={() => router.push("/(admin)/profile")} accessibilityLabel="My profile">
            <CircleUserRound size={22} color={theme.text} strokeWidth={2.2} />
          </Pressable>
        }
      />

      <KeyboardAwareScroll>
        {mode === "edit" && !existing ? <Text style={styles.muted}>Loading employee…</Text> : null}

        <Card>
          <View style={styles.identity}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials || "?"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.identityName} numberOfLines={1}>
                {fullName || "New team member"}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {email || "Add an email to get started"}
              </Text>
            </View>
          </View>
        </Card>

        <Card title="Details">
          <TextField label="Full name" required value={fullName} onChangeText={setFullName} disabled={loading} error={errors.fullName} placeholder="e.g., Rahim Uddin" />
          <TextField
            label="Email"
            required
            value={email}
            onChangeText={setEmail}
            disabled={loading}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="name@company.com"
          />
          <TextField label="Phone (optional)" value={phone} onChangeText={setPhone} disabled={loading} keyboardType="phone-pad" placeholder="+8801…" />
          <TextField label="Department (optional)" value={department} onChangeText={setDepartment} disabled={loading} placeholder="e.g., Sales" />

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>Role</Text>
            <View style={styles.chips}>
              {ROLES.map((r) => (
                <Chip key={r} label={cap(r)} active={role === r} onPress={() => setRole(r)} disabled={loading} />
              ))}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>Status</Text>
            <View style={styles.chips}>
              {STATUSES.map((st) => (
                <Chip key={st} label={cap(st)} active={status === st} onPress={() => setStatus(st)} disabled={loading} />
              ))}
            </View>
          </View>
        </Card>

        {mode === "edit" ? (
          <Card title="Location summary">
            <View style={styles.lastLocation}>
              <Text style={styles.label}>Last location</Text>
              <Text style={styles.locationValue}>{labelFor(lastKnownLocation)}</Text>
              <Text style={styles.muted}>{lastKnownLocation ? relative(lastKnownLocation.capturedAt) : "No data"}</Text>
            </View>

            <Text style={styles.subsection}>Last 5 hours · up to 5 places</Text>
            {locationsLoading ? (
              <Text style={styles.muted}>Loading locations…</Text>
            ) : locationsError ? (
              <Text style={styles.errorText}>{locationsError}</Text>
            ) : lastFivePlaces.length === 0 ? (
              <Text style={styles.muted}>No recent location updates.</Text>
            ) : (
              <View style={{ gap: 12 }}>
                {lastFivePlaces.map((loc) => (
                  <View key={loc.id} style={styles.locationItem}>
                    <View style={styles.dot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.locationTitle}>{labelFor(loc)}</Text>
                      <Text style={styles.muted}>{relative(loc.capturedAt)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        ) : null}

        {mode === "edit" ? (
          <Card title="Reset password">
            <TextField
              label="New password (min 8 characters)"
              value={passwordReset}
              onChangeText={setPasswordReset}
              disabled={loading}
              secureTextEntry
              autoCapitalize="none"
            />
            <Button title="Reset password" variant="danger" onPress={handleResetPassword} disabled={loading || passwordReset.trim().length === 0} />
          </Card>
        ) : null}
      </KeyboardAwareScroll>

      <ActionBar>
        <Button title="Cancel" variant="secondary" onPress={goBack} disabled={loading} style={{ flex: 1 }} />
        <Button title={mode === "edit" ? "Save changes" : "Create employee"} onPress={handleSave} loading={loading} style={{ flex: 2 }} />
      </ActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  muted: { color: theme.muted, fontSize: 13 },
  label: { fontSize: 13, color: "#334155", fontWeight: "600" },
  errorText: { color: theme.danger, fontSize: 13 },
  profileButton: {
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { height: 56, width: 56, borderRadius: 20, backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.accent, fontWeight: "900", fontSize: 20 },
  identityName: { fontSize: 17, fontWeight: "800", color: theme.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  lastLocation: { backgroundColor: theme.field, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: theme.border, gap: 4 },
  locationValue: { fontSize: 15, fontWeight: "800", color: theme.text },
  subsection: { fontSize: 12, fontWeight: "800", color: theme.muted, textTransform: "uppercase", letterSpacing: 0.8 },
  locationItem: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  dot: { height: 10, width: 10, borderRadius: 5, backgroundColor: theme.accent, marginTop: 5 },
  locationTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
});