import { createClient } from "@/lib/supabase/server";
import { allowVideoRequest, cloudinaryConfig, validUploadTicket, verifyUploadedVideo, videoUploadTicket, VideoValidationError } from "@/lib/storage/product-video-server";

export const runtime = "nodejs";

async function uploader() {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return null;
  const [role, profile] = await Promise.all([
    client.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
    client.from("profiles").select("role,seller_approval_status,is_blocked").eq("id", user.id).maybeSingle(),
  ]);
  if (role.error || profile.error || !profile.data || profile.data.is_blocked === true) return null;
  return role.data?.role === "admin" || (["seller", "vendor"].includes(profile.data.role) && profile.data.seller_approval_status === "approved") ? user : null;
}

function json(value: object, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  if (!await uploader()) return json({ error: "Sign in as an admin or approved seller." }, 403);
  return json({ configured: Boolean(cloudinaryConfig()) });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Request origin is not allowed." }, 403);
  const user = await uploader();
  if (!user) return json({ error: "Sign in as an admin or approved seller." }, 403);
  const config = cloudinaryConfig();
  if (!config) return json({ error: "Video uploads are not connected yet. Ask the store owner to finish video setup." }, 503);
  if (!allowVideoRequest(user.id)) return json({ error: "Too many upload attempts. Please try again in 10 minutes." }, 429);
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return json({ error: "Request is too large." }, 413);
  try {
    const text = await request.text();
    if (text.length > 4096) return json({ error: "Request is too large." }, 413);
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid upload request." }, 400);
    if (body.action === "sign") return json(videoUploadTicket(user.id, config));
    if (body.action !== "verify" || !validUploadTicket(body, user.id, config.apiSecret)) return json({ error: "Your upload session expired. Please upload again." }, 400);
    const video = await verifyUploadedVideo(body.publicId, user.id, config);
    return json({ video });
  } catch (error) {
    return json({ error: error instanceof SyntaxError ? "Invalid upload request." : error instanceof Error ? error.message : "The video could not be verified. Please retry." }, error instanceof VideoValidationError ? 422 : 400);
  }
}
