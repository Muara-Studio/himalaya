# Content Filter demo: architecture

Offline, clickable demo of the Himalaya affiliate Content Filter. Rules and scope: [CONTRACT.md](CONTRACT.md). Decisions: [keputusan.md](keputusan.md).

## Run it
```sh
npm install            # pinned versions
npm run dev            # http://localhost:3047/#/
npm test               # video check tests (node --test, no extra packages)
npm run build          # tsc + vite build into ../filtercontent/ (noindex)
npm run samples        # rebuild public/samples/*.mp4 (needs ffmpeg + python3 PIL)
```
Browser check of the build (Playwright from `motoijo-web/tools`, system Chrome):
```sh
cd .. && python3 -m http.server 3048 --bind 127.0.0.1   # serves himalaya-revamp/dist, in the background
node tools/check.mjs  http://127.0.0.1:3048/filtercontent/ <outDir> [routes...]   # screenshots 1440 + 390, console errors, clipped text, em dashes, sideways scroll
node tools/check-flows.mjs http://127.0.0.1:3048/filtercontent/ <outDir>           # tour, drawer, CSV, bulk approve, reject, Desha 17 upload, reset
node tools/check-claims.mjs http://127.0.0.1:3048/filtercontent/ <outDir>          # claim conflict and resolve, evidence upload, QR and agency view, expired, fee totals
node tools/check-bulk.mjs http://127.0.0.1:3048/filtercontent/ <outDir> [readerUrl] # Shopee Video link, new creator, bulk check, attach file, CSV (17 Dec)
node tools/check-link.mjs http://127.0.0.1:3048/filtercontent/ <outDir> [tiktokLink] [handle]  # link-only scoring through the live reader, no file (17 Dec)
node tools/proof-shots.mjs http://127.0.0.1:3048/filtercontent/ <outDir> <video> [readerUrl]  # deck proof screenshots, 1440 x 900
```
Add `?tour=off` to a hash URL (`#/videos?tour=off`) to stop the first-visit tour, or set `localStorage["hcf:tour-seen"]`.

## Folders
```
src/
  main.tsx              React root, QueryClientProvider, RouterProvider
  router.tsx            every route (hash history). Search params are loose strings.
  styles.css            Tailwind v4 + tokens + app.css, and the @theme colour names
  styles/tokens.css     design tokens (Himalaya green on the Providea Loyalty structure)
  styles/app.css        shell and component classes (hcf-*)
  app/shell.tsx         sidebar, top bar (role switcher, Guide, Reset demo), phone drawer, CoachMarks, Toaster
  app/nav.ts            sidebar groups per role, page titles
  app/role.ts           demo role (TEAM, DESHA, CREATOR) + the creator id the portal acts as
  components/ui.tsx     UI primitives (see below)
  components/icons.tsx  Tabler icons with house defaults
  features/guide/       guide checklist, completeStep(), coach-mark tour
  features/activity.tsx activity log views
  features/claims.tsx   claim status and lock, evidence thumbs and drawer, claim drawer (compare + resolve), register dialog, PoC banner
  features/affiliate.tsx status pill, row checks, record drawer, reject dialog
  gql/schema.ts         GraphQL SDL (buildSchema)
  gql/resolvers.ts      every query and mutation over the store
  gql/client.ts         gql(), useGql(), useGqlMutation(), queryClient
  gql/fragments.ts      AffiliateFields, VideoFields, CheckFields, SampleFields, ActivityFields
  gql/types.ts          result types for components
  store/types.ts        store shapes
  store/seed.ts         deterministic seed (~312 records + counters), SEED_VERSION, constants
  store/products.ts     product table with link patterns and registered links
  store/store.ts        localStorage store: getDb(), mutate(), resetDb(), storage helpers, logActivity()
  lib/checks.ts         video and link checks, pure functions
  lib/checks.test.ts    tests (npm test)
  lib/video-file.ts     readVideoFile(): duration, size and 4-frame strip from a real file
  lib/samples.ts        sampleVideos with suggested captions and links, sampleUrl()
  lib/fees.ts           Albarsha fee rates (ALBARSHA_FEE), albarshaFee(), feeSummary(), sampleNmv(); tests in fees.test.ts
  lib/claims.ts         claim rules: rivalClaim(), 14-day lock (lockState, shouldExpire), suggestDecision(), decide(); tests in claims.test.ts
  lib/image.ts          downscaleImage(): evidence screenshot to a small JPEG dataURL
  lib/format.ts         numbers, Rupiah, dates, labels
  lib/csv.ts            downloadCsv(), parseCsv()
  lib/bulk.ts           bulk check rows: parseBulk(), checkBulkRow() (no file: WAITING checks), failedLabels(), exampleRows(); tests in bulk.test.ts
  lib/link-reader.ts    link reader client: readerUrl() (Settings or VITE_LINK_READER_URL), readLink(), parseReading(), metaOf() (the link facts that score
                        length, vertical and resolution without a file, runChecks `fromLink`), Shopee Video link kinds; tests in link-reader.test.ts
features/video/bulk.tsx         "Bulk check" panel (#/videos?mode=bulk)
features/video/new-creator.tsx  "Add @handle as a new creator" inline form
features/video/use-shopee.ts    link reader lookup for Shopee Video links
features/video/use-tiktok.ts    TikTok lookup: link reader first (full and vt/vm links), oEmbed fallback for full links; lookupTiktok()
  pages/                one file per route (stubs marked STUB at the top)
public/fonts            Inter (OFL)
public/models           MediaPipe vision wasm + loader (from @mediapipe/tasks-vision 1.4.0) and blaze_face_short_range.tflite, about 15.3 MB
public/samples          sample-10s.mp4 (1080x1920), sample-30s.mp4 (1080x1920), sample-75s.mp4 (1920x1080)
tools/                  make-samples.sh, check*.mjs, proof-shots.mjs
tools/link-reader/      Cloudflare Worker himalaya-link-reader (live, built in with .env.production), parse.js + tests, local.mjs, README
```

## Add or build a page
Routes and sidebar items already exist for every page in the contract. To build one, **replace the stub file**; do not touch `router.tsx` or `nav.ts` unless you add a new route.

| Route | File | Export | Owner |
|---|---|---|---|
| `#/` | `src/pages/overview.tsx` | `OverviewPage` | built |
| `#/database` | `src/pages/database.tsx` | `DatabasePage` | built |
| `#/submissions` | `src/pages/submissions.tsx` | `SubmissionsPage` | built |
| `#/videos` | `src/pages/videos.tsx` | `VideosPage` | stub |
| `#/samples` | `src/pages/samples.tsx` | `SamplesPage` | stub |
| `#/commission` | `src/pages/commission.tsx` | `CommissionPage` | stub |
| `#/reports` | `src/pages/reports.tsx` | `ReportsPage` | stub |
| `#/claims` | `src/pages/claims.tsx` | `ClaimsPage` | built 16 Dec |
| `#/agencies` | `src/pages/agencies.tsx` | `AgenciesPage` | built 16 Dec (PoC) |
| `#/agency/$slug` | `src/pages/agency.tsx` | `AgencyPage({ slug })` | built 16 Dec (PoC) |
| `#/guide` | `src/pages/guide.tsx` | `GuidePage` | working, may be extended |
| `#/settings` | `src/pages/settings.tsx` | `SettingsPage` | stub |
| `#/creator`, `#/creator/$section` | `src/pages/creator/CreatorPortal.tsx` | `CreatorPortal({ section })` | stub; sections `home`, `signup`, `links`, `samples`, `upload`, `tier` |

A new route: add `page("/path", Component)` in `router.tsx`, an item in `nav.ts`, a title in `TITLES` (nav.ts).

Page skeleton:
```tsx
import { PageHead, Panel, Loading, ErrorState } from "@/components/ui"
import { useGql } from "@/gql/client"
export function SamplesPage() {
  const { data, error, isLoading } = useGql<{ sampleRequests: SampleRequest[] }>(`query { sampleRequests { ...SampleFields } } ${SAMPLE_FIELDS}`)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />
  return <><PageHead title="Samples" subtitle="..." /> <Panel title="..." tour="samples-pipeline">...</Panel></>
}
```
`PageHead` adds the "Sample data" tag. Every screen needs loading, empty (`EmptyState`) and error states.

Read search params with `useSearch({ strict: false }) as Record<string, string | undefined>`; write them with `navigate({ to, search })`. Deep links like `#/videos?platform=shopee` and `#/database?open=aff-0001` work this way.

## GraphQL
- Schema: `src/gql/schema.ts`. Queries: `stats`, `affiliates(filter, search, page, pageSize)`, `affiliate(id)`, `affiliateByHandle(handle)`, `submission(month)`, `months`, `videos(status, platform, affiliateId)`, `video(id)`, `sampleRequests(status, affiliateId)`, `products`, `activity(limit, targetId)`. Mutations: `submitList`, `decideAffiliates`, `checkVideo`, `reviewVideo`, `requestSample`, `updateSample`, `signUpCreator`, `resetDemo`.
- 17 Dec: query `affiliatesByHandles(handles)`; mutations `checkVideos(inputs)`, `attachVideoFile(id, file)`, `addCreator(input)`, `addCreators(inputs)`. `VideoInput.fileAttached: false` makes file checks WAITING. `Affiliate.source` and `AffiliateFilter.source` ("Added from content check"). Tier enum has MID.
- Claims (16 Dec): queries `claims(status, agency, handle)`, `claim(id)`, `agencies`, `agency(slug)`; mutations `claimCreator(handle, agency, targetedCampaign, profileUrl, evidence)`, `resolveClaim(id, decision: KEEP_FIRST | TRANSFER | RELEASE, note)`, `addClaimEvidence(id, kind, fileName, dataUrl)`, `markTargetedCampaign(id)`. `sweepClaims()` runs before claim reads: it records the first video or sale inside the lock and expires Claimed claims after 14 days without one (logged). `Affiliate.claimedBy` and the duplicate check come from `rivalClaim()` over the claims table; `Affiliate.nmv` is NMV. `submitList` registers a claim per row.
- `gql<T>(query, variables)` runs an operation and returns plain JSON. It throws `GqlError` with the first message.
- `useGql<T>(query, variables, options)` is a TanStack Query `useQuery`. `useGqlMutation<T, V>(mutation)` is a `useMutation`; on success it invalidates every query, so all screens update.
- The context (who did it) comes from the role: "Himalaya team", "Desha 17", or `@handle` for a creator (`getCreatorId()` in `app/role.ts`). Every mutation writes an activity entry.
- Nested fields with lookups: `Affiliate.duplicate/videos/sampleRequests/activity/passesChecks`, `Video.affiliate/product`, `SampleRequest.affiliate/products`.
- Counters: `stats.activeCount`, `stats.byTier` and `submission(month)` totals add hidden counters to the sample records, so they read 6,912, 1,734 and so on, and still move when you approve or reject. `byPlatform` and `byAgency` count sample records only.

## Store
- One object in `localStorage["hcf:db"]`. Bump `SEED_VERSION` in `store/seed.ts` when the seed shape changes; old data is replaced on the next load.
- Only resolvers write, through `mutate(draft => ...)`. Do not write to the store from components.
- Other keys: `hcf:agency` (the agency the agency view acts as, `app/role.ts` getAgency/setAgency/useAgency; the DESHA role shows that agency's name), `hcf:role`, `hcf:creator`, `hcf:guide`, `hcf:tour-seen`. Use `storage.get/set/remove` from `store/store.ts` for any new key (it adds the prefix).
- "Reset demo" (top bar) calls `resetDemo`, clears guide progress and the creator id, and refetches all queries.
- Seed: 60 active (Sep to Nov), 6 rejected (Nov), 40 approved + 206 waiting (Dec, 165 pass all checks, 41 fail one), 12 videos (3 need review), 16 sample requests. Current month `2026-12`, today `2026-12-16`.

## Video checks (`src/lib/checks.ts`)
- `runChecks(input, products)` returns `{ checks, score, status, product, platform }`. Input: `durationSec, width, height, caption, platform?, link, tiktokLink?, commercialToggle`.
- Checks, each with `source`, `weight` (max), `points` (earned) and `state` (PASS, PARTIAL, FAIL): length scale 15 s = 8 to 60 s = 20 (required, file), vertical 9:16 (file), resolution scale 360 px = 0 to 1080 px = 10 (file), link (required, link; TikTok video links via `lib/tiktok.ts`), hashtags `#himalayaid` 8 + variant 4 (caption), `@himalayaid` (caption), restricted words with suggestions (caption), ad label `#ad`/`#iklan` or the commercial toggle (caption). Captions are normalised (`normalizeCaption`, `hasTag`).
- Status: a required check in state FAIL is NOT_USED (`isFail`); a restricted word is NEEDS_REVIEW; otherwise score >= 65 is PASSED, else NEEDS_REVIEW.
- TikTok: `lib/tiktok.ts` (link kinds, `fetchOembed`, `parseOembed`, `playerUrl`), `features/video/use-tiktok.ts` (debounced lookup; short links skipped). `runChecks` takes the answer as `tiktok`.
- Face tag: `lib/face.ts` `detectFaceTag(url, durationSec)` lazy-loads `@mediapipe/tasks-vision` and `public/models/*` (self-hosted), samples 8 frames with `seekAndDraw` from `lib/video-file.ts`, and returns `faceTagOf(hits, frames)`. Stored as `Video.faceTag`. `vite.config.ts` `mediapipeNoLog()` removes the library's usage logging.
- Reviewer checklist as checks: `reviewerChecks(list)` (source "Reviewer", not scored).
- Platform-aware links: `matchProductLink(link, products, "SHOPEE" | "TIKTOK")`, `checkLinks(platform, { link, tiktokLink }, products)`, `PLATFORM_HINTS[platform]`, `platformName()`.
- Reading a real file: `readVideoFile(file | url)` in `lib/video-file.ts` gives `durationSec, width, height, frames[4]` (JPEG dataURLs at 0.5 s, 1.5 s, 2.5 s, middle). Pass `width`, `height` and `frames` to `checkVideo`.
- Samples: `sampleVideos` in `lib/samples.ts` (good 30 s; 10 s with restricted words; 75 s landscape with a non-Himalaya link). Load one with `readVideoFile(sampleUrl(v.file))`.

### UI requirement for `#/videos` and the creator upload (contract, 16 Dec)
- Start with a platform panel: `Tabs` "Shopee" | "TikTok" | "Both", state in the URL (`?platform=shopee|tiktok|both`).
- Shopee and TikTok tabs: one link field, checked with that platform only; show `PLATFORM_HINTS`. Both tab: two fields (Shopee, TikTok), one result per platform (`link.shopee`, `link.tiktok` checks).
- Send `platform` (and `tiktokLink` for Both) to `checkVideo`. The queue has the same tabs and filters with `videos(platform: ...)` (Shopee and TikTok also list Both videos).
- Show each check's `source` next to it, and the 4-frame strip for the reviewer ("Pack shown in first 3 s", "Product visible", face or faceless), saved with `reviewVideo(id, checklist, decision)`.

## Guide (`src/features/guide`)
- `GUIDE_STEPS` (steps.ts): the checklist per role with `id`, `to`, optional `search`, and `doneWhen`. Shown on `#/guide`.
- `completeStep(id)`: call it where the action happens (after the mutation succeeds, or on mount for "open this page" steps). Stored in `hcf:guide`. `useGuide()` reads progress, `resetGuide()` clears it.
- Step ids to tick:
  - Team: `team.review-list` (done: Monthly list), `team.decide` (done), `team.check-video` (videos page), `team.approve-sample` (samples page, updateSample to APPROVED), `team.read-report` (reports page on mount).
  - Creator: `creator.signup`, `creator.copy-link`, `creator.request-samples`, `creator.upload-video`, `creator.see-tier`.
  - Desha 17: `desha.upload-list` (done), `desha.track-status` (done), `desha.open-dashboard` (opening `#/agency/:slug`), `desha.check-claims` (opening `#/claims` as an agency).
  - Team (16 Dec): `team.resolve-claim` (resolveClaim).
- Tour: `TOURS[role]` lists stops `{ to, search?, target, title, body }`. `CoachMarks` (mounted in the shell) navigates to `to`, finds `[data-tour="<target>"]`, and spotlights it. A missing target shows the card in the middle, so put these attributes on your page: `videos-check`, `samples-pipeline`, `guide-list` (done), `creator-signup`, `creator-links`, `creator-samples`, `creator-upload`, `creator-tier`. Built: `overview-progress`, `overview-todo`, `database-filters`, `submissions-checks`, `submissions-bulk`, `submissions-upload`, `submissions-status`. `Panel`, `PageHead`, `Stats` and `Tabs` take a `tour` prop.
- `startTour(role)` starts it (top bar "Guide" button). `useFirstVisitTour(role)` in the shell starts it once per role.

## UI primitives (`src/components/ui.tsx`)
`Button` (primary, outline, ghost, danger; `size="sm"`; `icon`), `buttonClass()` for router links, `PageHead`, `SampleTag`, `Panel` (title, icon, count, hint, action, `pad`), `Card`, `Grid` (equal-height columns, 1 column under 1024 px), `Stats` + `Stat` (stat tiles), `Progress`, `StackedBar`, `Pill` (tones neutral, brand, success, warning, danger, info, proposed), `Proposed`, `Truncate` (ellipsis + tooltip only when clipped), `Person`, `Input`, `Field`, `Select`, `SearchInput`, `Checkbox`, `Switch`, `Tabs` (segmented, with counts), `Table` (columns with `hide: "phone" | "tablet"`, `end`, row click, selection, footer), `RowHint` ("See detail" on hover), `Pager`, `Drawer`, `Dialog`, `EmptyState`, `Notice`, `Loading`, `ErrorState`, `DetailList`, `toast()` + `Toaster`.

Shared features: `StatusPill`, `RowChecks`, `AffiliateDrawer`, `RejectDialog` (features/affiliate.tsx); `ActivityList`, `RecordActivity` (features/activity.tsx).

## Tokens (`src/styles/tokens.css`)
- Himalaya: `--hm-green #006768`, `--hm-green-hover #00524F`, `--hm-green-deep #00403F`, `--hm-mint #E3F1EF`, `--hm-orange #FE7F22` (small highlights only: proposed pills, counts), ink `#0E1F1E`, grey `#556563`, line `#E1E7E6`.
- Semantic (same names as Providea Loyalty): `--bg-*`, `--text-*`, `--border-*`, `--action-*`, `--status-*`, `--dot-nano/micro/macro/mega`, radius `--radius-sm 8 / md 12 / lg 16 / pill`.
- Type: Inter only. Sizes 28 (h1), 20 (h2), 14 (body), 12 to 13 (labels, small), stat 28. Never monospace, never an em dash, no emoji.
- Tailwind names (styles.css `@theme`): `bg-surface`, `bg-subtle`, `bg-mint`, `text-ink`, `text-secondary`, `text-muted`, `text-brand`, `bg-primary`, `border-line`, `text-danger` and so on.
- Layout: sidebar 248 px; under 1024 px the sidebar becomes a drawer; page padding 40 / 24 / 16 px.
