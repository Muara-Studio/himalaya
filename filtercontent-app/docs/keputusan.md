# Keputusan: Content Filter demo

Decisions for the Himalaya Content Filter demo. Source: `docs/CONTRACT.md` (Thomas, 16 Dec 2026). Add, never remove.

## Thomas, 16 Dec 2026
1. **Design direction given directly:** "like Providea Loyalty, Himalaya green accent". No three-direction design prompt is needed for this demo.
2. **Offline only.** GraphQL (graphql-js) runs in the browser over a local store in `localStorage` (prefix `hcf:`). Seed on first visit. "Reset demo" restores the seed.
3. **Video checks read a real file in the browser**, no AI: duration, vertical 9:16, at least 720p, frame strip (0.5 s, 1.5 s, 2.5 s, middle), plus caption and link checks. Every check names its source: from the video file, the caption, the link, or the reviewer.
4. **Platform panel** on the link and video check: Shopee | TikTok | Both. Each tab checks only its own link patterns. Both needs two links. The platform is saved on the video, filters the queue, and sits in the URL (`?platform=shopee`).
5. **Scope v1:** the full Content Filter (team dashboard and creator portal). The community CRM shows only as a greyed "Community CRM, Coming next" item.
6. **Look:** Providea Loyalty dashboard structure. Himalaya green `#006768` (hover `#00524F`, deep `#00403F`, mint `#E3F1EF`). Orange `#FE7F22` only for small highlights. White base, Inter, Tabler icons. No emoji, no em dash, no monospace. Brand shown: "Himalaya Hub, by Albarsha"; Desha 17 as the agency. No Providea names, logos or copy.
7. **Language:** English UI.
8. **Stack:** Vite, React 19, TypeScript, Tailwind v4, TanStack Router with hash history, `base: "./"`. Build to `../filtercontent/` with noindex.
9. **Numbers:** active 6,912 of 15,000; December list 1,734 names, 1,528 approved, 206 waiting; Nano 6,410, Micro 402, Macro 86, Mega 14. About 300 sample records plus counters.
10. **Commission:** Nano 7% single SKU, 10% bundle (current). Micro 15%, Macro 20%, Mega 25%, labelled "Proposed". Full commission, no paid posts.

## Builder decisions (foundation agent, 16 Dec 2026), for Thomas to check
- **Restricted words hold a video for review.** A caption with a restricted claim word ("cures", "7 days" and so on) is NEEDS_REVIEW even when the score is over 65%. Reason: BPOM-safe wording. The contract only names the weighted score.
- **Weights:** duration 20, link 20, vertical 10, 720p 10, hashtags 12, mention 8, restricted words 12, ad label 8. Pass mark 65% plus both required checks (duration, link). The reviewer checklist is not scored.
- **Short links must be registered.** shope.ee, id.shp.ee and vt.tiktok.com links pass only if they are in the product table. Full shopee.co.id links pass when they match a Himalaya product pattern.
- **Variant hashtags** are demo values: `#himalayaneem`, `#himalayaturmeric`, `#himalayavitaminc`, `#himalayaaloevera`, `#himalayamicroboba`, `#himalayabundle`. The bundle is named "Moisturizer Bundle". Replace with the real names when Himalaya gives them.
- **"Followers verified" on upload** is a demo rule: 1,000 followers or more and a valid handle. The screen says so.
- **Agencies in the sample:** "Desha 17" and "Other agency" (for duplicates). No other agency names were invented.
- **Platform and agency splits** are counted over the sample records only and labelled that way. Only the contract totals are shown as full-database numbers.

## Thomas, 16 Dec 2026 (review of the video checker)
Thomas tested a real file (138 s, 576 x 1024, 18.5 MB, downloaded through ssstik, so lower than the original). Its score was unfairly low, and `#himalayaid` and `@himalayaid` were in the caption but reported missing.
1. **Length is a scale, up to 20 points: the longer the better.** Under 15 s: 0 and not used. 15 s: 8, rising to 20 at 60 s. No upper limit. Label "Length (15 s minimum, longer is better)".
2. **Resolution is a scale, up to 10 points.** Short side 360 px or less: 0, rising to 10 at 1080 px (576 px earns 3, 720 px earns 5). Not required. Partial results show amber. Checks now carry `points` (earned) next to `weight` (max) and a `state` (PASS, PARTIAL, FAIL); the score adds up the earned points.
3. **Link first, then caption and creator from TikTok** (oEmbed). Found handle selects the affiliate; otherwise "@handle is not in the affiliate database yet". Shopee has no public oEmbed, so the caption stays manual there.
4. **The creator's own TikTok video link is the official link** (yellow cart). It passes when it is a valid TikTok video link; confirmed by oEmbed, or "Link format is valid; video not confirmed (offline)". Registered product links still pass.
5. **Hashtag and mention matching fixed:** normalise the caption (NFKC, zero-width characters, full-width ＃/＠), match without a character before the tag. `#himalayaid` alone earns 8 of 12; the variant hashtag adds the rest.
6. **Face or faceless is detected automatically** on the device (MediaPipe BlazeFace short range, self-hosted, lazy). Face when 2 or more of 8 frames have a face. A tag only; the reviewer can change it.
7. **"Save result" is now "Check content"** everywhere, also in the creator portal (was "Send for review").
8. **Copy:** "No AI" and "15 to 60" are replaced by "Scoring uses rules only. The face tag uses a small face detector that runs in this browser."
9. **Restricted words:** the rule stays as it was.

### Findings and builder decisions (16 Dec 2026), for Thomas to check
- **TikTok oEmbed often sends no caption or creator.** Thomas's link `https://vt.tiktok.com/ZSHbvewwV/` (video 7627930071541583124) and other public videos answered with only the player. The demo then says "TikTok did not share the caption or creator for this link. Paste the caption.", shows the video id, and offers TikTok's player (built from the id, loaded only on click because it brings TikTok's own scripts and trackers). It never invents a caption. In the live system the caption, creator and length come from the TikTok Display API after the creator connects TikTok.
- **Short links are not sent to oEmbed.** oEmbed answers vt/vm links with a 400 without a CORS header, and the redirect cannot be read in the browser. A well-formed short link passes the format check with "Short link, video not confirmed in this demo."
- **Hashtags when only the variant tag is present** earn 4 of 12 (the rest of the 12 after the 8 for `#himalayaid`). Thomas only named the `#himalayaid`-alone case.
- **Following "." still matches**, as asked, so "me@himalayaid.com" now counts as a mention. The old test that refused it was removed.
- **Scores move.** A 30 s video earns 12 of 20 for length, so the good 30 s sample now scores 92 instead of 100. A 20 s video with no caption tags scores 61 and goes to review (was 72, passed). Seed data version 8 re-scores the seed videos.
- **MediaPipe sends usage logs to Google** (`odml.pa.googleapis.com`) by default. The send call is removed at build time, and the build fails if the library changes that code. Its status lines in the console are filtered while the detector runs.
- **Size:** the face detector adds about 15.3 MB to the published site (wasm 14.75 MB, loader 0.34 MB, model 0.23 MB, JS chunk 0.14 MB), all loaded only when a video is checked.

## Thomas, 16 Dec 2026 (Albarsha agency rules)
These rules replace the Google Sheet the agencies share today.
1. **Albarsha performance fee (Full Commission model), Proposed.** 10% to 20% of affiliate sales, by creator tier, charged to Himalaya. It sits on top of the creator commission, which Shopee or TikTok pays to the creator. Mega and Macro 10%, Micro 15%, Nano 18%. One constant: `src/lib/fees.ts` (`ALBARSHA_FEE`), tested in `fees.test.ts`. Shown on `#/commission` ("Albarsha performance fee", Proposed) and `#/reports` (per creator column, total KPI, by-tier table, CSV).
2. **Fee basis is NMV** (coordinator note, 16 Dec). NMV is completed orders only, after cancellations and returns; GMV counts orders when they are created. Label: "% of NMV (completed affiliate orders, from the AMS report)". Reports show NMV next to GMV per creator. Sample NMV is 86% to 94% of GMV per creator (`sampleNmv`), labelled sample.
3. **Creator claims, first come first served.** The first agency to register a Shopee username and add the creator to its Targeted Campaign owns that creator's commission. A later claim by another agency is "Conflict: claimed by <agency> on <date>". The Himalaya team compares both claims (time, Targeted Campaign, evidence) and decides: keep the first, transfer, or release. Every action is logged. Page `#/claims`.
4. **Claim lock, 14 days** (coordinator note, 16 Dec). A claimed creator with no video and no sale within 14 days of the claim becomes Expired; another agency can claim them then. The claims page shows the countdown ("Lock ends in 6 days"). Auto-expiry is logged by "Himalaya Hub". Seed: 2 expired claims.
5. **Evidence:** an outreach chat screenshot or a sample approval, downscaled in the browser to a small JPEG dataURL (720 px long side). Thumbnail in the table, full image in a drawer. Seed evidence is a drawn SVG labelled "Sample evidence".
6. **Sample agencies:** "Agency B (sample)" and "Agency C (sample)" replace "Other agency". No real agency names invented.
7. **The monthly list duplicate check reads the claims table.** A name another agency claimed earlier fails the check with "Claimed by <agency> on <date>". A Desha 17 upload registers a claim per name, timed at upload, not yet in the Targeted Campaign.
8. **Agency access (proof of concept):** `#/agencies` has one card per agency with an offline QR code (`qrcode` 1.5.4, pinned) to `https://muara-studio.github.io/himalaya/filtercontent/#/agency/<slug>`, Open dashboard, Copy link, Download QR. `#/agency/<slug>` is the scoped dashboard and switches the role view to that agency. Banner on both: "Planned feature... himalaya.albarsha.group...".
9. **One Targeted Campaign per agency** (coordinator note, 16 Dec): "Desha 17 · Targeted Campaign" and so on, on each agency card and dashboard, with the line "Each agency runs its own Targeted Campaign in Shopee AMS, so its sales report stays separate."

### Builder decisions (16 Dec 2026), for Thomas to check
- **Micro = 15%.** Thomas wrote "med and micro" for 15%. There is no Mid tier, so 15% maps to Micro only. Please confirm, or name the Mid tier.
- **Release** means both claims are released and any agency can claim the creator again. Keep the first releases the later claim; transfer releases the earlier one.
- **The rule's suggestion:** when the first claim is not in its Targeted Campaign and the later one is, the drawer points to a transfer. Otherwise it points to keeping the first. A person still decides.
- **Conflicts wait.** A claim in Conflict does not expire; only Claimed claims run the 14-day lock. A sale or a video inside the window ends the lock for good.
- **When a decision releases a claim** that another open conflict pointed at, that conflict now points at the current holder, or becomes Claimed when no other claim is left. Logged.
- **Agencies see every claim** (as in the shared sheet: username, agency, date, status), but only their own evidence images. The Himalaya team sees all evidence.
- **Agency fee share:** the agency dashboard shows the Albarsha fee (est.) on the creators the agency owns. The split of that fee between Albarsha and the agency is not set; the screen says so.
- **Only Desha 17 sends a monthly list** in the demo. Agency B and C dashboards show their claims and records only.
- **Seed claims:** active creators (claimed in their month, sale inside the lock), Desha 17's December approved names (lock running, every fifth not in the Targeted Campaign yet), the 14 December duplicates (3 open conflicts, 11 decided "keep the first"), 1 conflict where Agency C claims a Desha 17 creator who is not in Desha 17's campaign (the rule suggests a transfer), 2 expired and 3 running claims by the sample agencies. Seed version 9.
