export type PickedImage = { uri: string; name?: string; type?: string };

/**
 * React Native's FormData only understands { uri, name, type } objects.
 * Always pass images through this before uploading.
 */
export function normalizeAsset(asset: PickedImage): { uri: string; name: string; type: string } {
  const lastSegment = asset.uri.split("/").pop()?.split("?")[0] || `upload-${Date.now()}.jpg`;
  const hasExt = lastSegment.includes(".");
  const ext = (hasExt ? lastSegment.split(".").pop() : "jpg")!.toLowerCase();
  const mime =
    asset.type && asset.type.includes("/")
      ? asset.type
      : ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";
  return { uri: asset.uri, name: asset.name || (hasExt ? lastSegment : `${lastSegment}.jpg`), type: mime };
}

/** Turns a server-relative image path into a full URL. */
export function resolveServerImage(base: string, raw?: string | null): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  if (/^(https?:|file:|data:|blob:)/i.test(v)) return v;
  return `${base}/${v.replace(/^\/+/, "")}`;
}
