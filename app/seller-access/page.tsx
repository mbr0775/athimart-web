import Link from "@/components/navigation/navigation-link";
import { signOutSeller } from "./actions";
export default async function SellerAccess({searchParams}: {searchParams: Promise<{error?:string}>}) {
  const params = await searchParams;
  return <main className="mx-auto max-w-lg space-y-6 p-6 py-12"><p className="text-sm">AthiMart Seller</p><h1 className="font-serif text-3xl">Seller access required</h1><p>Product creation, orders, sales and stock are available to approved seller accounts. A customer or administrator account does not automatically have seller access.</p><Link href="/auth/sign-up?accountType=seller&next=%2Fseller" className="athimart-brand-button">Apply for a seller account</Link><Link href="/seller-pending" className="block underline">Check seller application status</Link>{params.error && <p role="alert">Sign-out failed. Please try again.</p>}<form action={signOutSeller}><button className="athimart-brand-outline-button">Sign out and use another seller account</button></form></main>;
}
