import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, StatusBar, Text, View } from "react-native";
import { useAuth } from "@/hooks/useAuth";
import { GradientBackground, theme } from "@/components/AdminPageUI";

export default function AdminLayout() {
  const { isAuthenticated, initializing, role } = useAuth();

  if (initializing) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
        <GradientBackground />
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={{ color: theme.muted, fontWeight: "600" }}>Loading admin…</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  if (role !== "admin") {
    return <Redirect href="/(employee)" />;
  }

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          // Each screen paints its own gradient via <Screen/>; this only avoids a white flash.
          contentStyle: { backgroundColor: theme.bg },
        }}
      />
    </>
  );
}