import { View, StyleSheet, ViewStyle, Platform } from "react-native";
import { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  style?: ViewStyle;
};

export function Card({ children, style }: CardProps) {
  const shadowStyle =
    Platform.OS === "web"
      ? { boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 3,
        };
  return <View style={[styles.card, shadowStyle as ViewStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
});
