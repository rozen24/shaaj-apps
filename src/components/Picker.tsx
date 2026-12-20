import { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from "react-native";
import { Modal } from "@/components/Modal";

export type PickerOption = { label: string; value: string };

export function Picker({
  label,
  value,
  options,
  onSelect,
  placeholder = "Select an option",
  disabled = false,
}: {
  label?: string;
  value: string;
  options: PickerOption[];
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const selectedLabel = options.find((opt) => opt.value === value)?.label || placeholder;

  return (
    <>
      <View style={styles.container}>
        {label && <Text style={styles.label}>{label}</Text>}
        <TouchableOpacity
          style={[styles.button, disabled && styles.buttonDisabled]}
          onPress={() => setModalOpen(true)}
          disabled={disabled}
        >
          <Text style={[styles.buttonText, !value && styles.placeholderText]}>
            {selectedLabel}
          </Text>
          <Text style={styles.chevron}>▼</Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={label || "Select"}
      >
        <FlatList
          data={options}
          style={styles.optionsList}
          keyExtractor={(item) => item.value}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.option, value === item.value && styles.optionSelected]}
              onPress={() => {
                onSelect(item.value);
                setModalOpen(false);
              }}
            >
              <Text
                style={[
                  styles.optionText,
                  value === item.value && styles.optionTextSelected,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          )}
          keyboardShouldPersistTaps="handled"
        />
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 12, gap: 6 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#ffffff",
  },
  buttonDisabled: { opacity: 0.6, backgroundColor: "#f3f4f6" },
  buttonText: { fontSize: 16, color: "#111827" },
  placeholderText: { color: "#9ca3af" },
  chevron: { color: "#6b7280", fontSize: 12 },
  option: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  optionSelected: { backgroundColor: "#f0fdf4" },
  optionsList: { maxHeight: 300 },
  optionText: { fontSize: 16, color: "#111827" },
  optionTextSelected: { color: "#16a34a", fontWeight: "600" },
});
