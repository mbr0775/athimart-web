// types/cart.ts
import type { ProductVideo } from "@/lib/products/product-video";

export interface CartProductMedia {
  imageUrl: string | null;
  video: ProductVideo | null;
}

export type CartCurrencyCode =
  | "LKR"
  | "MVR"
  | "USD";

/**
 * Product information stored inside the browser cart.
 *
 * Prices will be checked again from Supabase
 * before the final order is created.
 */
export interface CartItem {
  productId: string;

  slug: string;
  name: string;
  companyName: string;

  category: string;
  subCategory: string;

  imageUrl: string | null;
  video?: ProductVideo | null;
  emoji: string;

  unitPrice: number;
  quantity: number;
  stock: number;

  currencyCode: CartCurrencyCode;
}

/**
 * Complete browser-cart structure.
 */
export interface ShoppingCart {
  items: CartItem[];
  updatedAt: string;
}
