"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { persistAdminSellerProfile, sellerIdPattern, validateSellerProfile } from "@/lib/admin/seller-profile-service";
import { MAX_AVATAR_UPLOAD_BYTES } from "@/lib/account/profile-identity";
import type { AvatarUpload } from "@/lib/account/profile-avatar-storage";
import type { ProfileSaveResult } from "@/lib/account/save-profile";

export async function saveAdminSellerProfile(sellerId: string, form: FormData): Promise<ProfileSaveResult> {
  await getCurrentAdmin();
  if (!sellerIdPattern.test(sellerId)) return { success: false, message: "Choose a valid seller account." };
  const validation = validateSellerProfile(form);
  if (!validation.valid) return { success: false, message: validation.message };
  const mode = form.get("photoMode");
  if (mode !== "keep" && mode !== "upload") return { success: false, message: "Choose a valid photo option." };
  let photo: AvatarUpload | null = null;
  if (mode === "upload") {
    const file = form.get("photo");
    if (!(file instanceof File) || !file.size || file.size > MAX_AVATAR_UPLOAD_BYTES || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return { success: false, message: "Choose a JPG, PNG or WebP profile photo." };
    }
    try {
      const { default: sharp } = await import("sharp");
      const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25_000_000 });
      const metadata = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format || "")) throw new Error("Invalid image");
      const bytes = await source.rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
      photo = { bytes, filename: `${randomUUID()}.webp` };
    } catch {
      return { success: false, message: "This image could not be read. Choose another JPG, PNG or WebP photo." };
    }
  }
  try {
    const result = await persistAdminSellerProfile(sellerId, validation.changes, photo);
    if (result.success) {
      revalidatePath("/admin/sellers");
      revalidatePath(`/admin/sellers/${sellerId}/edit`);
      revalidatePath(`/shops/${sellerId}`);
      revalidatePath("/", "layout");
    }
    return result;
  } catch {
    return { success: false, message: "The seller profile could not be saved. Please try again." };
  }
}
