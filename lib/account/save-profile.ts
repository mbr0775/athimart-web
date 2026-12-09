import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AVATAR_BUCKET, ownedAvatarPath } from "./profile-identity";
import { uploadProfileAvatar } from "./profile-avatar-storage";

export type ProfileSaveResult = { success: true } | { success: false; message: string };

export async function persistProfileIdentity(supabase: SupabaseClient, userId: string, name: string, photo: { bytes: Uint8Array; filename: string } | { googleUrl: string } | null): Promise<ProfileSaveResult> {
  const { data: previous, error: readError } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (readError || !previous || previous.is_blocked === true) return { success: false, message: "Your profile cannot be updated. Please sign in again or contact support." };

  let uploadedPath: string | null = null;
  let avatarUrl: string | undefined;
  if (photo && "bytes" in photo) {
    const upload = await uploadProfileAvatar(supabase, userId, photo);
    if (!upload.success) return upload;
    uploadedPath = upload.path;
    avatarUrl = upload.url;
  } else if (photo && "googleUrl" in photo) {
    avatarUrl = photo.googleUrl;
  }

  const { data, error } = await supabase.from("profiles").update({ full_name: name, ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}) })
    .eq("id", userId).or("is_blocked.is.null,is_blocked.eq.false").select("id").single();
  if (error || !data) {
    if (uploadedPath) await supabase.storage.from(AVATAR_BUCKET).remove([uploadedPath]).catch(() => {});
    return { success: false, message: "Your profile could not be saved. Please try again." };
  }

  if (avatarUrl !== undefined && previous.avatar_url !== avatarUrl) {
    const previousPath = ownedAvatarPath(previous.avatar_url, process.env.NEXT_PUBLIC_SUPABASE_URL || "", userId);
    if (previousPath) await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]).catch(() => {});
  }
  return { success: true };
}
