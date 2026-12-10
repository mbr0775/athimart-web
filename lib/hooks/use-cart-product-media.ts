"use client";

import { useEffect, useState } from "react";
import { loadCartMedia } from "@/app/(store)/cart/actions";
import type { CartItem, CartProductMedia } from "@/types/cart";

export function useCartProductMedia(items: CartItem[]) {
  const [media, setMedia] = useState<Record<string, CartProductMedia>>({});
  const ids = [...new Set(items.map(item => item.productId))].sort().join(",");
  useEffect(() => {
    if (!ids) return;
    let active = true;
    loadCartMedia(ids.split(",")).then(result => { if (active) setMedia(result); }).catch(() => { /* Keep stored media if the catalogue is temporarily unavailable. */ });
    return () => { active = false; };
  }, [ids]);
  return media;
}
