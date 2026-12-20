import { Stack } from "expo-router";

export default function ClientsLayout() {
  return (
    <Stack>
      <Stack.Screen 
        name="index" 
        options={{ 
          title: "My Clients",
          headerShown: true 
        }} 
      />
      <Stack.Screen 
        name="add" 
        options={{ 
          title: "Add Client",
          presentation: "modal",
          headerShown: true 
        }} 
      />
      <Stack.Screen 
        name="[id]" 
        options={{ 
          title: "Client Details",
          headerShown: true 
        }} 
      />
    </Stack>
  );
}
