import { createClient } from "@/lib/supabase/server";
import { mergeOptionValues, optionValuesFromAttributes, productOptionKinds, type ProductOptionKind } from "@/lib/products/product-option-values";

const headers = { "Cache-Control": "private, no-store" };

/** Shared product-entry suggestions are visible only to approved sellers and admins. */
export async function GET(request: Request) {
  const kind = new URL(request.url).searchParams.get("kind");
  if (!productOptionKinds.includes(kind as ProductOptionKind)) return Response.json({ error: "Choose a valid option type." }, { status: 400, headers });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return Response.json({ error: "Sign in to view saved options." }, { status: 401, headers });
    const [admin, seller] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("role,seller_approval_status,is_blocked").eq("id", user.id).maybeSingle(),
    ]);
    if (admin.error || seller.error) throw new Error("Unable to verify access");
    const approved = seller.data && ["seller", "vendor"].includes(seller.data.role)
      && seller.data.seller_approval_status === "approved";
    if (seller.data?.is_blocked || (admin.data?.role !== "admin" && !approved)) {
      return Response.json({ error: "Seller or admin access is required." }, { status: 403, headers });
    }
    const values: string[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("product_option_values").select("value").eq("kind", kind)
        .order("value").range(offset, offset + pageSize - 1);
      if (error) {
        // Older databases can still offer values already saved on visible products
        // while the additive catalogue migration is being rolled out.
        if (offset === 0 && ["42P01", "PGRST205"].includes(error.code)) {
          const legacy = await supabase.from("products").select("attributes").limit(1000);
          if (legacy.error) throw new Error("Unable to load saved options");
          const existing = (legacy.data ?? []).flatMap(row => optionValuesFromAttributes(row.attributes ?? {}, kind as ProductOptionKind));
          return Response.json({ values: mergeOptionValues(existing) }, { headers });
        }
        throw new Error("Unable to load saved options");
      }
      values.push(...(data ?? []).map(row => String(row.value)));
      if (!data || data.length < pageSize) break;
    }
    return Response.json({ values: mergeOptionValues(values) }, { headers });
  } catch {
    return Response.json({ error: "Saved options are temporarily unavailable." }, { status: 503, headers });
  }
}
