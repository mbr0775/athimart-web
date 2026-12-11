# Product video setup

The website supports one optional video per saved product/variant. Admin and seller Add/Edit forms share the uploader. A new listing created with several variants shares that video across the new rows; editing a variant changes its video and any new variants created in that edit, not every existing sibling. Existing images and Supabase authentication, database and storage remain in place.

## Activate Cloudinary

1. Create a Cloudinary Image and Video free account at https://cloudinary.com/users/register_free. Check its current free-plan limits at https://cloudinary.com/pricing. Delivery, storage and processing share credits; free hosting is not unlimited.
2. In the Cloudinary product environment, open Settings → Upload → Upload presets and create a **Signed** preset named `athimart_product_videos`. Permit MP4. Keep public delivery enabled and permit the server-provided public ID. Do not configure eager transformations or a naming/folder override. No unsigned preset is needed.
3. Find the environment's cloud name, API key and API secret under API Keys. Enter these settings privately in the website's `.env.local`:

   ```dotenv
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   CLOUDINARY_VIDEO_UPLOAD_PRESET=athimart_product_videos
   ```

   All four are **server settings**. Never prefix them with `NEXT_PUBLIC_`, commit real secrets, or put the secret in a product field. The browser receives only the public API key, preset, asset identifier and a signed upload request.
4. Run `node --env-file=.env.local scripts/check-product-video-setup.mjs`. It verifies credentials and the signed preset without uploading media or printing secrets. Restart the development server.
5. Add the same four settings to the hosting project's environment variables and deploy the code. Setting local variables alone does not enable production uploads. No Supabase migration or additional bucket is needed.
6. Test one small MP4 as an admin and an approved seller: select, preview, upload, save, reopen, then play it on the public product page. Test cancellation, replacement, removal, invalid files and mobile playback. The account owner must perform this real-service test after account setup.

## Behaviour and limits

- One MP4, no longer than 30 seconds and at most 10 MiB (displayed as 10 MB). Use H.264 video and AAC audio (or no audio). Files are not automatically compressed or transcoded; export/compress incompatible source clips before uploading.
- Files go from the browser directly to Cloudinary, avoiding Vercel's request-body limit and Supabase Storage usage. Only a validated reference and a tamper-resistant receipt are saved in `products.attributes.product_video`.
- Cloudinary's authoritative metadata is checked before a reference can be saved. Client-side size/duration validation also runs before upload. Presets do **not** provide a per-preset file-size cap: a bypassed client can temporarily upload a larger file, but verification rejects it and attempts cleanup. Account-wide limits and usage monitoring remain necessary.
- Only authenticated admins and approved, unblocked sellers can obtain signed uploads. Asset IDs are generated under the uploader's user ID. Existing product actions enforce product ownership. Cross-origin signing requests and forged references are rejected.
- A process-local retry limit is included. For a public multi-instance deployment, configure platform rate limiting for POST `/api/product-videos`; the local guard is not a distributed quota or spending cap.
- Upload tickets expire after 10 minutes for application verification. A new reference must first be saved within 24 hours of upload; existing saved references remain editable after that. Cloudinary's own upload signatures follow its separate validity policy.
- Uploads show progress and can be retried/cancelled. Save Draft, Add Product and Save Changes finish a selected or in-progress video upload, verify it, and then resume the original form submission with its verified reference. Failed uploads keep the form open and show the actual failure. Repeated Save clicks share one upload and one resumed submission. A failed replacement preserves the previous video. Removal/replacement takes effect after saving. Other required fields and unfinished colour/size entries still need to be completed.
- The uploader recommends a 3:4 frame (1080 × 1440 px) for Abayas, a 4:5 frame (1080 × 1350 px) for standard product cards, and offers the editorial 1:1.12 frame (1000 × 1120 px) as another preview. The full video is contained within the selected frame without stretching, and its actual dimensions are displayed after metadata loads. This is a framing preview and recording/export guide; it does not crop or re-encode the uploaded file. Sellers who want to crop should export their footage at the recommended ratio before uploading.
- Customers get a Video button beside the image thumbnails. Products with photos request the video only when that view is selected; playback requires pressing the player control. When no usable photo is available, the product detail preview shows the video automatically, muted and looping with playback controls. A video that fails to load offers a retry. Images, zoom and cart remain available.
- Homepage product sections and catalogue cards also offer a Video button. Cart and checkout retain the selected product's video and refresh media from the active catalogue, including for older carts. A video opens in a dismissible player after a click; it never starts while browsing the page. Listings without a photo use a fixed-size Cloudinary first-frame image. Cart media refreshes do not change prices, quantities or checkout validation.
- Video metadata is excluded from customer specifications and custom attributes editors. This feature adds website playback; the Flutter app can continue using its existing product data, but a native video player is not added by this change.

## Storage cleanup

Removing a saved reference does not immediately destroy the Cloudinary file: several variant rows may still use it. Abandoned, cancelled, replaced or deleted-product media can otherwise accumulate.

The owner maintenance script scans all product rows, including inactive listings, and lists unused files in the `athimart/product-videos/` namespace older than 48 hours. It requires the existing settings plus a **private owner-only** `SUPABASE_SERVICE_ROLE_KEY` to see every database reference. Do not add that key to any client code. Keep a separate private maintenance environment file.

```sh
node --env-file=.env.maintenance.local scripts/cleanup-product-videos.mjs
```

This defaults to a dry run. Review the output. To delete those unused assets, run during a quiet maintenance period with product edits paused:

```sh
node --env-file=.env.maintenance.local scripts/cleanup-product-videos.mjs --apply
```

The script fails closed on incomplete database scans and checks references again before each deletion. No cleanup schedule is installed automatically. Run maintenance regularly and monitor Cloudinary storage/delivery credits in the account dashboard.

## Implementation references

- Signed uploads: https://cloudinary.com/documentation/authentication_signatures
- Presets: https://cloudinary.com/documentation/upload_presets
- Authoritative media metadata: https://cloudinary.com/documentation/admin_api
