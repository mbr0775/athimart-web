"use client";

import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import Link from "@/components/navigation/navigation-link";
import type { CartItem, CartProductMedia } from "@/types/cart";
import ProductVideoPreview, { ProductVideoPoster } from "@/components/products/product-video-preview";
import { readProductVideo } from "@/lib/products/product-video";

interface CartProductImageProps {
  item: Pick<CartItem, "name" | "imageUrl" | "video">;
  media?: CartProductMedia;
  href?: string;
  className: string;
  fallbackClassName: string;
  compact?: boolean;
}

export default function CartProductImage({ item, media, href, className, fallbackClassName, compact = false }: CartProductImageProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const imageUrl = media ? media.imageUrl : item.imageUrl;
  const video = readProductVideo({ product_video: media ? media.video : item.video });
  const photo = imageUrl && failedImage !== imageUrl ? (
    // Cart images may be legacy URLs; preserve native image support.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} alt={item.name} loading="lazy" onError={() => setFailedImage(imageUrl)} />
  ) : video ? <ProductVideoPoster video={video} name={item.name} /> : (
    <div className={fallbackClassName}>
      <ShoppingBag size={compact ? 24 : 35} strokeWidth={1.1} aria-hidden="true" />
      {!compact && <span>Good things inside</span>}
      <span className="sr-only">Product image unavailable</span>
    </div>
  );
  return (
    <div className={className} style={{ position: "relative" }}>
      {href ? <Link href={href} aria-label={`View ${item.name}`} style={{ display: "grid", width: "100%", height: "100%" }}>{photo}</Link> : photo}
      <ProductVideoPreview video={video} name={item.name} compact />
    </div>
  );
}
