import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, PRODUCT_VIDEO_KEY, readProductVideo, videoUrl, type ProductVideo } from "@/lib/products/product-video";

// Per-process retry guard; distributed protection belongs at the hosting edge.
const requests = new Map<string, { start: number; count: number }>();
export function allowVideoRequest(userId: string, now = Date.now()) {
  if (requests.size > 5000) for (const [key, entry] of requests) if (now - entry.start >= 600000) requests.delete(key);
  const entry = requests.get(userId);
  if (!entry || now - entry.start >= 600000) { requests.set(userId, { start: now, count: 1 }); return true; }
  return ++entry.count <= 30;
}

export function cloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const preset = process.env.CLOUDINARY_VIDEO_UPLOAD_PRESET?.trim();
  return cloudName && /^[a-z0-9_-]+$/i.test(cloudName) && apiKey && apiSecret && preset
    ? { cloudName, apiKey, apiSecret, preset } : null;
}

export function signCloudinary(parameters: Record<string, string | number>, secret: string) {
  const message = Object.keys(parameters).sort().map(key => `${key}=${parameters[key]}`).join("&");
  return createHash("sha256").update(message + secret).digest("hex");
}

function mac(value: object, secret: string) {
  return createHmac("sha256", secret).update(JSON.stringify(value)).digest("hex");
}

function equals(a: string, b: string) {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function videoUploadTicket(ownerId: string, config: NonNullable<ReturnType<typeof cloudinaryConfig>>, now = Date.now()) {
  const publicId = `athimart/product-videos/${ownerId}/${randomUUID()}`;
  const expires = now + 10 * 60 * 1000;
  const ticket = { publicId, ownerId, expires };
  const parameters = { timestamp: Math.floor(now / 1000), public_id: publicId,
    upload_preset: config.preset, overwrite: "false", allowed_formats: "mp4" };
  return { ...ticket, ticketProof: mac(ticket, config.apiSecret), parameters,
    signature: signCloudinary(parameters, config.apiSecret), apiKey: config.apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/video/upload` };
}

export function validUploadTicket(value: { publicId?: unknown; ownerId?: unknown; expires?: unknown; ticketProof?: unknown }, ownerId: string, secret: string, now = Date.now()) {
  if (value.ownerId !== ownerId || typeof value.publicId !== "string"
    || !new RegExp(`^athimart/product-videos/${ownerId}/[a-f0-9-]{36}$`, "i").test(value.publicId)
    || typeof value.expires !== "number" || value.expires <= now || value.expires > now + 10 * 60 * 1000
    || typeof value.ticketProof !== "string") return false;
  return equals(value.ticketProof, mac({ publicId: value.publicId, ownerId, expires: value.expires }, secret));
}

// Query Cloudinary ourselves; duration, size and file type in browser responses
// are untrusted. No video bytes travel through the Next.js server or Supabase.
export class VideoValidationError extends Error {}

export async function verifyUploadedVideo(publicId: string, ownerId: string, config: NonNullable<ReturnType<typeof cloudinaryConfig>>): Promise<ProductVideo> {
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/resources/video/upload/${encodeURIComponent(publicId)}?media_metadata=true`, {
    headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}` },
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("The uploaded video could not be verified. Please retry.");
  const asset = await response.json();
  // Admin resource details expose codecs at the top level; upload responses
  // and older environments may return the nested metadata representation.
  const videoCodec = asset.codec ?? asset.video?.codec ?? asset.video_metadata?.video?.codec;
  const audioCodec = asset.audio_codec ?? asset.audio?.codec ?? asset.video_metadata?.audio?.codec;
  if (asset.public_id !== publicId || asset.resource_type !== "video" || asset.type !== "upload" || asset.format !== "mp4"
    || !Number.isInteger(asset.bytes) || asset.bytes <= 0 || asset.bytes > MAX_VIDEO_BYTES
    || !Number.isFinite(asset.duration) || asset.duration <= 0 || asset.duration > MAX_VIDEO_SECONDS
    || !Number.isSafeInteger(asset.version) || asset.version <= 0
    || videoCodec !== "h264" || (audioCodec && audioCodec !== "aac")) {
    // This generated upload has never passed verification, so it cannot have
    // a valid save receipt. Best-effort removal avoids wasting the free quota.
    await destroyVideo(publicId, config).catch(() => {});
    throw new VideoValidationError("Use an MP4 with H.264 video and AAC audio, no longer than 30 seconds and no larger than 10 MB.");
  }
  const video = { publicId, ownerId, cloudName: config.cloudName, version: asset.version,
    url: videoUrl(config.cloudName, publicId, asset.version), bytes: asset.bytes, duration: asset.duration };
  return { ...video, proof: mac(video, config.apiSecret) };
}

async function destroyVideo(publicId: string, config: NonNullable<ReturnType<typeof cloudinaryConfig>>) {
  const parameters = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000), invalidate: "true" };
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/video/destroy`, {
    method: "POST", body: new URLSearchParams({ ...parameters, timestamp: String(parameters.timestamp),
      api_key: config.apiKey, signature: signCloudinary(parameters, config.apiSecret) }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Video cleanup failed.");
}

export function mergeProductVideo(form: FormData, attributes: Record<string, unknown>, ownerId: string, previous: Record<string, unknown> = {}) {
  const merged = { ...attributes };
  delete merged[PRODUCT_VIDEO_KEY];
  if (form.get("productVideoPending") === "true") return { attributes: merged, error: "Finish uploading your video before saving." };
  if (!form.has("productVideo")) {
    const existing = readProductVideo(previous);
    if (existing) merged[PRODUCT_VIDEO_KEY] = existing;
    return { attributes: merged, error: "" };
  }
  const raw = form.get("productVideo");
  if (raw === "") return { attributes: merged, error: "" };
  try {
    if (typeof raw !== "string" || raw.length > 3000) throw new Error();
    const video = readProductVideo({ [PRODUCT_VIDEO_KEY]: JSON.parse(raw) });
    if (!video) throw new Error();
    const existing = readProductVideo(previous);
    // Allow another admin to retain an existing video, including after key rotation.
    if (!existing || JSON.stringify(video) !== JSON.stringify(existing)) {
      const config = cloudinaryConfig();
      const { proof, ...metadata } = video;
      if (!config || video.ownerId !== ownerId || video.cloudName !== config.cloudName
        || video.version * 1000 < Date.now() - 24 * 60 * 60 * 1000 || video.version * 1000 > Date.now() + 60000
        || !equals(proof, mac(metadata, config.apiSecret))) throw new Error();
    }
    merged[PRODUCT_VIDEO_KEY] = video;
    return { attributes: merged, error: "" };
  } catch {
    return { attributes: merged, error: "Your video could not be verified. Upload it again before saving." };
  }
}
