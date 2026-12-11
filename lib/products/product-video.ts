export const PRODUCT_VIDEO_KEY = "product_video";
export const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 30;

export const VIDEO_CARD_FRAMES = {
  abaya: { label: "Abaya card (3:4)", ratio: "3 / 4", dimensions: "1080 × 1440 px" },
  standard: { label: "Product card (4:5)", ratio: "4 / 5", dimensions: "1080 × 1350 px" },
  editorial: { label: "Editorial card (1:1.12)", ratio: "1 / 1.12", dimensions: "1000 × 1120 px" },
} as const;
export type VideoCardFrame = keyof typeof VIDEO_CARD_FRAMES;

export interface ProductVideo {
  publicId: string;
  ownerId: string;
  cloudName: string;
  version: number;
  url: string;
  bytes: number;
  duration: number;
  proof: string;
}

export function videoUrl(cloudName: string, publicId: string, version: number) {
  return `https://res.cloudinary.com/${cloudName}/video/upload/v${version}/${publicId}.mp4`;
}

export function videoPosterUrl(video: ProductVideo) {
  return `https://res.cloudinary.com/${video.cloudName}/video/upload/so_0,c_limit,w_640,q_auto,f_jpg/v${video.version}/${video.publicId}.jpg`;
}

export function applyProductVideo<T extends { attributes: Record<string, unknown> }>(rows: T[], videoAttributes: Record<string, unknown>): T[] {
  return rows.map(row => {
    const attributes = { ...row.attributes };
    delete attributes[PRODUCT_VIDEO_KEY];
    if (videoAttributes[PRODUCT_VIDEO_KEY]) attributes[PRODUCT_VIDEO_KEY] = videoAttributes[PRODUCT_VIDEO_KEY];
    return { ...row, attributes };
  });
}

// Only our own versioned MP4 assets may be played. Never render arbitrary URLs
// supplied in a product's editable attributes.
export function readProductVideo(attributes: Record<string, unknown>): ProductVideo | null {
  const raw = attributes[PRODUCT_VIDEO_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const v = raw as ProductVideo;
  if (typeof v.ownerId !== "string" || !/^[a-f0-9-]{36}$/i.test(v.ownerId)
    || typeof v.cloudName !== "string" || !/^[a-z0-9_-]+$/i.test(v.cloudName)
    || typeof v.publicId !== "string" || !new RegExp(`^athimart/product-videos/${v.ownerId}/[a-f0-9-]{36}$`, "i").test(v.publicId)
    || !Number.isSafeInteger(v.version) || v.version <= 0
    || !Number.isInteger(v.bytes) || v.bytes <= 0 || v.bytes > MAX_VIDEO_BYTES
    || !Number.isFinite(v.duration) || v.duration <= 0 || v.duration > MAX_VIDEO_SECONDS
    || typeof v.proof !== "string" || !/^[a-f0-9]{64}$/.test(v.proof)
    || v.url !== videoUrl(v.cloudName, v.publicId, v.version)) return null;
  return { publicId: v.publicId, ownerId: v.ownerId, cloudName: v.cloudName, version: v.version,
    url: v.url, bytes: v.bytes, duration: v.duration, proof: v.proof };
}
