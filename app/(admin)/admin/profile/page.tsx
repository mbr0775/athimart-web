import type { Metadata } from "next";
import ProfileIdentityForm from "@/components/account/profile-identity-form";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { getCurrentProfileIdentity } from "@/lib/account/current-profile";
import { googleAvatarUrl, profileIdentity } from "@/lib/account/profile-identity";

export const metadata: Metadata = {
  title: "Your Admin Profile",
  description: "Manage your administrator display name and profile photo.",
};

export default async function AdminProfilePage() {
  const { user } = await getCurrentAdmin();
  const identity = await getCurrentProfileIdentity() ?? profileIdentity(user);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="mb-7 border-b border-[var(--border)] pb-6">
        <p className="athimart-label text-[var(--brand-hover)]">Administrator account</p>
        <h1 className="mt-3 font-(family-name:--font-editorial) text-4xl text-[var(--text)] sm:text-5xl">Your admin profile</h1>
        <p className="mt-3 text-sm leading-7 text-[var(--text-soft)]">Manage the name and photo shown in your admin workspace and across AthiMart.</p>
      </header>
      <ProfileIdentityForm name={identity.name} avatarUrl={identity.avatarUrl} googleUrl={googleAvatarUrl(user)} variant="admin" />
    </div>
  );
}
