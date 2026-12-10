// Owner-run maintenance only. Dry run by default; never deploy the service-role
// key to the browser. Use --apply only during a quiet maintenance period.
import { createHash } from "node:crypto";

const prefix = "athimart/product-videos/";
const required = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
const missing = required.filter(key => !process.env[key]);
if (missing.length) throw new Error(`Missing owner-only maintenance settings: ${missing.join(", ")}`);
const { NEXT_PUBLIC_SUPABASE_URL: database, SUPABASE_SERVICE_ROLE_KEY: serviceKey, CLOUDINARY_CLOUD_NAME: cloud,
  CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
const apply = process.argv.includes("--apply");
const cutoff = Date.now() - 48 * 60 * 60 * 1000;
const auth = { Authorization: `Basic ${Buffer.from(`${apiKey}:${secret}`).toString("base64")}` };
const dbHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Prefer: "count=exact" };

async function json(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Maintenance request failed (${response.status}); no further deletions will run.`);
  return { data: await response.json(), response };
}

// Read every listing, including inactive and sibling variants. Never guess
// whether a file is unused from a single seller's RLS-limited view.
// The Auth admin endpoint rejects accidental use of an anon/publishable key.
await json(new URL("/auth/v1/admin/users?page=1&per_page=1", database), { headers: dbHeaders });
const references = new Set();
let offset = 0;
while (true) {
  const url = new URL("/rest/v1/products", database);
  url.search = new URLSearchParams({ select: "id,attributes", order: "id.asc", offset: String(offset), limit: "1000" });
  const { data, response } = await json(url, { headers: dbHeaders });
  const count = response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
  if (!Array.isArray(data) || count === undefined) throw new Error("Could not verify complete product coverage; cleanup stopped.");
  for (const row of data) {
    const id = row.attributes?.product_video?.publicId;
    if (typeof id === "string") references.add(id);
  }
  offset += data.length;
  if (offset >= Number(count)) break;
  if (!data.length) throw new Error("Incomplete product scan; cleanup stopped.");
}

let cursor = "";
let candidates = 0;
do {
  const url = new URL(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/video/upload`);
  url.search = new URLSearchParams({ prefix, max_results: "500", ...(cursor ? { next_cursor: cursor } : {}) });
  const { data } = await json(url, { headers: auth });
  if (!Array.isArray(data.resources)) throw new Error("Could not scan video assets; cleanup stopped.");
  for (const asset of data.resources) {
    if (!asset.public_id?.startsWith(prefix) || references.has(asset.public_id)
      || !Number.isFinite(Date.parse(asset.created_at)) || Date.parse(asset.created_at) >= cutoff) continue;
    candidates++;
    if (!apply) { console.log(`Would remove unused video: ${asset.public_id}`); continue; }
    const check = new URL("/rest/v1/products", database);
    check.search = new URLSearchParams({ select: "id", "attributes->product_video->>publicId": `eq.${asset.public_id}`, limit: "1" });
    const { data: used } = await json(check, { headers: dbHeaders });
    if (!Array.isArray(used)) throw new Error("Reference check failed; cleanup stopped.");
    if (used.length) continue;
    const parameters = { invalidate: "true", public_id: asset.public_id, timestamp: String(Math.floor(Date.now() / 1000)) };
    const signature = createHash("sha256").update(Object.keys(parameters).sort().map(key => `${key}=${parameters[key]}`).join("&") + secret).digest("hex");
    const { data: destroyed } = await json(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/video/destroy`, {
      method: "POST", body: new URLSearchParams({ ...parameters, api_key: apiKey, signature }),
    });
    if (!["ok", "not found"].includes(destroyed.result)) throw new Error("A video could not be removed; cleanup stopped.");
    console.log(`Removed unused video: ${asset.public_id}`);
  }
  cursor = data.next_cursor || "";
} while (cursor);
console.log(`${apply ? "Cleanup" : "Dry run"} completed: ${candidates} unused videos older than 48 hours found.`);
