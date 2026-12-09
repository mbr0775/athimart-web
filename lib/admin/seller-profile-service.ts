import "server-only";

import { getCurrentAdmin } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { AVATAR_BUCKET, ownedAvatarPath } from "@/lib/account/profile-identity";
import { uploadProfileAvatar, type AvatarUpload } from "@/lib/account/profile-avatar-storage";
import type { ProfileSaveResult } from "@/lib/account/save-profile";

export const sellerProfileFields = [
  { name: "phone", label: "Phone number", maxLength: 30, autoComplete: "tel" },
  { name: "address_line1", label: "Address line 1", maxLength: 200, autoComplete: "address-line1" },
  { name: "address_line2", label: "Address line 2", maxLength: 200, autoComplete: "address-line2" },
  { name: "city", label: "City", maxLength: 100, autoComplete: "address-level2" },
  { name: "state", label: "Province / district", maxLength: 100, autoComplete: "address-level1" },
  { name: "postal_code", label: "Postal code", maxLength: 30, autoComplete: "postal-code" },
  { name: "country", label: "Country", maxLength: 100, autoComplete: "country-name" },
] as const;

type ContactField = (typeof sellerProfileFields)[number]["name"];
export type EditableSellerProfile = Record<ContactField, string | null> & {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  role: string;
  seller_approval_status: string;
  is_blocked: boolean | null;
};
export type SellerProfileChanges = { full_name: string } & Record<ContactField, string | null>;
const columns = "id,full_name,avatar_url,email,role,seller_approval_status,is_blocked," + sellerProfileFields.map(field => field.name).join(",");
export const sellerIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateSellerProfile(form: FormData):
  { valid: true; changes: SellerProfileChanges } | { valid: false; message: string } {
  const name = form.get("fullName");
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 120) {
    return { valid: false, message: "Enter a shop name between 2 and 120 characters." };
  }
  const changes = { full_name: name.trim() } as SellerProfileChanges;
  for (const { name: key, label, maxLength } of sellerProfileFields) {
    const raw = form.get(key);
    if (raw !== null && typeof raw !== "string") return { valid: false, message: `Enter a valid ${label.toLowerCase()}.` };
    const value = (raw ?? "").trim();
    if (value.length > maxLength) return { valid: false, message: `Keep ${label.toLowerCase()} within ${maxLength} characters.` };
    if (key === "phone" && value && !/^[+\d][\d\s().-]{5,29}$/.test(value)) return { valid: false, message: "Enter a valid phone number, or leave it blank." };
    changes[key] = value || null;
  }
  return { valid: true, changes };
}

export async function getAdminSellerProfile(sellerId: string): Promise<EditableSellerProfile | null> {
  await getCurrentAdmin();
  if (!sellerIdPattern.test(sellerId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(columns).eq("id", sellerId)
    .in("role", ["seller", "vendor"]).eq("seller_approval_status", "approved").maybeSingle();
  if (error) throw new Error(`Unable to load seller profile: ${error.message}`);
  return data as EditableSellerProfile | null;
}

export async function persistAdminSellerProfile(sellerId: string, changes: SellerProfileChanges, photo: AvatarUpload | null): Promise<ProfileSaveResult> {
  // Do not let a caller reuse the self-service profile writer for another user.
  // Both reads and writes use the authenticated admin client and database RLS.
  const previous = await getAdminSellerProfile(sellerId);
  if (!previous) return { success: false, message: "The selected approved seller could not be found." };
  const supabase = await createClient();
  let uploadedPath: string | null = null;
  let avatarUrl: string | undefined;
  if (photo) {
    const upload = await uploadProfileAvatar(supabase, sellerId, photo);
    if (!upload.success) return upload;
    uploadedPath = upload.path;
    avatarUrl = upload.url;
  }
  const { data, error } = await supabase.from("profiles").update({
    ...changes,
    ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
    updated_at: new Date().toISOString(),
  }).eq("id", sellerId).in("role", ["seller", "vendor"]).eq("seller_approval_status", "approved").select("id").maybeSingle();
  if (error || !data) {
    if (uploadedPath) await supabase.storage.from(AVATAR_BUCKET).remove([uploadedPath]).catch(() => {});
    return { success: false, message: "The seller profile could not be saved. Please try again." };
  }
  if (avatarUrl !== undefined && previous.avatar_url !== avatarUrl) {
    const oldPath = ownedAvatarPath(previous.avatar_url, process.env.NEXT_PUBLIC_SUPABASE_URL || "", sellerId);
    if (oldPath) await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]).catch(() => {});
  }
  return { success: true };
}
