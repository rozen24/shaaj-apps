import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { RefreshControlProps, ScrollViewInstance, StyleProp, TextInputProps, ViewInstance, ViewStyle } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */
export const theme = {
  bg: "#f4f5f7",
  card: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  border: "#e2e8f0",
  field: "#f8fafc",
  primary: "#111827",
  accent: "#4f46e5",
  accentSoft: "#eef2ff",
  success: "#15803d",
  successSoft: "#dcfce7",
  warning: "#b45309",
  warningSoft: "#fef3c7",
  danger: "#dc2626",
  dangerSoft: "#fef2f2",
};

/* ------------------------------------------------------------------ */
/* Keyboard handling                                                   */
/* ------------------------------------------------------------------ */
const FocusContext = createContext<(node: ViewInstance | null) => void>(() => {});

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/**
 * ScrollView that adds bottom padding equal to the keyboard height and scrolls
 * the focused <TextField /> just above the keyboard.
 */
export function KeyboardAwareScroll({
  children,
  contentContainerStyle,
  style,
  refreshControl,
  bottomPadding = 120,
}: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  bottomPadding?: number;
}) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const focused = useRef<ViewInstance | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const reveal = useCallback(() => {
    const node = focused.current;
    const top = keyboardTop.current;
    if (!node || top == null) return;
    node.measureInWindow((_x, y, _w, h) => {
      const overflow = y + h + 20 - top;
      if (overflow > 0) scrollRef.current?.scrollTo({ y: scrollY.current + overflow, animated: true });
    });
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      keyboardTop.current = e.endCoordinates.screenY;
      setKeyboardHeight(e.endCoordinates.height);
      setTimeout(reveal, 80);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTop.current = null;
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [reveal]);

  const onFocusField = useCallback(
    (node: ViewInstance | null) => {
      focused.current = node;
      if (keyboardTop.current != null) setTimeout(reveal, 50);
    },
    [reveal],
  );

  return (
    <FocusContext.Provider value={onFocusField}>
      <ScrollView
        ref={scrollRef}
        style={style}
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        contentContainerStyle={[
          { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
          contentContainerStyle,
          { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 32 : bottomPadding },
        ]}
      >
        {children}
      </ScrollView>
    </FocusContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Layout pieces                                                       */
/* ------------------------------------------------------------------ */
export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  onBack,
  right,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={s.header}>
      {onBack ? (
        <Pressable style={s.backButton} onPress={onBack} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back">
          <MaterialCommunityIcons name="chevron-left" size={26} color={theme.text} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
        <Text style={s.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.card, style]}>
      {title ? <Text style={s.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function EmptyState({ icon = "tray-remove", title, text }: { icon?: string; title: string; text?: string }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <MaterialCommunityIcons name={icon as any} size={30} color={theme.accent} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      {text ? <Text style={s.emptyText}>{text}</Text> : null}
    </View>
  );
}

type Tone = "success" | "warning" | "danger" | "neutral" | "info";
const TONES: Record<Tone, { bg: string; fg: string }> = {
  success: { bg: theme.successSoft, fg: theme.success },
  warning: { bg: theme.warningSoft, fg: theme.warning },
  danger: { bg: theme.dangerSoft, fg: theme.danger },
  neutral: { bg: "#e2e8f0", fg: theme.muted },
  info: { bg: theme.accentSoft, fg: theme.accent },
};

export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[s.badge, { backgroundColor: t.bg }]}>
      <Text style={[s.badgeLabel, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */
export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    primary: { bg: theme.primary, fg: "#fff", border: theme.primary },
    secondary: { bg: "#fff", fg: theme.text, border: "#cbd5e1" },
    danger: { bg: theme.dangerSoft, fg: theme.danger, border: "#fecaca" },
    ghost: { bg: "transparent", fg: theme.accent, border: "transparent" },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={[
        s.button,
        small && s.buttonSmall,
        { backgroundColor: palette.bg, borderColor: palette.border },
        off && { opacity: 0.6 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <Text style={[s.buttonLabel, small && { fontSize: 13 }, { color: palette.fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, disabled }: { label: string; active?: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipLabel, active && s.chipLabelActive]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={s.segment}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <Pressable key={opt.value} disabled={disabled} onPress={() => onChange(opt.value)} style={[s.segmentItem, active && s.segmentItemActive]}>
            <Text style={[s.segmentLabel, active && s.segmentLabelActive]} numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TextField({
  label,
  required,
  error,
  hint,
  disabled,
  multiline,
  style,
  ...rest
}: TextInputProps & { label?: string; required?: boolean; error?: string; hint?: string; disabled?: boolean }) {
  const onFocusField = useContext(FocusContext);
  const boxRef = useRef<ViewInstance>(null);
  const [focused, setFocused] = useState(false);

  return (
    <View ref={boxRef} collapsable={false} style={{ gap: 6 }}>
      {label ? (
        <Text style={s.label}>
          {label}
          {required ? <Text style={{ color: theme.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <TextInput
        {...rest}
        multiline={multiline}
        editable={!disabled}
        placeholderTextColor="#94a3b8"
        onFocus={(e) => {
          setFocused(true);
          onFocusField(boxRef.current);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          s.input,
          multiline && { minHeight: 96, textAlignVertical: "top" },
          focused && { borderColor: theme.accent, backgroundColor: "#fff" },
          !!error && { borderColor: theme.danger, backgroundColor: theme.dangerSoft },
          disabled && { opacity: 0.6 },
          style,
        ]}
      />
      {error ? <Text style={s.error}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function SearchBar({ value, onChangeText, placeholder }: { value: string; onChangeText: (v: string) => void; placeholder?: string }) {
  return (
    <View style={s.search}>
      <MaterialCommunityIcons name="magnify" size={20} color={theme.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? "Search"}
        placeholderTextColor="#94a3b8"
        style={s.searchInput}
        returnKeyType="search"
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} hitSlop={8}>
          <MaterialCommunityIcons name="close-circle" size={18} color="#94a3b8" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Sticky bottom bar that hides while the keyboard is open. */
export function ActionBar({ children }: { children: ReactNode }) {
  const keyboardOpen = useKeyboardVisible();
  if (keyboardOpen) return null;
  return <View style={s.actionBar}>{children}</View>;
}

/* ------------------------------------------------------------------ */
/* Bottom sheet (replaces the old Modal for forms & menus)             */
/* ------------------------------------------------------------------ */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <RNModal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={s.sheetRoot} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetHandle} />
          <View style={s.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={s.sheetClose}>
              <MaterialCommunityIcons name="close" size={20} color={theme.muted} />
            </Pressable>
          </View>
          <KeyboardAwareScroll style={{ flexGrow: 0 }} bottomPadding={16} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8 }}>
            {children}
          </KeyboardAwareScroll>
          {footer ? <View style={s.sheetFooter}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/* ------------------------------------------------------------------ */
const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backButton: {
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.2, color: theme.muted, fontSize: 11, fontWeight: "600" },
  title: { fontSize: 22, fontWeight: "800", color: theme.text, marginTop: 2 },
  subtitle: { color: theme.muted, fontSize: 13, marginTop: 2 },

  card: { backgroundColor: theme.card, padding: 16, borderRadius: 20, gap: 14, borderWidth: 1, borderColor: theme.border },
  cardTitle: { fontSize: 15, fontWeight: "800", color: theme.text },

  empty: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
  emptyIcon: { height: 64, width: 64, borderRadius: 22, backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: theme.text, marginTop: 4 },
  emptyText: { color: theme.muted, textAlign: "center", fontSize: 13, lineHeight: 19 },

  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
  badgeLabel: { fontSize: 11, fontWeight: "800", textTransform: "capitalize" },

  button: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  buttonSmall: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12 },
  buttonLabel: { fontWeight: "800", fontSize: 15 },

  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: "#fff" },
  chipActive: { backgroundColor: theme.accent, borderColor: theme.accent },
  chipLabel: { fontWeight: "700", color: "#334155", fontSize: 13 },
  chipLabelActive: { color: "#fff" },

  segment: { flexDirection: "row", backgroundColor: "#f1f5f9", borderRadius: 12, padding: 4, gap: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center" },
  segmentItemActive: { backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  segmentLabel: { fontWeight: "600", color: theme.muted, fontSize: 13 },
  segmentLabelActive: { color: theme.text, fontWeight: "800" },

  label: { fontSize: 13, color: "#334155", fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: theme.field,
    fontSize: 15,
    color: theme.text,
  },
  error: { color: theme.danger, fontSize: 12 },
  hint: { color: theme.muted, fontSize: 12 },

  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 15, color: theme.text, paddingVertical: 0 },

  actionBar: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: theme.card, borderTopWidth: 1, borderTopColor: theme.border },

  sheetRoot: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.45)" },
  sheet: { backgroundColor: theme.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "90%", paddingBottom: 12 },
  sheetHandle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginTop: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 6 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: theme.text },
  sheetClose: { height: 32, width: 32, borderRadius: 16, backgroundColor: "#f1f5f9", alignItems: "center", justifyContent: "center" },
  sheetFooter: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border },
});
