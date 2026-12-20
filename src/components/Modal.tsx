import { Keyboard, Modal as RNModal, View, Text, Pressable, StyleSheet, ViewStyle } from "react-native";
import { ReactNode } from "react";

type ModalProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  style?: ViewStyle;
  fullScreen?: boolean;
};

export function Modal({ visible, onClose, title, children, style, fullScreen = false }: ModalProps) {
  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => {
        Keyboard.dismiss();
      }}
    >
      <View style={[styles.overlay, fullScreen && styles.overlayFullScreen]}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.modal, fullScreen && styles.modalFullScreen, style]}>
          {title && (
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <Pressable onPress={onClose} style={styles.closeButton}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
          )}
          <View style={[styles.content, fullScreen && styles.contentFullScreen]}>{children}</View>
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  overlayFullScreen: {
    padding: 0,
    justifyContent: "flex-start",
    alignItems: "stretch",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 16,
    width: "100%",
    maxWidth: 500,
    maxHeight: "90%",
  },
  modalFullScreen: {
    flex: 1,
    maxWidth: "100%",
    maxHeight: "100%",
    borderRadius: 0,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    color: "#111827",
  },
  closeButton: {
    padding: 4,
  },
  closeText: {
    fontSize: 24,
    color: "#6B7280",
  },
  content: { padding: 16 },
  contentFullScreen: { flex: 1 },
});
