This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Shared product-entry options

Admin and seller forms use searchable selectors for Import country, Imported from, and variant Colour. Sellers can select a suggestion, clear an optional field, or enter a custom value. A new colour is shared after the product is successfully saved; adding a draft variant alone does not save it globally.

Apply `supabase/migrations/20261210090000_shared_product_option_values.sql` to the application's Supabase database to enable the persistent shared catalogue. It backfills existing colours and import origins, records future product saves transactionally, deduplicates values regardless of casing and repeated spaces, and keeps options after their original products are deleted. Only approved, unblocked sellers and admins can read the catalogue; clients cannot write to it directly.

Before this migration is applied, suggestions fall back to the first 1,000 products visible to the signed-in user under existing database policies. That fallback does not retain options after those products are removed. Standard country and colour suggestions remain usable if the saved-options request fails.

## Product videos

Admin and approved seller product forms support optional Cloudinary-hosted videos. Supabase stores only video references in the existing product attributes. See [product video setup](docs/product-videos.md) for the four private settings, signed preset, testing and storage cleanup. Until configured, products can still be saved without video.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
