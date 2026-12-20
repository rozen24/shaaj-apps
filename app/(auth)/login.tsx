import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/hooks/useAuth";
import type { UserRole } from "@/types";

const roleOptions: UserRole[] = ["admin", "employee"];

export default function LoginScreen() {
  const { login, authLoading, error } = useAuth();
  const [role, setRole] = useState<UserRole>("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async () => {
    if (!email || !password) {
      Alert.alert("Missing info", "Enter both email and password");
      return;
    }

    try {
      await login(role, { email, password });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to log in";
      Alert.alert("Login failed", message);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Text style={styles.title}>Shaaj Plastic Industries</Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>

        <View style={styles.toggleGroup}>
          {roleOptions.map((option) => (
            <Pressable
              key={option}
              style={[styles.toggleItem, role === option && styles.toggleItemActive]}
              onPress={() => setRole(option)}
              disabled={authLoading}
            >
              <Text style={[styles.toggleLabel, role === option && styles.toggleLabelActive]}>
                {option === "admin" ? "Admin" : "Employee"}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@shaaj.com"
            value={email}
            onChangeText={setEmail}
            style={styles.input}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            secureTextEntry
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            style={styles.input}
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable style={[styles.button, authLoading && styles.buttonDisabled]} onPress={handleSubmit} disabled={authLoading}>
          <Text style={styles.buttonLabel}>{authLoading ? "Signing in..." : "Continue"}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  container: {
    flexGrow: 1,
    padding: 24,
    gap: 24,
    justifyContent: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    textAlign: "center",
    color: "#4b5563",
  },
  toggleGroup: {
    flexDirection: "row",
    borderRadius: 999,
    backgroundColor: "#e5e7eb",
    padding: 4,
  },
  toggleItem: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: "center",
  },
  toggleItemActive: {
    backgroundColor: "#111827",
  },
  toggleLabel: {
    color: "#4b5563",
    fontWeight: "500",
  },
  toggleLabelActive: {
    color: "#ffffff",
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    color: "#374151",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#ffffff",
  },
  error: {
    color: "#dc2626",
    textAlign: "center",
  },
  button: {
    backgroundColor: "#0f172a",
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonLabel: {
    color: "#ffffff",
    textAlign: "center",
    fontWeight: "600",
  },
});
