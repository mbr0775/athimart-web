# International release follow-up

## Implemented

- Optional Google Analytics is gated behind an explicit browser choice; no Google Analytics script is rendered before acceptance.
- Accept and reject have equal prominence. Privacy choices can be reopened on every route, including inside the seller app's website.
- Choices expire after 180 days; invalid, unavailable or expired storage does not grant consent.
- Withdrawal disables the tag, clears accessible analytics cookies, and reloads the page to unload the running script. Essential authentication storage is preserved.
- Privacy, terms and account deletion pages remain readable without making an analytics choice.

## Account deletion operations

The existing deletion pathway is a request sent to the monitored contact returned by `getPrivacyContact()`. It is not automatic account deletion.

An authorized operator needs to verify ownership without asking for passwords or verification codes; identify the associated authentication account, profile, addresses, uploaded media, seller and marketplace records; delete or anonymize data that is not subject to a documented retention requirement; process deletion with relevant service providers; and confirm the outcome to the requester. Retained records need a documented reason and retention period/criteria.

Do not treat disabling a seller, blocking an account, or signing out as completion. Before advertising readiness, exercise this process with a disposable account and confirm what remains in Supabase authentication, database records, and storage. No real user data was deleted during this change. Business retention rules and actual fulfillment remain unverified.

## Business and account decisions still required

- Confirm which overseas sellers can actually join and trade. The current checkout has Sri Lanka-specific delivery handling and several product flows use LKR. App installation in another country does not establish delivery or commercial coverage there.
- Review Play Console country availability, production access and the applicable trader declaration using verified business details. Do not guess legal status or self-certify on the owner's behalf.
- Complete accurate Data safety and reviewer access details, covering the embedded website and any enabled analytics.
- Review applicable EU/UK data protection, provider transfer arrangements and any representative requirements, plus applicable US privacy obligations. This code change is not legal certification.
- Inspect Vercel firewall/geographic rules and perform real US/EU access tests. Source review alone cannot verify these deployment settings.

The seller app uses the live website; this consent change takes effect after website deployment and does not require a new Android bundle.

## Verification on 20 December 2026

- Production build, TypeScript checks and targeted lint passed; all 167 automated tests passed.
- Browser checks verified no Google Analytics script after rejection, loading after acceptance, and removal after withdrawal/reload. Legal pages were readable without consent.
- Vercel project `mubassir-nasars-projects/athimart-web` is connected to `mbr0775/athimart-web`, production branch `main`, serving `www.athimart.com`.
- Vercel firewall status reported zero custom rules and zero IP blocks, with firewall and system mitigations enabled. This is not a substitute for tests from real US/EU locations.
