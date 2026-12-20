import { useEffect, useState, useMemo } from "react";
import { View, Text, Image, StyleSheet, TouchableOpacity, Alert, Platform } from "react-native";
import { API_BASE_URL } from "@/api/client";
import * as ImagePicker from "expo-image-picker";
import { Modal } from "@/components/Modal";

export type PickedImage = { uri: string; name?: string; type?: string };

export function ImageChooserModal({
  visible,
  title = "Select Image",
  aspect = [1, 1] as [number, number],
  initialPreview = null,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title?: string;
  aspect?: [number, number];
  initialPreview?: PickedImage | string | null;
  onClose: () => void;
  onConfirm: (asset: PickedImage) => void;
}) {
  const [preview, setPreview] = useState<PickedImage | null>(
    typeof initialPreview === "string" ? { uri: initialPreview } : initialPreview ?? null
  );

  // Keep preview in sync with any externally provided initialPreview so
  // edit-mode images are shown immediately when the chooser is opened.
  useEffect(() => {
    if (typeof initialPreview === "string") {
      setPreview({ uri: initialPreview });
    } else {
      setPreview(initialPreview ?? null);
    }
  }, [initialPreview]);

  const handleChooseLibrary = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission required", "Please allow photo library access to continue.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;
      setPreview({ uri: asset.uri, name: (asset as any).fileName ?? "image.jpg", type: (asset as any).mimeType ?? "image/jpeg" });
    } catch (e) {
      Alert.alert("Image error", "Unable to pick image. Please try again.");
    }
  };

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission required", "Please allow camera access to continue.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({ quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;
      setPreview({ uri: asset.uri, name: (asset as any).fileName ?? "photo.jpg", type: (asset as any).mimeType ?? "image/jpeg" });
    } catch (e) {
      Alert.alert("Camera error", "Unable to open camera. Please try again.");
    }
  };

  return (
    <Modal visible={visible} onClose={onClose} title={title}>
      {preview ? (
        <View style={styles.previewWrap}>
          {/* Ensure web uses the API host for server-stored uploads */}
          <Image
            source={{ uri: (() => {
              try {
                if (Platform.OS === "web" && preview.uri && preview.uri.startsWith("/")) {
                  return `${API_BASE_URL}${preview.uri}`;
                }
              } catch {}
              return preview.uri;
            })() }}
            style={styles.previewImage}
          />
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.button, styles.previewButton, styles.secondary]} onPress={() => setPreview(null)}>
              <Text style={styles.secondaryText}>Choose Another</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.previewButton, styles.primary]}
              onPress={() => {
                onConfirm(preview);
                setTimeout(onClose, 0);
              }}
            >
              <Text style={styles.primaryText}>Upload</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.cancelAlone} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.choicesWrap}>
          <TouchableOpacity style={[styles.button, styles.primary]} onPress={handleChooseLibrary}>
            <Text style={styles.primaryText}>Choose from Library</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.secondary]} onPress={handleTakePhoto}>
            <Text style={styles.secondaryText}>Take Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelAlone} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  choicesWrap: { gap: 12 },
  previewWrap: { gap: 12, alignItems: "center" },
  previewImage: { width: "100%", height: 220, borderRadius: 12 },
  actionsRow: { flexDirection: "row", gap: 12, width: "100%" },
  button: { paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  previewButton: { flex: 1 },
  primary: { backgroundColor: "#111827" },
  primaryText: { color: "#fff", fontWeight: "700" },
  secondary: { borderWidth: 1, borderColor: "#d1d5db", backgroundColor: "#fff" },
  secondaryText: { color: "#111827", fontWeight: "700" },
  cancelAlone: { alignSelf: "center", paddingVertical: 6, paddingHorizontal: 8 },
  cancelText: { color: "#6b7280", fontWeight: "600" },
});
