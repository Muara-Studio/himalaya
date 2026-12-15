// Picking a video: a real file from the device or one of the sample videos. Both go through readVideoFile().
// Object URLs for files picked in this session are kept in memory, so the reviewer drawer can play them.
import { readVideoFile, type VideoFileInfo } from "@/lib/video-file"
import { sampleUrl, sampleVideos, type SampleVideo } from "@/lib/samples"
import type { Platform } from "@/store/types"

export interface PickedVideo {
  fileName: string
  sizeBytes: number
  /** Object URL of the file, for the player. */
  url: string
  info: VideoFileInfo
  sample?: SampleVideo
}

const keep = new Map<string, string>() // video id -> object URL (this browser session only)

export async function pickFile(file: File, sample?: SampleVideo): Promise<PickedVideo> {
  if (file.type && !file.type.startsWith("video/")) throw new Error("This file is not a video. Pick an MP4, MOV or WebM file.")
  const info = await readVideoFile(file)
  return { fileName: file.name, sizeBytes: file.size, url: URL.createObjectURL(file), info, sample }
}

/** Fetches a sample video as a real file, then reads it like an upload. */
export async function pickSample(sample: SampleVideo): Promise<PickedVideo> {
  const res = await fetch(sampleUrl(sample.file))
  if (!res.ok) throw new Error("The sample video could not be loaded.")
  const blob = await res.blob()
  return pickFile(new File([blob], sample.fileName, { type: blob.type || "video/mp4" }), sample)
}

export const rememberFile = (videoId: string, url: string) => keep.set(videoId, url)

/** A playable URL for a stored video: a file picked in this session, or a sample video by file name. */
export function playableUrl(video: { id: string; fileName: string }): string | null {
  const own = keep.get(video.id)
  if (own) return own
  const sample = sampleVideos.find((s) => s.fileName === video.fileName)
  return sample ? sampleUrl(sample.file) : null
}

export function fileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** URL value of the platform tab. */
export type PlatformParam = "shopee" | "tiktok" | "both"
export const toPlatform = (p: string | undefined): Platform => (p === "tiktok" ? "TIKTOK" : p === "both" ? "BOTH" : "SHOPEE")
export const toParam = (p: Platform): PlatformParam => p.toLowerCase() as PlatformParam
