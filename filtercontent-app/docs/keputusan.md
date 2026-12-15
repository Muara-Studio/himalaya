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
