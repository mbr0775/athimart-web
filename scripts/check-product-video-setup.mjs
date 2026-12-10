// Run: node --env-file=.env.local scripts/check-product-video-setup.mjs
const names = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLOUDINARY_VIDEO_UPLOAD_PRESET"];
const missing = names.filter(name => !process.env[name]?.trim());
if (missing.length) {
  console.error(`Video setup incomplete. Add these server settings: ${missing.join(", ")}`);
  process.exitCode = 1;
} else {
  try {
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret, CLOUDINARY_VIDEO_UPLOAD_PRESET: preset } = process.env;
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/upload_presets/${encodeURIComponent(preset)}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Cloudinary could not verify the signed preset. Check the account settings and preset name.");
    const data = await response.json();
    if (data.unsigned !== false) throw new Error("Use a Signed preset. Unsigned uploads are not supported.");
    console.log("Cloudinary credentials and signed upload preset verified. No video was uploaded.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Cloudinary setup could not be checked.");
    process.exitCode = 1;
  }
}
