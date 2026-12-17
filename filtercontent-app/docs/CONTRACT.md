# Content Filter demo: shared contract

The Himalaya affiliate Content Filter as a demo you can click through. Built 16 Dec 2026 for Thomas's review.
Published at https://muara-studio.github.io/himalaya/filtercontent/ (noindex).

## Decisions (Thomas, 16 Dec 2026)
- **Offline only.** There is no server. GraphQL runs inside the browser:
  - `graphql` (graphql-js) executes a schema against a local store.
  - The store persists to `localStorage`, key prefix `hcf:`.
  - Seed data is loaded on the first visit. A "Reset demo" button restores the seed.
- **Video detection works on a real uploaded file.**
  - The tester picks a video file. The duration is read from the file in the browser (HTMLVideoElement `loadedmetadata`).
  - The tester pastes a caption and a link.
  - The checks run in the browser. Scoring uses rules only. The face tag uses a small face detector that runs in this browser. See "Video checks".
  - Ready-made sample videos are also available. They are short MP4s generated locally (ffmpeg), plain colour cards with a label, no people. Use at least three: one too short, one good, one too long. They are 1080x1920; the too-long one is 1920x1080 so it also fails the vertical check.
- **Scope v1: the full Content Filter**
  - Himalaya team dashboard plus the creator portal.
  - Affiliate database, Desha 17's monthly list, video filter, sample requests, commission tiers, reports, and a step-by-step guide.
  - The community CRM (members, points) comes later. Show it only as a greyed "Coming next" item in the sidebar.
- **Source** lives in the public repo `Muara-Studio/himalaya`, folder `filtercontent-app/`. The build goes to `filtercontent/` in that repo.
  - The local git root is `himalaya-revamp/dist/`.
  - `tools/build-dist.sh` protects both folders.
- **Look**
  - Same structure and feel as the Providea Loyalty dashboard (`providea/apps/web`). Read `src/styles.css`, `src/features/owner/dashboard-shell.tsx`, `src/features/owner/ui.tsx`, `owner.css`, and the token files in `providea/site/loyalty/css/` (`ui-tokens.css`, `loyalty-tokens.css`).
  - Copy the patterns: shell, sidebar, page heads, cards, tables, spacing, radius, type scale.
  - Different accent: **Himalaya green**. Primary `#006768`, hover `#00524F`, deep `#00403F`, subtle surface `#E3F1EF`. Orange `#FE7F22` is only for small highlights such as "Proposed" pills and attention dots.
  - White base, Inter, Tabler icons. No emoji, no em dash, no monospace.
  - Truncate long text with a tooltip. Equal-height cards.
  - Do not copy Providea brand names, logos or copy. Brand shown: "Himalaya Hub · by Albarsha", and Desha 17 as the agency.
- **Language:** English UI, matching the English deck.

## Stack
- Vite + React 19 + TypeScript + Tailwind v4 + TanStack Router with **hash history**, because GitHub Pages serves a subpath. Vite `base: './'`.
- `graphql` package for the schema and execution. Optionally a small `useQuery`/`useMutation` hook over it, or TanStack Query wrapping `graphql()` calls.
- No backend. It must also work when the network is off after the first load.
- Network calls: a pasted TikTok or Shopee Video link goes to the link reader (`VITE_LINK_READER_URL`, the Cloudflare Worker `himalaya-link-reader`, live since 17 Dec 2026). A full TikTok link falls back to TikTok oEmbed (`GET https://www.tiktok.com/oembed?url=...`, CORS `*`) when the reader fails. Offline both fail softly and the manual flow stays. TikTok's player loads only when the person clicks "Load TikTok player". No other third-party calls; the face model is self-hosted.
- Build: `npm run build`, which writes to `../filtercontent/`. Add `<meta name="robots" content="noindex">`.

## Domain facts
Source of truth: `himalaya-affiliate/brief/shopee-pivot-brief.md`. Do not invent other business numbers.
- Platforms: Shopee first (share link, video, LIVE), then TikTok (yellow cart).
- Tiers:

  | Tier | Followers | Commission | Sample route |
  |---|---|---|---|
  | Nano | under 10K | 7% single SKU / 10% bundle (current) | Shopee Seller Center |
  | Micro | 10K–100K | 15% (Proposed) | manual shipment |
  | Mid | 100K–500K | 20% (Proposed, band proposed 17 Dec) | manual shipment |
  | Macro | 500K–1M | 20% (Proposed) | manual shipment |
  | Mega | over 1M | 25% (Proposed) | manual shipment |

- Full commission, no paid posts.
- 3 SKUs of samples per affiliate on average.
- Target: 5,000 active affiliates today, 15,000 target.
- Desha 17 (an Albarsha subsidiary) submits a list every month. Himalaya approves or rejects each name.
- Products (SKUs) for links and samples: Acne Calming Neem Moisturizer, Dark Spot Clearing Turmeric, Brightening Vitamin C Orange, Hydra Plump Aloe Vera, Moisturizer Gel Micro Boba, plus 1 bundle.
- Seed sample data must match the dashboard mockups (`himalaya-affiliate/mockups/platform/platform-en.html`):
  - Active 6,912 of 15,000.
  - December list from Desha 17: 1,734 names, of which 1,528 approved and 206 waiting. Seed a realistic subset of about 300 creator records. Show the totals as aggregate counters, so they read 6,912 and so on.
  - By tier: Nano 6,410, Micro 402, Mid 58, Macro 28, Mega 14 (Macro 86 split by the Mid band, 17 Dec).
- Label every screen "Sample data" in a small tag.

## GraphQL schema (minimum)
Types:
- `Affiliate`: id, handle, name, platform (SHOPEE, TIKTOK, BOTH), tier, followers, agency, status (WAITING, APPROVED, ACTIVE, REJECTED), submittedMonth, affiliateCenter: Boolean, duplicateOf, samplesSent, lastSaleDate, commissionRate, gmv.
- `Submission`: month, agency, total, approved, rejected, waiting, affiliates.
- `Video`: id, affiliateId, fileName, durationSec, caption, link, platform, checks: [Check], score, status (PASSED, NEEDS_REVIEW, NOT_USED), reviewerChecklist.
- `Check`: key, label, pass, detail, required.
- `SampleRequest`: id, affiliateId, skus: [String], route (SELLER_CENTER, MANUAL), status (REQUESTED, APPROVED, SHIPPED, DELIVERED, REJECTED), createdAt.
- `Stats`: activeCount, target, byTier, byPlatform, byAgency, waitingCount.
- `Product`: id, name, shopeeUrlPattern, tiktokUrlPattern.

Queries:
- `stats`
- `affiliates(filter, search, page)`
- `affiliate(id)`
- `submission(month)`
- `videos(status)`
- `sampleRequests(status)`
- `products`

Mutations:
- `submitList(month, rows)`: Desha 17 uploads CSV or pastes rows.
- `decideAffiliates(ids, decision, reason)`
- `checkVideo(input)`: runs the checks and stores the video. Input has `platform` and, for BOTH, `tiktokLink`.
- `reviewVideo(id, checklist, decision)`
- `requestSample(affiliateId, skus)`
- `updateSample(id, status)`
- `resetDemo`

Every mutation is logged in an activity log (who, what, when), shown on the overview and the record pages.

## Video checks (rules only, updated 16 Dec after Thomas's review)
Scoring uses rules only. The face tag uses a small face detector that runs in this browser.

Every check has `weight` (maximum points), `points` (earned) and `state` (PASS, PARTIAL, FAIL). The score is the earned points over the maximum. PARTIAL shows amber with "3 / 10 pts".

- **Length (15 s minimum, longer is better), 20 points, required:** read from the file. Under 15 s: 0 points and the video is not used. 15 s earns 8 points, rising in a straight line to 20 at 60 s. There is no upper limit: 60 s and longer earn 20 (a 138 s video earns 20).
- **Resolution, 10 points, not required:** the short side decides. 360 px or less earns 0, rising in a straight line to 10 at 1080 px. For example 576 px earns 3 and 720 px earns 5. Partial detail: "576 px short side. Downloaded copies are often lower than the original."
- **Link first, then the file** (16 Dec): the link field(s) sit above the video file in "Check a video" and the creator upload.
- **TikTok link check:** the creator's own TikTok video link is the official one (the product is attached through the yellow cart).
  - It passes when the link is a valid `tiktok.com/@user/video/<id>` link (TikTok's redirect may leave the user empty: `tiktok.com/@/video/<id>`).
  - oEmbed confirmed (creator present): "TikTok video by @handle. Yellow-cart product is confirmed from the TikTok Shop affiliate report in the live system."
  - oEmbed failed or offline: "Link format is valid; video not confirmed (offline)." oEmbed answered without a creator: "Link format is valid; video not confirmed (TikTok sent no creator)."
  - `vt.tiktok.com` and `vm.tiktok.com` short links pass the format check with "Short link, video not confirmed in this demo." The browser cannot resolve them: oEmbed answers them with a 400 without a CORS header, and the redirect has no CORS header either. The UI says: "Open the link and copy the full tiktok.com/@user/video/... address to load the preview."
  - The old registered product links (TikTok Shop product pages, registered vt.tiktok.com links) still pass.
- **Caption and creator from TikTok** (16 Dec, oEmbed; since 17 Dec the link reader comes first, see "Link-only scoring"): oEmbed `title` fills the caption (still editable), `author_unique_id` / `author_name` give the creator, `thumbnail_url` is shown. The handle is looked up in the affiliate database: found selects that affiliate, otherwise "@handle is not in the affiliate database yet". States: loading, "Caption and creator from TikTok", "Could not reach TikTok. Paste the caption yourself."
  - **Seen 16 Dec 2026:** TikTok oEmbed often answers with only `embed_product_id`, `type` and `html`, with no title, author or thumbnail (Thomas's video 7627930071541583124 and others). Then the UI says "TikTok did not share the caption or creator for this link. Paste the caption.", shows the video id, and offers TikTok's player built from the id (`https://www.tiktok.com/player/v1/<id>`, never their html), loaded on click.
  - In the live system the caption, creator and length come from the TikTok Display API after the creator connects TikTok.
  - Shopee has no public oEmbed. The Shopee tab says so in one line; the caption stays manual.
- **Face or faceless tag** (16 Dec): MediaPipe Tasks Vision face detector (`@mediapipe/tasks-vision` 1.4.0, BlazeFace short range). The wasm and the `.tflite` are self-hosted in `public/models/` and lazy-loaded when a video is checked. 8 frames are sampled across the video. A face in 2 or more frames means Face; the detail says "a face in 5 of 8 frames". Source: "From the video file (on-device face detector)". Not scored. Stored on `Video.faceTag`; the reviewer checklist pre-fills face or faceless from it and a person can change it. If the model fails to load, the reviewer chooses by hand. The library's usage logging to Google is cut out at build time (`vite.config.ts`).
- **Link-only scoring** (Thomas, 17 Dec 2026): after a link is pasted, the reader fills the creator, caption, length, frame size and the ad flag, and the live result runs at once, without a file.
  - Length, vertical 9:16 and resolution are scored from the link. Their source is "From TikTok" or "From Shopee" instead of "From the video file". Resolution from the link says "576 px short side, as TikTok serves it."
  - TikTok `isAd` counts as the commercial content label (source "From TikTok": "TikTok marks this post as an ad (commercial content label).").
  - Views and likes show as small info under the link ("Info only, not scored").
  - Shopee shares the length only (no frame size on 17 Dec 2026), so vertical and resolution wait: "Shopee did not share this. Upload the file to add the face tag and frames." and the video stays "Needs review".
  - The face tag and the frame strip still need the file: "Upload the file to add the face tag and frames (optional)." They never block the score.
  - A file picked later takes over for the file checks. A link value that differs is named in the detail ("40 s. ... TikTok says 138 s.").
  - Reader states: loading ("Reading the video from TikTok: creator, caption, length and size."), filled ("Read from TikTok"), failed ("Could not read this link. Paste the caption and pick the video file." plus the reader's reason). When the reader fails the manual flow stays.
  - "Check content" saves without a file (`fileName` empty, `fileAttached: false`, `fromLink`). The drawer offers "Attach the file" for it.
  - Bulk check: rows without a caption, seconds or creator are read from their link first, 2 links at a time. The reader fills empty cells only.
  - Stored on `Video.fromLink` (`source, durationSec, width, height, isAd, views, likes`); `VideoInput.fromLink` takes the same fields.
- **"Check content"** is the button that stores the result (team and creator portal), renamed from "Save result" and "Send for review".

Earlier rules (15 Dec), with the changes above applied:
- **Duration 15–60 s:** replaced by the length scale above.
- **Himalaya product link present:** the link matches a Himalaya product URL pattern.
  - Shopee: `shopee.co.id/...himalaya...`, `shope.ee/...` short links that are registered in the product table, or an `id.shp.ee/...` registered link.
  - TikTok: `vt.tiktok.com/...` or a TikTok Shop product link registered in the table.
  - Seed each product with one Shopee and one TikTok example link, and show "Copy" in the creator portal.
  - Unknown or non-Himalaya links fail, and the reason is shown.
- **Hashtags, 12 points:** `#himalayaid` alone earns 8; the variant hashtag adds 4. The detail names what is missing.
- **Mention, 8 points:** `@himalayaid`.
- **Caption matching** (16 Dec): the caption is normalised first (NFKC, zero-width characters U+200B to U+200D, U+FEFF and U+2060 removed, full-width ＃ and ＠ made plain). Tags match case-insensitively with no character needed before them, so "care#himalayaid", "#himalayaid#neem", "@himalayaid." and "(@himalayaid)" count. A following letter, digit or underscore blocks a match (`#himalayaidn`, `@himalayaid_x`); "." or "#" does not.
- **Restricted words:** fail on `cures`, `removes`, `menyembuhkan`, `menghilangkan`, `antibacterial`, `7 days`, `before after`. Suggest a safer word for each, e.g. "helps care for".
- **Ad label:** the caption has `#ad` or `#iklan`, or the "commercial content" toggle is on.
- **Platform panel** (added 16 Dec): the video and affiliate-link check starts with tabs "Shopee" | "TikTok" | "Both".
  - Shopee tab: only Shopee patterns (shopee.co.id Himalaya product pages, registered shope.ee and id.shp.ee short links). Shopee hints: share link, Affiliate Center.
  - TikTok tab: only TikTok Shop product links and registered vt.tiktok.com links. TikTok hints: yellow cart, commercial content toggle.
  - Both tab: two link fields (Shopee and TikTok), each checked against its own patterns, one result per platform. Both are required; the link weight is split 10 + 10.
  - The chosen platform is saved on `Video.platform` (SHOPEE, TIKTOK, BOTH) and filters the queue on `#/videos` (tabs). A Shopee or TikTok filter also lists BOTH videos.
  - The tab is in the URL, e.g. `#/videos?platform=shopee`, so the guide can deep-link to it.
- **Vertical 9:16** (added 16 Dec): read from the file (`videoWidth`, `videoHeight`). Pass when height > width and the ratio is close to 9:16 (within 0.06 of 0.5625).
- **Minimum 720p** (added 16 Dec): replaced the same day by the resolution scale above.
- **Frame strip for the reviewer** (added 16 Dec): 4 thumbnails at 0.5 s, 1.5 s, 2.5 s and the middle of the video, drawn on a canvas (seek plus drawImage), stored as small JPEG dataURLs in `Video.frames`. The reviewer uses them to tick "pack shown in first 3 s" and "product visible".
- **Source on every check** (added 16 Dec): `Check.source` is "From the video file", "From the caption", "From the link" or "Reviewer". The UI shows it next to each rule.
- **Human checklist** for the reviewer: product visible, pack shown in the first 3 s, face or faceless (pre-filled from the face detector).
- **Weights (maximum points):** length 20, link 20, vertical 10, resolution 10, hashtags 12, mention 8, restricted words 12, ad label 8 (total 100). The reviewer checklist and the face tag are not scored.
- **Score:** earned points out of 100, with the pass mark 65% and both required checks (length, link) not failed. Status is PASSED, NEEDS_REVIEW or NOT_USED. There is no "revision" action.

## Agency rules (Thomas, 16 Dec 2026)
Replace the Google Sheet the brand, Desha 17 and other agencies share. Decisions and open questions: `keputusan.md`.
- **Albarsha performance fee (Full Commission model), Proposed:** % of NMV (completed affiliate orders, from the AMS report), charged to Himalaya, on top of the creator commission that Shopee or TikTok pays. Mega and Macro 10%; Mid, Micro and Nano 15% (Thomas, 17 Dec; `src/lib/fees.ts`). `#/commission` shows the table; `#/reports` shows NMV next to GMV, "Albarsha fee (est.)" per creator, the total and a by-tier breakdown, also in the CSV. Sample NMV is about 90% of GMV.
- **Creator claims `#/claims`:** Shopee username, profile link, agency, claim date and time, Targeted Campaign (Added / Not yet), evidence (outreach chat screenshot or sample approval), status Claimed, Conflict, Released, Expired.
  - The first agency to register a username and add the creator to its Targeted Campaign owns the commission. A later claim by another agency is "Conflict: claimed by <agency> on <date>". The Himalaya team compares both side by side and keeps the first, transfers, or releases. Every action is logged.
  - 14-day lock: no video and no sale within 14 days of the claim means Expired (logged); another agency can claim then. The page shows "Lock ends in N days".
  - Evidence images are downscaled in the browser to small JPEG dataURLs; thumbnail in the table, full image in a drawer.
  - Agencies: Desha 17, "Agency B (sample)", "Agency C (sample)". Each runs its own Targeted Campaign in Shopee AMS ("Desha 17 · Targeted Campaign").
  - The monthly list duplicate check reads the claims table. A Desha 17 upload registers a claim per name, timed at upload.
- **Agency access `#/agencies` (proof of concept):** one card per agency with an offline QR code to `https://muara-studio.github.io/himalaya/filtercontent/#/agency/<slug>`, Open dashboard, Copy link, Download QR (PNG). `#/agency/<slug>` is the scoped dashboard (creators, claims, conflicts, list approval status, fee from its creators) and switches the role view to that agency. Banner: "Planned feature. This is a proof of concept: in the live system each agency signs in to its own dashboard at himalaya.albarsha.group. Here the link opens a demo view with sample data."
- GraphQL: `Agency`, `Claim`, `Evidence`; queries `claims`, `claim`, `agencies`, `agency(slug)`; mutations `claimCreator`, `resolveClaim(id, decision, note)`, `addClaimEvidence`, `markTargetedCampaign`.

## Step-by-step guide
- A first-visit guided tour, with coach marks spotlighting the real UI, for both roles. Use a role switcher in the top bar: "Himalaya team" / "Creator view" / "Desha 17".
- A "Guide" page lists the steps as checklists. Each step deep-links into the screen and ticks itself when the action is done in the demo (stored state).
  - Himalaya team: 1. Review Desha 17's monthly list, 2. Approve or reject, 3. Check a video, 4. Approve a sample, 5. Read the weekly report.
  - Creator: 1. Sign up and connect Shopee, 2. Copy your link, 3. Request 3 SKUs, 4. Upload a video and see the score, 5. See your tier.
  - Desha 17: 1. Upload the monthly list (CSV or paste), 2. Track approval status, 3. Open your agency dashboard from the QR, 4. Check your claims.
  - Himalaya team (16 Dec): also "Resolve a claim conflict".

## Pages
Hash routes:
- `#/` Overview: KPIs, progress 6,912 / 15,000, this month's list status, to-dos, activity.
- `#/database`: the full affiliate database with filters (tier, platform, agency, status, month), search, a detail drawer, and CSV export.
- `#/submissions`: the monthly list from Desha 17. Automatic checks per row (followers verified, duplicate across agencies, Affiliate Center access), bulk approve/reject with a reason, and an upload or paste of a new list as Desha 17.
- `#/videos`: the queue plus "Check a video" (upload, caption, link, live check results, score), and the reviewer checklist.
- `#/samples`: requests with route and status pipeline, approve, mark shipped and delivered.
- `#/commission`: tier table, upgrade candidates, rates (Proposed).
- `#/reports`: weekly report (GMV per creator from seed sample data, approved videos, tier mix), export.
- `#/claims`: creator claims, conflicts, 14-day lock, evidence (16 Dec).
- `#/agencies`, `#/agency/:slug`: agency access with QR codes, and the scoped agency dashboard (16 Dec, proof of concept).
- `#/guide`
- `#/creator/*`: creator portal in a phone frame on desktop, full screen on a phone. Sign up, links, samples, upload video, score, tier.
- Settings: reset demo, about this demo.

## Quality bar
- Works at 390, 768, 1280 and 1440 widths.
- Every button does something real in the demo. No dead links.
- Empty, loading and error states are handled.
- `npm run build` passes, with no console errors.
- Check in the browser with Playwright: `providea` has it, and `motoijo-web/tools/node_modules` has Playwright with system Chrome as the fallback.
