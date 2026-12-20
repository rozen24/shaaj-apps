import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ImagePlus, Pencil, Shapes, Trash2 } from "lucide-react-native";
import { ImageChooserModal } from "@/components/ImageChooserModal";
import { useAuth } from "@/hooks/useAuth";
import { API_BASE_URL, createCategory, deleteCategory, fetchCategories, updateCategory } from "@/api/client";
import type { Category } from "@/types";
import { Button, EmptyState, ScreenHeader, SearchBar, Sheet, TextField, theme, Screen } from "@/components/AdminPageUI";
import { normalizeAsset, resolveServerImage } from "@/utils/normalizeAsset";
import type { PickedImage } from "@/utils/normalizeAsset";

export default function CategoriesScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState({ name: "", description: "" });
  const [selectedImage, setSelectedImage] = useState<PickedImage | null>(null);
  const [imageChooserOpen, setImageChooserOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<{ name?: string; image?: string }>({});

  const goBack = () => {
    if (router.canGoBack()) return router.back();
    router.replace("/(admin)");
  };

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setCategories(await fetchCategories(token));
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to load categories");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q));
  }, [categories, query]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", description: "" });
    setSelectedImage(null);
    setFormError({});
    setSheetOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setForm({ name: category.name, description: category.description || "" });
    setSelectedImage(null);
    setFormError({});
    setSheetOpen(true);
  };

  const previewUri = selectedImage?.uri ?? resolveServerImage(API_BASE_URL, editing?.image ?? null);

  const handleSubmit = async () => {
    if (!token) return;
    const errs: { name?: string; image?: string } = {};
    if (!form.name.trim()) errs.name = "Category name is required";
    if (!editing && !selectedImage) errs.image = "Please select an image";
    setFormError(errs);
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    try {
      const image = selectedImage ? normalizeAsset(selectedImage) : null;
      if (editing) {
        const updated = await updateCategory(token, editing.id, {
          name: form.name.trim(),
          description: form.description || undefined,
          image,
        });
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      } else {
        const created = await createCategory(token, {
          name: form.name.trim(),
          description: form.description || undefined,
          image: image!,
        });
        setCategories((prev) => [created, ...prev]);
      }
      setSheetOpen(false);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to save category");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (category: Category) => {
    Alert.alert("Delete category", `Delete "${category.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (!token) return;
          try {
            await deleteCategory(token, category.id);
            setCategories((prev) => prev.filter((c) => c.id !== category.id));
          } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to delete category");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <Screen edges={["top", "left", "right"]}>
      <ScreenHeader
        eyebrow="Admin"
        title="Categories"
        subtitle={`${categories.length} categor${categories.length === 1 ? "y" : "ies"}`}
        onBack={goBack}
        right={<Button small title="+ Add" onPress={openAdd} />}
      />

      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search categories" />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        }
        ListEmptyComponent={
          <View>
            <EmptyState
              icon={Shapes}
              title={categories.length === 0 ? "No categories yet" : "No matches"}
              text={categories.length === 0 ? "Create a category to organize your products." : "Try a different search."}
            />
            {categories.length === 0 ? <Button title="Add first category" onPress={openAdd} style={{ marginHorizontal: 40 }} /> : null}
          </View>
        }
        renderItem={({ item }) => {
          const uri = resolveServerImage(API_BASE_URL, item.image);
          return (
            <View style={styles.row}>
              {uri ? <Image source={{ uri }} style={styles.thumb} resizeMode="cover" /> : <View style={[styles.thumb, { backgroundColor: "#e2e8f0" }]} />}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                {item.description ? (
                  <Text style={styles.desc} numberOfLines={2}>
                    {item.description}
                  </Text>
                ) : null}
                {item.productCount !== undefined ? (
                  <Text style={styles.count}>
                    {item.productCount} product{item.productCount !== 1 ? "s" : ""}
                  </Text>
                ) : null}
              </View>
              <View style={styles.actions}>
                <Pressable onPress={() => openEdit(item)} style={[styles.iconBtn, { backgroundColor: theme.accentSoft }]} hitSlop={6} accessibilityLabel={`Edit ${item.name}`}>
                  <Pencil size={17} color={theme.accent} strokeWidth={2.3} />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} style={[styles.iconBtn, { backgroundColor: theme.dangerSoft }]} hitSlop={6} accessibilityLabel={`Delete ${item.name}`}>
                  <Trash2 size={17} color={theme.danger} strokeWidth={2.3} />
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      {/* The sheet hides while the image chooser is open to avoid stacked modals */}
      <Sheet
        visible={sheetOpen && !imageChooserOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit category" : "New category"}
        footer={
          <>
            <Button title="Cancel" variant="secondary" onPress={() => setSheetOpen(false)} style={{ flex: 1 }} />
            <Button title={editing ? "Update" : "Create"} onPress={handleSubmit} loading={submitting} style={{ flex: 2 }} />
          </>
        }
      >
        <TextField
          label="Name"
          required
          value={form.name}
          onChangeText={(name) => {
            setForm((p) => ({ ...p, name }));
            setFormError((p) => ({ ...p, name: undefined }));
          }}
          placeholder="e.g., Shirts"
          error={formError.name}
        />
        <TextField
          label="Description"
          multiline
          value={form.description}
          onChangeText={(description) => setForm((p) => ({ ...p, description }))}
          placeholder="Category description"
        />

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Image{!editing ? <Text style={{ color: theme.danger }}> *</Text> : null}</Text>
          <Pressable style={[styles.imageDrop, formError.image ? styles.imageDropError : null]} onPress={() => setImageChooserOpen(true)}>
            {previewUri ? (
              <>
                <Image source={{ uri: previewUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={styles.changeBadge}>
                  <Text style={styles.changeBadgeLabel}>Change</Text>
                </View>
              </>
            ) : (
              <View style={{ alignItems: "center", gap: 6 }}>
                <ImagePlus size={28} color={theme.accent} strokeWidth={2} />
                <Text style={styles.dropTitle}>Add category image</Text>
                <Text style={styles.muted}>16:9 works best</Text>
              </View>
            )}
          </Pressable>
          {formError.image ? <Text style={styles.errorText}>{formError.image}</Text> : null}
        </View>
      </Sheet>

      <ImageChooserModal
        visible={imageChooserOpen}
        title="Select Category Image"
        aspect={[16, 9]}
        onClose={() => setImageChooserOpen(false)}
        onConfirm={(asset) => {
          setSelectedImage(asset);
          setFormError((p) => ({ ...p, image: undefined }));
          setImageChooserOpen(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.bg },
  list: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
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
  thumb: { height: 64, width: 64, borderRadius: 14 },
  name: { fontSize: 15, fontWeight: "800", color: theme.text },
  desc: { fontSize: 13, color: theme.muted },
  count: { fontSize: 12, color: theme.accent, fontWeight: "700", marginTop: 2 },
  actions: { gap: 8 },
  iconBtn: { height: 34, width: 34, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13, color: "#334155", fontWeight: "600" },
  muted: { color: theme.muted, fontSize: 12 },
  errorText: { color: theme.danger, fontSize: 12 },
  imageDrop: {
    height: 160,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#cbd5e1",
    backgroundColor: theme.field,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  imageDropError: { borderColor: theme.danger, backgroundColor: theme.dangerSoft },
  dropTitle: { fontWeight: "700", color: theme.text },
  changeBadge: { position: "absolute", right: 10, bottom: 10, backgroundColor: "rgba(15,23,42,0.8)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  changeBadgeLabel: { color: "#fff", fontWeight: "700", fontSize: 12 },
});