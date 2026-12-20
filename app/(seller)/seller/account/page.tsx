import Link from "@/components/navigation/navigation-link";
import ProfileIdentityForm from "@/components/account/profile-identity-form";
import { getCurrentSeller } from "@/lib/auth/seller";
import { getCurrentProfileIdentity } from "@/lib/account/current-profile";
import { googleAvatarUrl } from "@/lib/account/profile-identity";
import { signOutSeller } from "@/app/seller-access/actions";
export default async function SellerAccount() {
  const {user, profile} = await getCurrentSeller();
  const identity = await getCurrentProfileIdentity();
  return <div className="space-y-6"><h1 className="font-serif text-3xl">Seller account</h1><p>{profile.email} · Approved seller</p><ProfileIdentityForm name={identity?.name || profile.fullName} avatarUrl={identity?.avatarUrl || null} googleUrl={googleAvatarUrl(user)} variant="seller" /><nav className="flex flex-wrap gap-4"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/account-deletion">Request account deletion</Link></nav><form action={signOutSeller}><button className="athimart-brand-outline-button">Sign out of seller account</button></form></div>;
}
