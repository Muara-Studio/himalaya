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
