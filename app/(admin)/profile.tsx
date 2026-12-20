import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Camera } from "lucide-react-native";
import { ImageChooserModal } from "@/components/ImageChooserModal";
import { useAuth } from "@/hooks/useAuth";
import { ActionBar, Button, Card, KeyboardAwareScroll, ScreenHeader, TextField, theme, Screen } from "@/components/AdminPageUI";
import { normalizeAsset } from "@/utils/normalizeAsset";
import type { PickedImage } from "@/utils/normalizeAsset";

export default function AdminProfileScreen() {
  const router = useRouter();
  const { profile, updateProfile, authLoading } = useAuth();

  const [name, setName] = useState(profile?.fullName ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatarUrl ?? null);
  const [avatarAsset, setAvatarAsset] = useState<PickedImage | null>(null);
  const [imageChooserOpen, setImageChooserOpen] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();

  const reset = useCallback(() => {
    setName(profile?.fullName ?? "");
    setPhone(profile?.phone ?? "");
    setAvatarUri(profile?.avatarUrl ?? null);
    setAvatarAsset(null);
    setNameError(undefined);
  }, [profile?.avatarUrl, profile?.fullName, profile?.phone]);

  useEffect(() => {
    reset();
  }, [reset]);

  const initials = useMemo(() => {
    const value = (profile?.fullName ?? profile?.email ?? "Admin")
      .split(" ")
      .map((segment) => segment[0]?.toUpperCase())
      .join("")
      .slice(0, 2);
    return value || "AD";
  }, [profile?.email, profile?.fullName]);

  const goBack = () => {
    if (router.canGoBack()) return router.back();
    router.replace("/(admin)");
  };

  const dirty = name !== (profile?.fullName ?? "") || phone !== (profile?.phone ?? "") || !!avatarAsset;

  const handleSave = async () => {
    if (!name.trim()) {
      setNameError("Name is required");
      return;
    }
    try {
      await updateProfile({
        fullName: name.trim(),
        phone,
        avatar: avatarAsset ? normalizeAsset(avatarAsset) : null,
      });
      goBack();
    } catch (err) {
      Alert.alert("Update failed", err instanceof Error ? err.message : "Unable to update profile");
    }
  };

  return (
    <Screen edges={["top", "left", "right", "bottom"]}>
      <ScreenHeader eyebrow="Account" title="Edit profile" subtitle="Update your name, contact info and photo" onBack={goBack} />

      <KeyboardAwareScroll>
        <Card style={{ alignItems: "center", paddingVertical: 24 }}>
          <Pressable onPress={() => setImageChooserOpen(true)} disabled={authLoading} accessibilityLabel="Change profile photo">
            <View style={styles.avatarCircle}>
              {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatarImage} /> : <Text style={styles.avatarFallback}>{initials}</Text>}
            </View>
            <View style={styles.cameraBadge}>
              <Camera size={16} color="#fff" strokeWidth={2.4} />
            </View>
          </Pressable>
          <Text style={styles.name}>{name || profile?.email || "Admin"}</Text>
          <Text style={styles.muted}>{profile?.email ?? ""}</Text>
          <Button small variant="ghost" title="Change photo" onPress={() => setImageChooserOpen(true)} disabled={authLoading} />
        </Card>

        <Card title="Details">
          <TextField label="Full name" required value={name} onChangeText={(v) => { setName(v); setNameError(undefined); }} disabled={authLoading} error={nameError} />
          <TextField label="Email" value={profile?.email ?? ""} disabled hint="Email can't be changed here" />
          <TextField label="Phone / WhatsApp" value={phone} onChangeText={setPhone} disabled={authLoading} keyboardType="phone-pad" />
        </Card>
      </KeyboardAwareScroll>

      <ActionBar>
        <Button title="Reset" variant="secondary" onPress={reset} disabled={authLoading || !dirty} style={{ flex: 1 }} />
        <Button title="Save profile" onPress={handleSave} loading={authLoading} disabled={!dirty} style={{ flex: 2 }} />
      </ActionBar>

      <ImageChooserModal
        visible={imageChooserOpen}
        title="Select Profile Photo"
        aspect={[1, 1]}
        onClose={() => setImageChooserOpen(false)}
        onConfirm={(asset) => {
          setAvatarUri(asset.uri);
          setAvatarAsset(asset);
          setImageChooserOpen(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  muted: { color: theme.muted, fontSize: 13 },
  name: { fontSize: 18, fontWeight: "800", color: theme.text, marginTop: 12 },
  avatarCircle: {
    height: 104,
    width: 104,
    borderRadius: 52,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary,
  },
  avatarImage: { height: 104, width: 104 },
  avatarFallback: { color: "#fff", fontWeight: "800", fontSize: 28 },
  cameraBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    height: 32,
    width: 32,
    borderRadius: 16,
    backgroundColor: theme.accent,
    borderWidth: 3,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
});