// Reads what the checks need from a real video file in the browser: duration, frame size, and a frame strip.
// No upload. Use with a File from <input type="file"> or a sample URL (sampleUrl()).
// captureFrames() is the shared seek-and-draw step, also used by the face detector (lib/face.ts).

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

/** Seeks to each time and draws the frame on the canvas, then calls `use` with it. A frame that cannot be drawn gives null. */
export async function seekAndDraw<T>(video: HTMLVideoElement, canvas: HTMLCanvasElement, times: number[], use: (canvas: HTMLCanvasElement | null, t: number) => T | Promise<T>): Promise<T[]> {
  const ctx = canvas.getContext("2d")
  const out: T[] = []
  for (const t of times) {
    try {
      if (!ctx) throw new Error("No canvas")
      video.currentTime = t
      await once(video, "seeked", 5000)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      out.push(await use(canvas, t))
    } catch {
      out.push(await use(null, t))
    }
  }
  return out
}

/** Opens a video URL (object URL or same-origin file), waits for its metadata, and gives a canvas sized to `longSide`. */
export async function openVideo(url: string, longSide: number) {
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  video.crossOrigin = "anonymous"
  video.src = url
  await once(video, "loadedmetadata")
  const width = video.videoWidth, height = video.videoHeight
  const scale = Math.min(1, longSide / Math.max(width, height, 1))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const close = () => { video.removeAttribute("src"); video.load() }
  return { video, canvas, close }
}

/** Reads duration and size from loadedmetadata, then seeks and draws 4 thumbnails on a canvas. */
export async function readVideoFile(source: File | string): Promise<VideoFileInfo> {
  const url = typeof source === "string" ? source : URL.createObjectURL(source)
  let opened: Awaited<ReturnType<typeof openVideo>> | null = null
  try {
    opened = await openVideo(url, THUMB_LONG_SIDE)
    const { video, canvas } = opened
    const durationSec = video.duration
    const width = video.videoWidth
    const height = video.videoHeight
    const middle = Number.isFinite(durationSec) ? durationSec / 2 : 0
    const frameTimes = [...FRAME_TIMES, middle].map((t) => Math.min(t, Math.max(0, durationSec - 0.05)))
    const frames = width && height ? await seekAndDraw(video, canvas, frameTimes, (c) => (c ? c.toDataURL("image/jpeg", 0.7) : "")) : []
    return { durationSec, width, height, frames, frameTimes }
  } finally {
    opened?.close()
    if (typeof source !== "string") URL.revokeObjectURL(url)
  }
}
