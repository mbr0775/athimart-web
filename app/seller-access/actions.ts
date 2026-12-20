"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
export async function signOutSeller() {
  const client = await createClient();
  const {error} = await client.auth.signOut();
  if (error) redirect("/seller-access?error=signout-failed");
  revalidatePath("/", "layout");
  redirect("/auth/login?next=%2Fseller");
}
