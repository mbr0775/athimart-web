import "server-only";
import { cache } from "react";
import { getCurrentSeller } from "@/lib/auth/seller";
import { createClient } from "@/lib/supabase/server";
import { getSellerInbox } from "./seller-order-service";

export const getSellerOverview = cache(async () => {
  const { user } = await getCurrentSeller();
  const client = await createClient();
  const products: {id: string; name: string; stock: number; is_active: boolean}[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from("products").select("id,name,stock,is_active")
      .eq("vendor_id", user.id).order("id").range(offset, offset + 999);
    if (error) throw new Error("Your inventory could not be loaded. Please refresh.");
    products.push(...(data ?? []).map(p => ({...p, name: p.name || "Unnamed product", stock: Math.max(0, Number(p.stock) || 0)})));
    if (!data || data.length < 1000) break;
  }
  const first = await getSellerInbox("all", 1);
  const orders = [...(first.inbox?.orders ?? [])];
  let orderError = first.error;
  const pageCount = Math.min(100, Math.ceil((first.inbox?.total ?? 0) / 20));
  for (let page = 2; page <= pageCount && !orderError; page += 5) {
    const results = await Promise.all(Array.from({length: Math.min(5, pageCount - page + 1)}, (_, offset) => getSellerInbox("all", page + offset)));
    for (const result of results) {
      if (!result.inbox || result.error || !result.inbox.orders.length) { orderError = result.error || "Order history could not be fully loaded."; break; }
      orders.push(...result.inbox.orders);
    }
  }
  let unitsSold = 0;
  let hasUnpricedDeliveredItems = false;
  const amounts = new Map<string, number>();
  for (const order of orders) {
    if (!["delivered", "completed"].includes(order.order_status.trim().toLowerCase())) continue;
    for (const line of order.seller_order_lines) {
      unitsSold += Math.max(0, Number(line.quantity) || 0);
      if (!/^[A-Z]{3}$/.test(order.currency_code) || line.line_total == null || !Number.isFinite(Number(line.line_total))) {
        hasUnpricedDeliveredItems = true;
      } else amounts.set(order.currency_code, (amounts.get(order.currency_code) || 0) + Number(line.line_total));
    }
  }
  return { products, stockUnits: products.reduce((sum, p) => sum + p.stock, 0),
    lowStock: products.filter(p => p.stock > 0 && p.stock <= 5).length,
    outOfStock: products.filter(p => p.stock === 0).length,
    ordersReceived: first.inbox?.total ?? null, unitsSold: orderError ? null : unitsSold,
    earnings: orderError ? [] : [...amounts].map(([currency, amount]) => ({currency, amount})),
    hasUnpricedDeliveredItems, orderError, complete: Boolean(first.inbox && orders.length >= first.inbox.total && !orderError) };
});
