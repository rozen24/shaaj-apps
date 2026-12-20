import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Image, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { EllipsisVertical, PackageOpen, Plus } from "lucide-react-native";
import { API_BASE_URL, createCategory, deleteProduct, fetchProducts } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import type { Product } from "@/types";
import { Badge, Button, Chip, EmptyState, GradientFab, ScreenHeader, SearchBar, Sheet, TextField, theme, Screen } from "@/components/AdminPageUI";
import { resolveServerImage } from "@/utils/normalizeAsset";

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

const FILTERS = [
  { label: "All", value: "all" },
  { label: "Published", value: "published" },
  { label: "Draft", value: "draft" },
  { label: "Low stock", value: "low-stock" },
] as const;

const toneFor = (status?: string) => (status === "published" ? "success" : status === "low-stock" ? "warning" : "neutral");

export default function AdminProductsScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");

  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ name: "", slug: "", description: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [categorySubmitting, setCategorySubmitting] = useState(false);

  const [menuProduct, setMenuProduct] = useState<Product | null>(null);

  const goBack = useCallback(() => {
    if (router.canGoBack()) return router.back();
    router.replace("/(admin)");
  }, [router]);

  const load = useCallback(async () => {
    if (!token) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setItems(await fetchProducts(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      if (filter !== "all" && p.status !== filter) return false;
      if (!q) return true;
      return [p.name, p.code, p.category].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [items, query, filter]);

  const performDelete = async (product: Product) => {
    if (!token) return Alert.alert("Missing session", "Please sign in again");
    try {
      await deleteProduct(token, product.id);
      setItems((prev) => prev.filter((p) => p.id !== product.id));
    } catch (err) {
      Alert.alert("Delete failed", err instanceof Error ? err.message : "Unable to delete");
    }
  };

  const confirmDelete = (product: Product) => {
    setMenuProduct(null);
    Alert.alert("Delete product", `Delete "${product.name}"? This cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void performDelete(product) },
    ]);
  };

  const openEditor = (product: Product) => {
    setMenuProduct(null);
    router.push({ pathname: "/(admin)/product", params: { id: product.id, mode: "edit", product: JSON.stringify(product) } });
  };

  const closeCategory = () => {
    setCategoryOpen(false);
    setCategoryForm({ name: "", slug: "", description: "" });
    setSlugTouched(false);
  };

  const handleAddCategory = async () => {
    Keyboard.dismiss();
    if (!categoryForm.name.trim()) return Alert.alert("Validation", "Category name is required");
    if (!token) return Alert.alert("Missing session", "Please sign in again");
    setCategorySubmitting(true);
    try {
      await createCategory(token, {
        name: categoryForm.name.trim(),
        slug: categoryForm.slug || slugify(categoryForm.name),
        description: categoryForm.description || undefined,
      });
      Alert.alert("Success", `${categoryForm.name} is now available for products`);
      closeCategory();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Failed to save category");
    } finally {
      setCategorySubmitting(false);
    }
  };

  return (
    <Screen edges={["top", "left", "right"]}>
      <ScreenHeader
        eyebrow="Admin"
        title="Products"
        subtitle={`${items.length} item${items.length === 1 ? "" : "s"} in catalog`}
        onBack={goBack}
        right={<Button small variant="secondary" title="+ Category" onPress={() => setCategoryOpen(true)} disabled={!token} />}
      />

      <View style={styles.toolbar}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search name, code or category" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => (
            <Chip key={f.value} label={f.label} active={filter === f.value} onPress={() => setFilter(f.value)} />
          ))}
        </ScrollView>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} colors={[theme.accent]} />}
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              icon={PackageOpen}
              title={items.length === 0 ? "No products yet" : "No matching products"}
              text={items.length === 0 ? "Tap “Add product” to create your first catalog item." : "Try a different search or filter."}
            />
          )
        }
        renderItem={({ item }) => {
          const uri = resolveServerImage(API_BASE_URL, item.image);
          return (
            <Pressable style={styles.row} onPress={() => openEditor(item)}>
              {uri ? <Image source={{ uri }} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbFallback]} />}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[item.category, item.code].filter(Boolean).join(" · ") || "—"}
                </Text>
                <View style={styles.rowBottom}>
                  <Badge label={item.status ?? "draft"} tone={toneFor(item.status)} />
                  <Text style={styles.stock}>
                    {item.price !== undefined && item.price !== null ? `৳${item.price}  ·  ` : ""}
                    {item.stock ?? 0} in stock
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setMenuProduct(item)} hitSlop={12} style={styles.more} accessibilityLabel={`More actions for ${item.name}`}>
                <EllipsisVertical size={22} color={theme.muted} strokeWidth={2.4} />
              </Pressable>
            </Pressable>
          );
        }}
      />

      <GradientFab
        label="Add product"
        icon={Plus}
        disabled={!token}
        onPress={() => router.push({ pathname: "/(admin)/product", params: { mode: "create" } })}
      />

      {/* Row actions */}
      <Sheet visible={!!menuProduct} onClose={() => setMenuProduct(null)} title={menuProduct?.name ?? "Actions"} subtitle={menuProduct?.category ?? undefined}>
        <View style={{ gap: 10, paddingBottom: 8 }}>
          <Button title="Edit product" onPress={() => menuProduct && openEditor(menuProduct)} />
          <Button title="Delete product" variant="danger" onPress={() => menuProduct && confirmDelete(menuProduct)} />
          <Button title="Cancel" variant="secondary" onPress={() => setMenuProduct(null)} />
        </View>
      </Sheet>

      {/* Create category */}
      <Sheet
        visible={categoryOpen}
        onClose={closeCategory}
        title="New category"
        subtitle="Available instantly in the product form"
        footer={
          <>
            <Button title="Cancel" variant="secondary" onPress={closeCategory} disabled={categorySubmitting} style={{ flex: 1 }} />
            <Button title="Save category" onPress={() => void handleAddCategory()} loading={categorySubmitting} style={{ flex: 2 }} />
          </>
        }
      >
        <TextField
          label="Name"
          required
          value={categoryForm.name}
          placeholder="e.g., Shirts"
          onChangeText={(name) => setCategoryForm((p) => ({ ...p, name, slug: slugTouched ? p.slug : slugify(name) }))}
        />
        <TextField
          label="Slug"
          value={categoryForm.slug}
          autoCapitalize="none"
          placeholder="auto-generated"
          onChangeText={(slug) => {
            setSlugTouched(true);
            setCategoryForm((p) => ({ ...p, slug: slugify(slug) }));
          }}
        />
        <TextField
          label="Description"
          multiline
          value={categoryForm.description}
          placeholder="Optional description"
          onChangeText={(description) => setCategoryForm((p) => ({ ...p, description }))}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  toolbar: { paddingHorizontal: 16, gap: 10, paddingBottom: 10 },
  list: { paddingHorizontal: 16, paddingBottom: 160, gap: 10 },
  error: { color: theme.danger, fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
  },
  thumb: { height: 64, width: 64, borderRadius: 14, backgroundColor: "#e2e8f0" },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  name: { fontSize: 15, fontWeight: "800", color: theme.text },
  meta: { fontSize: 12, color: theme.muted },
  rowBottom: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  stock: { fontSize: 12, color: theme.muted, fontWeight: "600" },
  more: { padding: 4 },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: theme.primary,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabLabel: { color: "#fff", fontWeight: "800", fontSize: 14 },
});