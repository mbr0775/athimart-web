import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/navigation/navigation-link";
import ProfileIdentityForm from "@/components/account/profile-identity-form";
import { getAdminSellerProfile, sellerProfileFields } from "@/lib/admin/seller-profile-service";
import { safeAvatarUrl } from "@/lib/account/profile-identity";
import { saveAdminSellerProfile } from "./actions";

export const metadata: Metadata = { title: "Edit Seller Profile", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditSellerProfilePage({ params }: { params: Promise<{ sellerId: string }> }) {
  const { sellerId } = await params;
  const seller = await getAdminSellerProfile(sellerId);
  if (!seller) notFound();
  const save = saveAdminSellerProfile.bind(null, seller.id);
  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-7">
      <header className="space-y-4 border-b border-[var(--border)] pb-6">
        <Link href="/admin/sellers" className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--brand)]">← Back to sellers</Link>
        <p className="athimart-label text-[var(--brand-hover)]">Marketplace administration</p>
        <h1 className="font-editorial text-4xl text-[var(--text)]">Edit seller profile</h1>
        <p className="text-sm leading-6 text-[var(--text-muted)]">Update this seller’s shop details and contact information.</p>
        <p className="break-all text-sm text-[var(--text-muted)]">Account email: {seller.email || "Not provided"}</p>
        {seller.is_blocked && <p className="rounded-xl bg-red-50 p-3 text-sm text-[var(--sale)]">This seller is blocked. Saving profile details keeps the account blocked.</p>}
      </header>
      <ProfileIdentityForm name={seller.full_name ?? ""} avatarUrl={safeAvatarUrl(seller.avatar_url)} googleUrl={null}
        variant="admin-seller" saveAction={save}>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {sellerProfileFields.map(({ name, label, maxLength, autoComplete }) => (
            <label key={name} className="min-w-0 text-sm">
              {label} <span className="text-xs text-[var(--text-muted)]">(optional)</span>
              <input name={name} type={name === "phone" ? "tel" : "text"} maxLength={maxLength} autoComplete={autoComplete}
                defaultValue={seller[name] ?? ""}
                className="mt-2 min-h-13 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-base text-[var(--text)] focus:outline-2 focus:outline-[var(--brand)]" />
            </label>
          ))}
        </div>
      </ProfileIdentityForm>
    </div>
  );
}
