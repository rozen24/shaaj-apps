import { useState, useEffect, useMemo } from "react";
import { Alert, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/hooks/useAuth";
import { fetchProducts } from "@/api/client";
import type { Product } from "@/types";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";


export default function EmployeeProductsScreen() {
  const router = useRouter();
  const { tokens } = useAuth();
  const token = tokens?.accessToken;

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProducts(token);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter((product) =>
      [product.name, product.code, product.category, product.summary].some((value) =>
        (value ?? "").toLowerCase().includes(trimmed)
      )
    );
  }, [items, query]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={["#07111f", "#0f172a", "#111827"]} style={styles.container}>
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <View style={styles.productCard}>
              <View style={styles.productImageRow}>
                {item.image ? <Image source={{ uri: item.image }} style={styles.productImage} /> : <View style={styles.imageFallback}><MaterialCommunityIcons name="image-outline" size={22} color="#94A3B8" /></View>}
                <View style={styles.productInfo}>
                  <Text style={styles.productName}>{item.name}</Text>
                  <Text style={styles.productCode}>{item.code}</Text>
                  <Text style={styles.productCategory}>{item.category ?? "—"}</Text>
                </View>
              </View>
              <Text style={styles.productSummary}>{item.summary}</Text>
              {item.sizes && item.sizes.length > 0 && (
                <View style={styles.productMeta}>
                  <Text style={styles.metaLabel}>Sizes:</Text>
                  <Text style={styles.metaValue}>{item.sizes.join(", ")}</Text>
                </View>
              )}
              {item.highlights && item.highlights.length > 0 && (
                <View style={styles.productMeta}>
                  <Text style={styles.metaLabel}>Highlights:</Text>
                  <Text style={styles.metaValue}>{item.highlights.join(", ")}</Text>
                </View>
              )}
              <View style={styles.productFooter}>
                <View>
                  <Text style={styles.stockLabel}>Stock</Text>
                  <Text style={styles.stockValue}>{item.stock ?? 0}</Text>
                </View>
                {item.price !== undefined && (
                  <View>
                    <Text style={styles.priceLabel}>Price</Text>
                    <Text style={styles.priceValue}>${item.price.toFixed(2)}</Text>
                  </View>
                )}
                <View>
                  <Text style={styles.statusLabel}>Status</Text>
                  <Text style={[styles.statusValue, item.status === "published" && styles.statusPublished]}>{item.status}</Text>
                </View>
              </View>
            </View>
          )}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#A7F3D0" colors={["#A7F3D0"]} />}
          ListHeaderComponent={
            <View style={styles.headerWrap}>
              <View style={styles.header}>
                <View>
                  <Text style={styles.eyebrow}>Employee</Text>
                  <Text style={styles.title}>Product Catalog</Text>
                  <Text style={styles.subtitle}>Browse SKUs, specs, and stock levels.</Text>
                </View>
                <Pressable onPress={() => router.back()} style={styles.backButton}>
                  <MaterialCommunityIcons name="chevron-left" size={18} color="#07111f" />
                  <Text style={styles.backButtonLabel}>Back</Text>
                </Pressable>
              </View>

              <View style={styles.heroCard}>
                <View style={styles.heroStat}><Text style={styles.heroValue}>{items.length}</Text><Text style={styles.heroLabel}>Products</Text></View>
                <View style={styles.heroStat}><Text style={styles.heroValue}>{items.filter((p) => p.status === "published").length}</Text><Text style={styles.heroLabel}>Published</Text></View>
              </View>

              <View style={styles.searchRow}>
                <MaterialCommunityIcons name="magnify" size={18} color="#94A3B8" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search by name, code, or category"
                  style={styles.searchInput}
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            !loading && !error ? (
              <View style={styles.emptyWrap}>
                <MaterialCommunityIcons name="package-variant-closed" size={36} color="#A7F3D0" />
                <Text style={styles.emptyText}>{items.length === 0 ? "No products available" : "No products match your search"}</Text>
              </View>
            ) : undefined
          }
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#07111f" },
  container: { flex: 1 },
  headerWrap: { padding: 16, gap: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  eyebrow: { textTransform: "uppercase", letterSpacing: 1.5, color: "#94A3B8", fontSize: 12, fontWeight: "700" },
  title: { fontSize: 30, fontWeight: "900", color: "#F8FAFC", marginTop: 4 },
  subtitle: { color: "#CBD5E1", marginTop: 6 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#A7F3D0", paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14 },
  backButtonLabel: { color: "#07111f", fontWeight: "800", fontSize: 12 },
  heroCard: { flexDirection: "row", gap: 12, borderRadius: 24, padding: 16, backgroundColor: "rgba(15,23,42,0.78)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  heroStat: { flex: 1, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 18, padding: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  heroValue: { color: "#fff", fontSize: 22, fontWeight: "900" },
  heroLabel: { color: "#94A3B8", marginTop: 4, fontSize: 12, fontWeight: "700" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(15,23,42,0.7)", paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  searchInput: { flex: 1, color: "#F8FAFC", paddingVertical: 12, fontSize: 14 },
  error: { color: "#FCA5A5", paddingHorizontal: 20, paddingTop: 12 },
  listContainer: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: 20, gap: 12 },
  productCard: { backgroundColor: "#fff", borderRadius: 22, borderWidth: 1, borderColor: "rgba(148,163,184,0.16)", padding: 16, shadowColor: "#0f172a", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  productImageRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  productImage: { height: 60, width: 60, borderRadius: 16 },
  imageFallback: { height: 60, width: 60, borderRadius: 16, backgroundColor: "#E2E8F0", alignItems: "center", justifyContent: "center" },
  productInfo: { flex: 1 },
  productName: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  productCode: { color: "#64748B", fontSize: 12, marginTop: 2, fontWeight: "600" },
  productCategory: { color: "#64748B", fontSize: 11, marginTop: 2 },
  productSummary: { fontSize: 13, color: "#475569", marginBottom: 10, lineHeight: 18 },
  productMeta: { marginBottom: 10, flexDirection: "row", gap: 8 },
  metaLabel: { fontSize: 12, fontWeight: "800", color: "#64748B" },
  metaValue: { fontSize: 12, color: "#0F172A", fontWeight: "600" },
  productFooter: { flexDirection: "row", justifyContent: "space-between", paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(148,163,184,0.16)" },
  stockLabel: { fontSize: 11, color: "#64748B", marginBottom: 4, fontWeight: "700" },
  stockValue: { fontSize: 14, fontWeight: "900", color: "#0F172A" },
  priceLabel: { fontSize: 11, color: "#64748B", marginBottom: 4, fontWeight: "700" },
  priceValue: { fontSize: 14, fontWeight: "900", color: "#059669" },
  statusLabel: { fontSize: 11, color: "#64748B", marginBottom: 4, fontWeight: "700" },
  statusValue: { fontSize: 12, fontWeight: "700", color: "#64748B", textTransform: "capitalize" },
  statusPublished: { color: "#059669" },
  emptyWrap: { alignItems: "center", paddingVertical: 32, gap: 10 },
  emptyText: { color: "#E2E8F0", textAlign: "center" },
});
