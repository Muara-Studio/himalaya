// Face or faceless, found on the device. MediaPipe Tasks Vision face detector (BlazeFace short range).
// The wasm runtime and the model are self-hosted in public/models/ and loaded only when a video is checked.
// Nothing leaves the browser: the library's usage logging is switched off at build time (vite.config.ts, mediapipeNoLog).
// It gives a tag only. It does not change the score.
import type { FaceDetector } from "@mediapipe/tasks-vision"
import type { FaceTag } from "@/store/types"
import { FACE_SAMPLE_FRAMES, faceTagOf } from "./checks"
import { openVideo, seekAndDraw } from "./video-file"

/** Frames are drawn at this long side before detection. */
const DETECT_LONG_SIDE = 640
const modelsBase = () => new URL("models/", document.baseURI).href

let detector: Promise<FaceDetector> | null = null

/** MediaPipe's wasm prints its own status lines (glog style: "INFO: ...", "W1215 12:00:00 ...") to console.error and console.warn. */
const MEDIAPIPE_LINE = /^(?:INFO: |[IWE]\d{4} \d{2}:\d{2}:\d{2})/
/** Runs `job` with those status lines kept out of the console. Every other message still goes through. */
async function quietly<T>(job: () => Promise<T>): Promise<T> {
  const { error, warn, info, log } = console
  const filter = (to: (...a: unknown[]) => void) => (...a: unknown[]) => { if (!(typeof a[0] === "string" && MEDIAPIPE_LINE.test(a[0]))) to(...a) }
  console.error = filter(error); console.warn = filter(warn); console.info = filter(info); console.log = filter(log)
  try { return await job() } finally { Object.assign(console, { error, warn, info, log }) }
}

/** Loads the detector once (lazy). A failed load is not cached, so a later check can try again. */
function loadDetector(): Promise<FaceDetector> {
  detector ??= (async () => {
    const { FaceDetector } = await import("@mediapipe/tasks-vision")
    const base = modelsBase()
    return FaceDetector.createFromOptions(
      { wasmLoaderPath: base + "vision_wasm_internal.js", wasmBinaryPath: base + "vision_wasm_internal.wasm" },
      { baseOptions: { modelAssetPath: base + "blaze_face_short_range.tflite", delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.5 },
    )
  })().catch((e) => { detector = null; throw e })
  return detector
}

/** Evenly spaced times across the video, away from the very start and end. */
export function sampleTimes(durationSec: number, count = FACE_SAMPLE_FRAMES): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [0]
  return Array.from({ length: count }, (_, i) => Math.min(durationSec - 0.05, ((i + 0.5) / count) * durationSec))
}

/** Samples about 8 frames and counts the frames with a face. "Face" when 2 or more frames have one. Throws when the model cannot load. */
export function detectFaceTag(url: string, durationSec: number): Promise<FaceTag> {
  return quietly(() => detect(url, durationSec))
}

async function detect(url: string, durationSec: number): Promise<FaceTag> {
  const [model, opened] = await Promise.all([loadDetector(), openVideo(url, DETECT_LONG_SIDE)])
  try {
    const hits = await seekAndDraw(opened.video, opened.canvas, sampleTimes(durationSec), (canvas) => (canvas ? model.detect(canvas).detections.length > 0 : null))
    const checked = hits.filter((h) => h !== null)
    if (!checked.length) throw new Error("No frame could be read for the face detector.")
    return faceTagOf(checked.filter(Boolean).length, checked.length)
  } finally {
    opened.close()
  }
}
