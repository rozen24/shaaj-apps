import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { API_BASE_URL, createProduct, fetchCategories, fetchProduct, updateProduct } from "@/api/client";
import { ImageChooserModal } from "@/components/ImageChooserModal";
import { Picker } from "@/components/Picker";
import { Screen } from "@/components/AdminPageUI";
import { useAuth } from "@/hooks/useAuth";
import type { Product } from "@/types";

const DEFAULT_HANGER_TYPE = "Garments";
const DEFAULT_MATERIAL = "Plastic";
const DEFAULT_SIZES = "S, M, L";
const SIZE_PRESETS = ["S", "M", "L", "XL", "XXL"];
const STATUS_OPTIONS = [
  { label: "Draft", value: "draft" },
  { label: "Published", value: "published" },
  { label: "Low stock", value: "low-stock" },
] as const;

type Status = (typeof STATUS_OPTIONS)[number]["value"];
type PickedImage = { uri: string; name?: string; type?: string };

const COLORS = {
  bg: "transparent",
  card: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  border: "#e2e8f0",
  primary: "#0f2b4c",
  accent: "#0e9f8e",
  accentSoft: "#d7f2ee",
  danger: "#dc2626",
  dangerSoft: "#fef2f2",
};

const parseCsv = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const normalizeAsset = (asset: PickedImage): { uri: string; name: string; type: string } => {
  const cleanUri = asset.uri;
  const lastSegment = cleanUri.split("/").pop()?.split("?")[0] || `product-${Date.now()}.jpg`;
  const ext = (lastSegment.includes(".") ? lastSegment.split(".").pop() : "jpg")!.toLowerCase();
  const mime =
    asset.type && asset.type.includes("/")
      ? asset.type
      : ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";
  const name = asset.name || (lastSegment.includes(".") ? lastSegment : `${lastSegment}.jpg`);
  return { uri: cleanUri, name, type: mime };
};

export default function AdminProductEditor() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[]; mode?: string | string[]; product?: string | string[] }>();
  const productIdParam = Array.isArray(params.id) ? params.id[0] : params.id;
  const modeParam = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const productParam = Array.isArray(params.product) ? params.product[0] : params.product;
  const productId = productIdParam;
  const mode = modeParam === "create" ? "create" : productId ? "edit" : "create";

  const initialProduct = useMemo<Product | null>(() => {
    if (!productParam) return null;
    try {
      return JSON.parse(productParam) as Product;
    } catch {
      return null;
    }
  }, [productParam]);

  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  useEffect(() => {
    if (mode === "edit" && !productId && !initialProduct) {
      router.replace("/(admin)/products");
    }
  }, [mode, productId, initialProduct, router]);

  const [loading, setLoading] = useState(false);
  const [existing, setExisting] = useState<Product | null>(initialProduct);
  const [categories, setCategories] = useState<{ label: string; value: string }[]>([]);

  const [name, setName] = useState(initialProduct?.name ?? "");
  const [slug, setSlug] = useState(initialProduct?.slug ?? "");
  const [hangerType, setHangerType] = useState(initialProduct?.hangerType ?? DEFAULT_HANGER_TYPE);
  const [code, setCode] = useState(initialProduct?.code ?? "");
  const [material, setMaterial] = useState(initialProduct?.material ?? DEFAULT_MATERIAL);
  const [category, setCategory] = useState(initialProduct?.category ?? "");
  const [summary, setSummary] = useState(initialProduct?.summary ?? "");
  const [sizes, setSizes] = useState((initialProduct?.sizes ?? []).join(", ") || DEFAULT_SIZES);
  const [highlights, setHighlights] = useState((initialProduct?.highlights ?? []).join(", "));
  const [status, setStatus] = useState<Status>((initialProduct?.status as Status) ?? "published");
  const [stock, setStock] = useState(String(initialProduct?.stock ?? 0));
  const [price, setPrice] = useState(initialProduct?.price !== undefined ? String(initialProduct.price) : "");
  const [imageUri, setImageUri] = useState<string | null>(initialProduct?.image ?? null);
  const [imageAsset, setImageAsset] = useState<PickedImage | null>(null);
  const [imageChooserOpen, setImageChooserOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ---------- Keyboard handling ----------
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollYRef = useRef(0);
  const keyboardTopRef = useRef<number | null>(null);
  const focusedNodeRef = useRef<ViewInstance | null>(null);
  const stockFieldRef = useRef<ViewInstance>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const revealFocused = useCallback(() => {
    const node = focusedNodeRef.current;
    const keyboardTop = keyboardTopRef.current;
    if (!node || keyboardTop == null) return;
    node.measureInWindow((_x, y, _w, h) => {
      const overflow = y + h + 20 - keyboardTop;
      if (overflow > 0) {
        scrollRef.current?.scrollTo({ y: scrollYRef.current + overflow, animated: true });
      }
    });
  }, []);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      keyboardTopRef.current = e.endCoordinates.screenY;
      setKeyboardHeight(e.endCoordinates.height);
      // wait for the extra bottom padding to render, then scroll the field into view
      setTimeout(revealFocused, 80);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTopRef.current = null;
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [revealFocused]);

  const handleFieldFocus = useCallback(
    (node: ViewInstance | null) => {
      focusedNodeRef.current = node;
      if (keyboardTopRef.current != null) setTimeout(revealFocused, 50);
    },
    [revealFocused],
  );

  const keyboardOpen = keyboardHeight > 0;

  // ---------- Helpers ----------
  const title = mode === "edit" ? "Edit product" : "New product";

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(admin)/products");
  }, [router]);

  const resolveImageUri = useCallback((raw?: string | null) => {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) {
      if (Platform.OS !== "web") {
        try {
          const parsed = new URL(trimmed);
          if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
            const apiBase = new URL(API_BASE_URL);
            parsed.protocol = apiBase.protocol;
            parsed.hostname = apiBase.hostname;
            parsed.port = apiBase.port;
            return parsed.toString().replace(/\/$/, "");
          }
        } catch {
          return trimmed;
        }
      }
      return trimmed;
    }
    if (trimmed.startsWith("file://") || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;
    if (trimmed.startsWith("/")) return `${API_BASE_URL}${trimmed}`;
    return `${API_BASE_URL}/${trimmed.replace(/^\/+/, "")}`;
  }, []);

  const applyProduct = useCallback(
    (p: Product) => {
      setName(p.name ?? "");
      setSlug(p.slug ?? "");
      setHangerType(p.hangerType ?? DEFAULT_HANGER_TYPE);
      setCode(p.code ?? "");
      setMaterial(p.material ?? DEFAULT_MATERIAL);
      setCategory(p.category ?? "");
      setSummary(p.summary ?? "");
      setSizes((p.sizes ?? []).join(", ") || DEFAULT_SIZES);
      setHighlights((p.highlights ?? []).join(", "));
      setStatus((p.status as Status) ?? "published");
      setStock(String(p.stock ?? 0));
      setPrice(p.price !== undefined ? String(p.price) : "");
      setImageUri(resolveImageUri(p.image ?? null));
      setImageAsset(null);
    },
    [resolveImageUri],
  );

  useEffect(() => {
    const loadCategories = async () => {
      if (!token) return;
      try {
        const cats = await fetchCategories(token);
        setCategories(cats.map((c) => ({ label: c.name, value: c.slug })));
        if (!category && cats.length > 0) setCategory(cats[0].slug);
      } catch (err) {
        console.error("Failed to load categories", err);
      }
    };
    loadCategories();
  }, [token, category]);

  useEffect(() => {
    if (initialProduct) {
      setExisting(initialProduct);
      applyProduct(initialProduct);
    }

    const load = async () => {
      if (mode !== "edit" || !productId || !token) return;
      setLoading(true);
      try {
        const found = await fetchProduct(token, productId);
        setExisting(found ?? null);
        if (found) applyProduct(found);
      } catch (err) {
        Alert.alert("Load failed", err instanceof Error ? err.message : "Unable to load product");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [initialProduct, mode, productId, token, applyProduct]);

  // ---------- Sizes chips ----------
  const selectedSizes = useMemo(() => parseCsv(sizes), [sizes]);
  const toggleSize = (size: string) => {
    const next = selectedSizes.includes(size)
      ? selectedSizes.filter((s) => s !== size)
      : [...selectedSizes, size];
    setSizes(next.join(", "));
  };

  // ---------- Stock stepper ----------
  const changeStock = (delta: number) => {
    const current = Number(stock) || 0;
    setStock(String(Math.max(0, current + delta)));
  };

  // ---------- Validation + save ----------
  const validate = () => {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Name is required";
    if (!hangerType.trim()) next.hangerType = "Hanger type is required";
    if (!code.trim()) next.code = "Code is required";
    if (!material.trim()) next.material = "Material is required";
    if (!category.trim()) next.category = "Select a category";
    if (!summary.trim()) next.summary = "Summary is required";
    if (mode === "create" && !imageAsset?.uri) next.image = "Product image is required";
    if (price.trim() && Number.isNaN(Number(price))) next.price = "Enter a valid number";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    if (!token) {
      Alert.alert("Missing session", "Please log in again");
      return;
    }
    if (mode === "edit" && !productId) {
      Alert.alert("Missing product", "Cannot update because the product id is missing");
      return;
    }
    if (!validate()) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    const selectedImage = imageAsset ? normalizeAsset(imageAsset) : null;
    const payload = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      hangerType: hangerType.trim(),
      code: code.trim(),
      material: material.trim(),
      category: category.trim(),
      summary: summary.trim(),
      sizes: parseCsv(sizes),
      highlights: parseCsv(highlights),
      status,
      stock: Number(stock) || 0,
      price: price.trim() ? Number(price) : undefined,
    };

    setLoading(true);
    try {
      if (mode === "create") {
        await createProduct(token, { ...payload, image: selectedImage! });
      } else {
        if (!productId) return;
        await updateProduct(token, productId, { ...payload, image: selectedImage });
      }
      goBack();
    } catch (err) {
      Alert.alert("Save failed", err instanceof Error ? err.message : "Unable to save");
    } finally {
      setLoading(false);
    }
  };

  const errorList = Object.values(errors);

  return (
    <Screen edges={["top", "left", "right", "bottom"]}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.iconButton}
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
        >
          <Text style={styles.iconButtonLabel}>‹</Text>
        </Pressable>
        <View style={styles.topBarTitle}>
          <Text style={styles.eyebrow}>Admin · Products</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
        <View style={[styles.statusPill, status === "published" && styles.statusPillLive]}>
          <Text style={[styles.statusPillLabel, status === "published" && styles.statusPillLabelLive]}>
            {STATUS_OPTIONS.find((s) => s.value === status)?.label}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.container, { paddingBottom: keyboardOpen ? keyboardHeight + 32 : 120 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
        }}
      >
        {mode === "edit" && !existing ? <Text style={styles.muted}>Loading product…</Text> : null}

        {errorList.length > 0 ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerTitle}>Please fix {errorList.length} field{errorList.length > 1 ? "s" : ""}</Text>
            <Text style={styles.errorBannerText}>{errorList.join(" • ")}</Text>
          </View>
        ) : null}

        {/* Image */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Product image</Text>
          <Pressable
            style={[styles.imageDrop, errors.image ? styles.imageDropError : null]}
            onPress={() => setImageChooserOpen(true)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Choose product image"
          >
            {imageUri ? (
              <>
                <Image source={{ uri: imageUri }} style={styles.imagePreview} resizeMode="cover" />
                <View style={styles.imageChangeBadge}>
                  <Text style={styles.imageChangeLabel}>Change</Text>
                </View>
              </>
            ) : (
              <View style={styles.imageEmpty}>
                <View style={styles.imageEmptyIcon}>
                  <Text style={styles.imageEmptyPlus}>+</Text>
                </View>
                <Text style={styles.imageEmptyTitle}>Add product photo</Text>
                <Text style={styles.imageEmptyHint}>Square image works best</Text>
              </View>
            )}
          </Pressable>
          {errors.image ? <Text style={styles.errorText}>{errors.image}</Text> : null}
        </View>

        {/* Basic info */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Basic info</Text>
          <Field label="Name" required value={name} onChangeText={setName} disabled={loading} error={errors.name} onFocusField={handleFieldFocus} placeholder="e.g., Premium shirt hanger" />
          <View style={styles.row}>
            <View style={styles.rowItem}>
              <Field label="Code" required value={code} onChangeText={setCode} disabled={loading} error={errors.code} onFocusField={handleFieldFocus} placeholder="HGR-001" />
            </View>
            <View style={styles.rowItem}>
              <Field label="Slug" value={slug} onChangeText={setSlug} disabled={loading} onFocusField={handleFieldFocus} placeholder="auto" autoCapitalize="none" />
            </View>
          </View>
          <Picker
            label="Category"
            value={category}
            options={categories}
            onSelect={setCategory}
            disabled={loading}
            placeholder="Select a category"
          />
          {errors.category ? <Text style={styles.errorText}>{errors.category}</Text> : null}
          <Field label="Summary" required value={summary} onChangeText={setSummary} disabled={loading} error={errors.summary} onFocusField={handleFieldFocus} multiline placeholder="Short description shown to customers" />
        </View>

        {/* Specs */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Specifications</Text>
          <View style={styles.row}>
            <View style={styles.rowItem}>
              <Field label="Hanger type" required value={hangerType} onChangeText={setHangerType} disabled={loading} error={errors.hangerType} onFocusField={handleFieldFocus} />
            </View>
            <View style={styles.rowItem}>
              <Field label="Material" required value={material} onChangeText={setMaterial} disabled={loading} error={errors.material} onFocusField={handleFieldFocus} />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Sizes</Text>
            <View style={styles.chipRow}>
              {SIZE_PRESETS.map((size) => {
                const active = selectedSizes.includes(size);
                return (
                  <Pressable
                    key={size}
                    onPress={() => toggleSize(size)}
                    disabled={loading}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>{size}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Field label="Sizes (comma separated)" value={sizes} onChangeText={setSizes} disabled={loading} onFocusField={handleFieldFocus} placeholder="e.g., S, M, L, XL" />
          <Field label="Highlights (comma separated)" value={highlights} onChangeText={setHighlights} disabled={loading} onFocusField={handleFieldFocus} placeholder="Precision molding, Fast sampling" />
        </View>

        {/* Pricing & stock */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Pricing & inventory</Text>
          <Field label="Price (optional)" value={price} onChangeText={setPrice} disabled={loading} error={errors.price} onFocusField={handleFieldFocus} keyboardType="numeric" placeholder="0" />

          <View ref={stockFieldRef} collapsable={false} style={styles.fieldGroup}>
            <Text style={styles.label}>Stock</Text>
            <View style={styles.stepper}>
              <Pressable style={styles.stepperButton} onPress={() => changeStock(-1)} disabled={loading}>
                <Text style={styles.stepperButtonLabel}>−</Text>
              </Pressable>
              <TextInput
                value={stock}
                onChangeText={(v) => setStock(v.replace(/[^0-9]/g, ""))}
                keyboardType="numeric"
                editable={!loading}
                style={styles.stepperInput}
                onFocus={() => handleFieldFocus(stockFieldRef.current)}
                selectTextOnFocus
              />
              <Pressable style={styles.stepperButton} onPress={() => changeStock(1)} disabled={loading}>
                <Text style={styles.stepperButtonLabel}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Status</Text>
            <View style={styles.segment}>
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setStatus(opt.value)}
                    disabled={loading}
                    style={[styles.segmentItem, active && styles.segmentItemActive]}
                  >
                    <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{opt.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky action bar (hidden while typing so inputs stay visible) */}
      {!keyboardOpen && !imageChooserOpen ? (
        <View style={styles.actionBar}>
          <Pressable style={[styles.secondaryButton, styles.actionCancel]} onPress={goBack} disabled={loading}>
            <Text style={styles.secondaryButtonLabel}>Cancel</Text>
          </Pressable>
          <Pressable
            style={[styles.primaryButton, styles.actionSave, loading && styles.buttonDisabled]}
            onPress={handleSave}
            disabled={loading}
          >
            <Text style={styles.primaryButtonLabel}>
              {loading ? "Saving…" : mode === "edit" ? "Save changes" : "Create product"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <ImageChooserModal
        visible={imageChooserOpen}
        title="Select Product Image"
        aspect={[1, 1]}
        initialPreview={imageUri ?? null}
        onClose={() => setImageChooserOpen(false)}
        onConfirm={(asset) => {
          setImageUri(asset.uri);
          setImageAsset(asset);
          setErrors((prev) => {
            const { image: _image, ...rest } = prev;
            return rest;
          });
          setImageChooserOpen(false);
        }}
      />
    </Screen>
  );
}

function Field({
  label,
  value,
  onChangeText,
  disabled,
  keyboardType,
  multiline,
  placeholder,
  required,
  error,
  autoCapitalize,
  onFocusField,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  disabled: boolean;
  keyboardType?: "default" | "numeric";
  multiline?: boolean;
  placeholder?: string;
  required?: boolean;
  error?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  onFocusField?: (node: ViewInstance | null) => void;
}) {
  const boxRef = useRef<ViewInstance>(null);
  const [focused, setFocused] = useState(false);

  return (
    <View ref={boxRef} collapsable={false} style={styles.fieldGroup}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          focused && styles.inputFocused,
          !!error && styles.inputError,
          disabled && styles.inputDisabled,
        ]}
        editable={!disabled}
        keyboardType={keyboardType ?? "default"}
        multiline={Boolean(multiline)}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        autoCapitalize={autoCapitalize}
        onFocus={() => {
          setFocused(true);
          onFocusField?.(boxRef.current);
        }}
        onBlur={() => setFocused(false)}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },

  // Top bar
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: COLORS.bg,
  },
  iconButton: {
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconButtonLabel: { fontSize: 26, lineHeight: 28, color: COLORS.text, marginTop: -2 },
  topBarTitle: { flex: 1 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.2, color: COLORS.muted, fontSize: 11, fontWeight: "600" },
  title: { fontSize: 22, fontWeight: "800", color: COLORS.text, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "#e2e8f0" },
  statusPillLive: { backgroundColor: "#dcfce7" },
  statusPillLabel: { fontSize: 12, fontWeight: "700", color: COLORS.muted },
  statusPillLabelLive: { color: "#15803d" },

  container: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
  muted: { color: COLORS.muted },

  // Cards
  card: {
    backgroundColor: COLORS.card,
    padding: 16,
    borderRadius: 20,
    gap: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: COLORS.text },

  // Error banner
  errorBanner: { backgroundColor: COLORS.dangerSoft, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: "#fecaca", gap: 4 },
  errorBannerTitle: { color: COLORS.danger, fontWeight: "800", fontSize: 13 },
  errorBannerText: { color: "#991b1b", fontSize: 12 },
  errorText: { color: COLORS.danger, fontSize: 12, marginTop: 2 },

  // Image
  imageDrop: {
    height: 200,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  imageDropError: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerSoft },
  imagePreview: { width: "100%", height: "100%" },
  imageChangeBadge: {
    position: "absolute",
    right: 10,
    bottom: 10,
    backgroundColor: "rgba(15,23,42,0.8)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  imageChangeLabel: { color: "#fff", fontWeight: "700", fontSize: 12 },
  imageEmpty: { alignItems: "center", gap: 6 },
  imageEmptyIcon: {
    height: 48,
    width: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  imageEmptyPlus: { fontSize: 26, color: COLORS.accent, marginTop: -2 },
  imageEmptyTitle: { fontWeight: "700", color: COLORS.text },
  imageEmptyHint: { color: COLORS.muted, fontSize: 12 },

  // Fields
  row: { flexDirection: "row", gap: 12 },
  rowItem: { flex: 1 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, color: "#334155", fontWeight: "600" },
  required: { color: COLORS.danger },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: "#f8fafc",
    fontSize: 15,
    color: COLORS.text,
  },
  inputFocused: { borderColor: COLORS.accent, backgroundColor: "#ffffff" },
  inputError: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerSoft },
  inputDisabled: { opacity: 0.6 },
  inputMultiline: { minHeight: 96, textAlignVertical: "top" },

  // Chips
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#f8fafc",
  },
  chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipLabel: { fontWeight: "700", color: "#334155" },
  chipLabelActive: { color: "#fff" },

  // Stepper
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepperButton: {
    height: 44,
    width: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#f8fafc",
  },
  stepperButtonLabel: { fontSize: 22, color: COLORS.text, marginTop: -2 },
  stepperInput: {
    flex: 1,
    height: 44,
    textAlign: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.text,
  },

  // Segmented status
  segment: { flexDirection: "row", backgroundColor: "#f1f5f9", borderRadius: 12, padding: 4, gap: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center" },
  segmentItemActive: { backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  segmentLabel: { fontWeight: "600", color: COLORS.muted, fontSize: 13 },
  segmentLabelActive: { color: COLORS.text, fontWeight: "800" },

  // Action bar
  actionBar: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  actionCancel: { flex: 1, alignItems: "center" },
  actionSave: { flex: 2, alignItems: "center" },
  primaryButton: { backgroundColor: COLORS.primary, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14 },
  primaryButtonLabel: { color: "#fff", fontWeight: "800", fontSize: 15 },
  secondaryButton: { borderWidth: 1, borderColor: "#cbd5e1", paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, backgroundColor: "#fff" },
  secondaryButtonLabel: { color: COLORS.text, fontWeight: "700", fontSize: 15 },
  buttonDisabled: { opacity: 0.6 },
});