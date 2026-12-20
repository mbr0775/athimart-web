import { getSellerOverview } from "@/lib/orders/seller-overview";
export async function GET() {
  const {products: _products, ...data} = await getSellerOverview();
  void _products;
  return Response.json(data, {headers: {"Cache-Control": "private, no-store"}});
}
