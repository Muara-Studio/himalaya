// Reads what the checks need from a real video file in the browser: duration, frame size, and a frame strip.
// No upload, no AI. Use with a File from <input type="file"> or a sample URL (sampleUrl()).

export interface VideoFileInfo {
  durationSec: number
  width: number
  height: number
  /** Small JPEG dataURLs at 0.5 s, 1.5 s, 2.5 s and the middle of the video. */
  frames: string[]
  frameTimes: number[]
}

const FRAME_TIMES = [0.5, 1.5, 2.5]
const THUMB_LONG_SIDE = 160

function once(el: HTMLVideoElement, event: string, timeoutMs = 8000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => { cleanup(); reject(new Error(`Timed out waiting for ${event}`)) }, timeoutMs)
    const ok = () => { cleanup(); resolve() }
    const fail = () => { cleanup(); reject(new Error("This file could not be read as a video.")) }
    const cleanup = () => { window.clearTimeout(timer); el.removeEventListener(event, ok); el.removeEventListener("error", fail) }
    el.addEventListener(event, ok)
    el.addEventListener("error", fail)
  })
}

/** Reads duration and size from loadedmetadata, then seeks and draws 4 thumbnails on a canvas. */
export async function readVideoFile(source: File | string): Promise<VideoFileInfo> {
  const url = typeof source === "string" ? source : URL.createObjectURL(source)
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  video.crossOrigin = "anonymous"
  video.src = url
  try {
    await once(video, "loadedmetadata")
    const durationSec = video.duration
    const width = video.videoWidth
    const height = video.videoHeight
    const middle = Number.isFinite(durationSec) ? durationSec / 2 : 0
    const frameTimes = [...FRAME_TIMES, middle].map((t) => Math.min(t, Math.max(0, durationSec - 0.05)))

    const scale = THUMB_LONG_SIDE / Math.max(width, height, 1)
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext("2d")
    const frames: string[] = []
    if (ctx && width && height) {
      for (const t of frameTimes) {
        try {
          video.currentTime = t
          await once(video, "seeked", 5000)
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          frames.push(canvas.toDataURL("image/jpeg", 0.7))
        } catch {
          frames.push("")
        }
      }
    }
    return { durationSec, width, height, frames, frameTimes }
  } finally {
    video.removeAttribute("src")
    video.load()
    if (typeof source !== "string") URL.revokeObjectURL(url)
  }
}
