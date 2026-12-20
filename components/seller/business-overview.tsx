import Link from "@/components/navigation/navigation-link";
import { getSellerOverview } from "@/lib/orders/seller-overview";
import { orderMoney } from "@/lib/orders/seller-order-status";

export default async function BusinessOverview({ inventory = false, sales = false }: {inventory?: boolean; sales?: boolean}) {
  const data = await getSellerOverview();
  const metrics = [["Products", data.products.length], ["Units in stock", data.stockUnits],
    ["Orders received", data.ordersReceived ?? "Unavailable"], ["Delivered units sold", data.unitsSold ?? "Unavailable"],
    ["Low-stock products (1–5 units)", data.lowStock], ["Out of stock", data.outOfStock]];
  return <div className="space-y-7">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#454d36] p-6 text-[#fffaf0]">
      <div><p className="text-xs uppercase tracking-widest">AthiMart seller centre</p><h1 className="mt-2 font-serif text-3xl">{inventory ? "Stock & inventory" : sales ? "Sales & units sold" : "Business overview"}</h1><p className="mt-3 text-sm">Manage your products, stock and customer orders.</p></div>
      <Link href="/seller/products/new" className="rounded-xl bg-[#fffaf0] px-5 py-3 font-semibold text-[#454d36]">+ Add product</Link>
    </header>
    <nav aria-label="Seller tools" className="flex flex-wrap gap-3">{[["Products", "/seller/products"], ["Orders", "/seller/orders"], ["Stock", "/seller/stock"], ["Sales", "/seller/sales"], ["Seller account", "/seller/account"]].map(([label, href]) => <Link key={href} href={href} className="athimart-brand-outline-button">{label}</Link>)}</nav>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">{metrics.map(([label,value]) => <div key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"><dt className="text-xs text-[var(--text-muted)]">{label}</dt><dd className="mt-3 text-2xl font-semibold">{value}</dd></div>)}</dl>
    {data.orderError && <p role="alert">{data.orderError} Stock information is still available.</p>}
    <section className="rounded-2xl border border-[var(--border)] p-5"><h2 className="font-serif text-xl">Delivered sales before fees</h2><p className="mt-3 text-xl">{data.orderError ? "Unavailable" : data.earnings.length ? data.earnings.map(e => orderMoney(e.amount,e.currency)).join(" · ") : data.hasUnpricedDeliveredItems ? "Unavailable" : "No delivered sales yet"}</p><p className="mt-2 text-xs text-[var(--text-muted)]">{data.complete ? "All recorded seller orders." : "Based on the latest available 2,000 orders; totals may be incomplete."} Completed and delivered orders count as sold. Cancelled and refunded orders are excluded. Currencies are reported separately.{data.hasUnpricedDeliveredItems ? " Some delivered items have missing prices." : ""}</p></section>
    {!sales && <section><h2 className="mb-4 font-serif text-2xl">{inventory ? "Your inventory" : "Manage stock"}</h2>{!data.products.length ? <p>No products yet. Use Add product to create your first listing.</p> : <div className="divide-y divide-[var(--border)]">{(inventory ? data.products : [...data.products].sort((a,b)=>a.stock-b.stock).slice(0,5)).map(p => <article key={p.id} className="flex items-center justify-between gap-4 py-4"><div><h3 className="font-medium">{p.name}</h3><p className="mt-1 text-sm">{p.stock} units · {p.is_active ? "Active" : "Inactive"}{p.stock === 0 ? " · Out of stock" : p.stock <= 5 ? " · Low stock" : ""}</p></div><Link href={`/seller/products/${p.id}/edit`} className="athimart-brand-outline-button">Edit stock</Link></article>)}</div>}</section>}
  </div>;
}
