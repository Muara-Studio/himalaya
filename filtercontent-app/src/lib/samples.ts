// Ready-made sample videos (public/samples, made by tools/make-samples.sh) and suggested captions and links.
// Each caption is written to show one result in the checks.

export interface SampleVideo {
  id: string
  file: string // path relative to the app base, use with sampleUrl()
  fileName: string
  durationSec: number
  width: number
  height: number
  label: string
  caption: string
  link: string
  commercialToggle: boolean
  expect: string
}

export const sampleVideos: SampleVideo[] = [
  {
    id: "good",
    file: "samples/sample-30s.mp4",
    fileName: "sample-30s.mp4",
    durationSec: 30,
    width: 1080,
    height: 1920,
    label: "30 s, passes",
    caption: "Gel texture with Micro Boba, nice to use in the morning. It helps care for my skin. #himalayaid #himalayamicroboba #iklan @himalayaid",
    link: "https://id.shp.ee/hmBoba05",
    commercialToggle: false,
    expect: "Passes. Score 92: 30 s earns 12 of the 20 length points."
  },
  {
    id: "restricted",
    file: "samples/sample-10s.mp4",
    fileName: "sample-10s.mp4",
    durationSec: 10,
    width: 1080,
    height: 1920,
    label: "10 s, too short, restricted word",
    caption: "This neem moisturizer cures my acne in 7 days! #himalayaid #himalayaneem #ad @himalayaid",
    link: "https://vt.tiktok.com/ZShmNeem01/",
    commercialToggle: false,
    expect: "Not used. Too short, and two restricted words.",
  },
  {
    id: "foreign-link",
    file: "samples/sample-75s.mp4",
    fileName: "sample-75s.mp4",
    durationSec: 75,
    width: 1920,
    height: 1080,
    label: "75 s landscape, non-Himalaya link",
    caption: "My night routine with turmeric. #himalayaid #himalayaturmeric @himalayaid",
    link: "https://shopee.co.id/other-brand-serum-i.12345.67890",
    commercialToggle: true,
    expect: "Not used. The link is not a Himalaya product. 75 s earns the full length points; landscape 16:9 fails the vertical check.",
  },
]

/** Works under any base path, because the app is built with base "./". */
export const sampleUrl = (file: string) => new URL(file, document.baseURI).href
