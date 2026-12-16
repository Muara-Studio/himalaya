// Guide content: the checklist steps per role (the #/guide page) and the coach-mark tour stops per role.
// To add a tour stop for your page: put data-tour="<target>" on the element, and the stop below already points at it.
import type { Role } from "@/store/types"

export interface GuideStep {
  id: string
  role: Role
  title: string
  text: string
  /** Route to open, e.g. "/submissions". */
  to: string
  /** Optional search params for the deep link, e.g. { platform: "shopee" }. */
  search?: Record<string, string>
  /** Who ticks it: the page that owns the action calls completeStep(id). */
  doneWhen: string
}

export const GUIDE_STEPS: GuideStep[] = [
  // Himalaya team
  { id: "team.review-list", role: "TEAM", title: "Review Desha 17's monthly list", text: "Open the December list and read the automatic checks on each row.", to: "/submissions", doneWhen: "Opening #/submissions as Himalaya team" },
  { id: "team.decide", role: "TEAM", title: "Approve or reject", text: "Approve the names that pass every check. Reject the rest with a reason Desha 17 can read.", to: "/submissions", doneWhen: "decideAffiliates" },
  { id: "team.check-video", role: "TEAM", title: "Check a video", text: "Paste the TikTok or Shopee link, check the creator and caption, add the video or a sample, and press Check content.", to: "/videos", doneWhen: "checkVideo or reviewVideo on #/videos" },
  { id: "team.approve-sample", role: "TEAM", title: "Approve a sample", text: "Approve a sample request and follow it to delivered.", to: "/samples", doneWhen: "updateSample to APPROVED" },
  { id: "team.resolve-claim", role: "TEAM", title: "Resolve a claim conflict", text: "Open a conflict, compare both claims by time and evidence, then keep the first, transfer, or release.", to: "/claims", search: { status: "conflict" }, doneWhen: "resolveClaim" },
  { id: "team.read-report", role: "TEAM", title: "Read the weekly report", text: "See GMV per creator, approved videos and the tier mix.", to: "/reports", doneWhen: "Opening #/reports" },
  // Creator
  { id: "creator.signup", role: "CREATOR", title: "Sign up and connect Shopee", text: "Create your creator account and connect your Shopee affiliate account.", to: "/creator/signup", doneWhen: "signUpCreator" },
  { id: "creator.copy-link", role: "CREATOR", title: "Copy your link", text: "Copy a Shopee or TikTok link for a Himalaya product.", to: "/creator/links", doneWhen: "Copy button on #/creator/links" },
  { id: "creator.request-samples", role: "CREATOR", title: "Request 3 SKUs", text: "Pick up to 3 products to try.", to: "/creator/samples", doneWhen: "requestSample" },
  { id: "creator.upload-video", role: "CREATOR", title: "Upload a video and see the score", text: "Paste your shop link, check the caption, add the video, and press Check content. Scoring uses rules only.", to: "/creator/upload", doneWhen: "checkVideo from the creator portal" },
  { id: "creator.see-tier", role: "CREATOR", title: "See your tier", text: "See your tier, commission and what the next tier needs.", to: "/creator/tier", doneWhen: "Opening #/creator/tier" },
  // Desha 17
  { id: "desha.upload-list", role: "DESHA", title: "Upload the monthly list", text: "Upload a CSV or paste rows. The checks run on every row.", to: "/submissions", doneWhen: "submitList" },
  { id: "desha.track-status", role: "DESHA", title: "Track approval status", text: "See which names Himalaya approved or rejected, and why.", to: "/submissions", doneWhen: "Opening the status view of #/submissions as Desha 17" },
  { id: "desha.open-dashboard", role: "DESHA", title: "Open your agency dashboard from the QR", text: "Scan or open your agency's QR link. It opens your own dashboard with your creators, claims and fee.", to: "/agencies", doneWhen: "Opening #/agency/:slug" },
  { id: "desha.check-claims", role: "DESHA", title: "Check your claims", text: "See which creators you own, the 14-day lock, and any conflict with another agency.", to: "/claims", search: { agency: "mine" }, doneWhen: "Opening #/claims as an agency" },
]

export interface TourStop {
  id: string
  to: string
  search?: Record<string, string>
  /** data-tour value of the element to spotlight. If it is missing, the card shows in the middle. */
  target: string
  title: string
  body: string
}

export const TOURS: Record<Role, TourStop[]> = {
  TEAM: [
    { id: "t1", to: "/", target: "overview-progress", title: "Where the programme stands", body: "Active affiliates against the 15,000 target, and this month's list from Desha 17." },
    { id: "t2", to: "/", target: "overview-todo", title: "Your to-dos", body: "Names, videos and samples that wait for you. Each opens the right screen." },
    { id: "t3", to: "/database", target: "database-filters", title: "One database for every agency", body: "Filter by tier, platform, agency, status and month. Open a row to see the record and its history." },
    { id: "t4", to: "/submissions", target: "submissions-checks", title: "Checks on every row", body: "Followers verified, duplicates across agencies, and Affiliate Center access run when the list is uploaded." },
    { id: "t5", to: "/submissions", target: "submissions-bulk", title: "Decide in bulk", body: "Approve every name that passes all checks in one step. Reject with a reason that Desha 17 sees." },
    { id: "t6", to: "/videos", target: "videos-check", title: "Check a video", body: "Pick Shopee, TikTok or both. Paste the TikTok Shop link, then the Shopee Shop link. The creator username and caption follow, then the video file and the commercial content label. Press Check content." },
    { id: "t6b", to: "/claims", target: "claims-table", title: "Creator claims", body: "The first agency to register a username and add the creator to its Targeted Campaign owns the commission. Open a conflict to keep the first, transfer, or release." },
    { id: "t7", to: "/samples", target: "samples-pipeline", title: "Samples", body: "Nano creators go through Seller Center. Larger tiers are shipped by hand." },
    { id: "t8", to: "/guide", target: "guide-list", title: "Your step-by-step guide", body: "Every step ticks itself when you do it in the demo. Reset the demo at any time from the top bar." },
  ],
  DESHA: [
    { id: "d1", to: "/submissions", target: "submissions-upload", title: "Upload the monthly list", body: "Upload a CSV or paste rows. The checks run on every row straight away." },
    { id: "d2", to: "/submissions", target: "submissions-status", title: "Track approval status", body: "See what Himalaya approved and rejected, with the reason for each rejection." },
    { id: "d3", to: "/agencies", target: "agencies-cards", title: "Your agency dashboard", body: "Each agency has a QR code and a link to its own dashboard. A proof of concept with sample data." },
    { id: "d4", to: "/claims", search: { agency: "mine" }, target: "claims-table", title: "Your claims", body: "Who you own, the 14-day lock, and conflicts with other agencies." },
    { id: "d5", to: "/guide", target: "guide-list", title: "Your steps", body: "Four steps for the agency. They tick themselves when done." },
  ],
  CREATOR: [
    { id: "c1", to: "/creator/signup", target: "creator-signup", title: "Sign up", body: "Create your account and connect Shopee." },
    { id: "c2", to: "/creator/links", target: "creator-links", title: "Your links", body: "Copy a product link for Shopee or TikTok." },
    { id: "c3", to: "/creator/samples", target: "creator-samples", title: "Request samples", body: "Pick up to 3 products." },
    { id: "c4", to: "/creator/upload", target: "creator-upload", title: "Upload a video", body: "See your score straight away." },
    { id: "c5", to: "/creator/tier", target: "creator-tier", title: "Your tier", body: "See your commission and the next tier." },
  ],
}
