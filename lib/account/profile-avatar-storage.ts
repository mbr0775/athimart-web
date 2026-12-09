import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AVATAR_BUCKET } from "./profile-identity";

export type AvatarUpload = { bytes: Uint8Array; filename: string };

export async function uploadProfileAvatar(supabase: SupabaseClient, userId: string, photo: AvatarUpload): Promise<
  { success: true; path: string; url: string } | { success: false; message: string }
> {
  const path = `${userId}/${photo.filename}`;
  const bucket = supabase.storage.from(AVATAR_BUCKET);
  const body = new Blob([Uint8Array.from(photo.bytes).buffer], { type: "image/webp" });
  const { error } = await bucket.upload(path, body, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (error) return { success: false, message: "The photo could not be uploaded. Please try again." };
  let verified = false;
  try {
    const { data, error: downloadError } = await bucket.download(path);
    if (!downloadError && data) {
      const stored = new Uint8Array(await data.arrayBuffer());
      verified = stored.length === photo.bytes.length && stored.every((byte, index) => byte === photo.bytes[index]);
    }
  } catch {
    verified = false;
  }
  if (!verified) {
    await bucket.remove([path]).catch(() => {});
    return { success: false, message: "The photo could not be saved correctly. Please select it again and retry." };
  }
  return { success: true, path, url: bucket.getPublicUrl(path).data.publicUrl };
}
