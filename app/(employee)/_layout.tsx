import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/hooks/useAuth";

export default function EmployeeLayout() {
  const { isAuthenticated, initializing, role } = useAuth();

  if (initializing) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  if (role !== "employee") {
    return <Redirect href="/(admin)" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
