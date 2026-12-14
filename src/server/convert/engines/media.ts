import "server-only";
import path from "node:path";
import { ConvertError, run } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";

const AUDIO_TIMEOUT_MS = 10 * 60 * 1000;
const VIDEO_TIMEOUT_MS = 30 * 60 * 1000;

/** Langste animatie die we als GIF schrijven; langer levert enorme bestanden op. */
export const GIF_MAX_SECONDS = 30;

/**
 * Demuxer per extensie. Door die af te dwingen kiest ffmpeg het formaat niet
 * zelf op basis van de inhoud. Dat is nodig voor de veiligheid: een bestand
 * dat zich voordoet als video maar eigenlijk een afspeellijst is, zou ffmpeg
 * anders andere bestanden of URL's kunnen laten openen.
 */
const DEMUXERS: Record<string, string> = {
  mp4: "mov",
  mov: "mov",
  m4a: "mov",
  mkv: "matroska",
  webm: "matroska",
  avi: "avi",
  gif: "gif",
  mp3: "mp3",
  wav: "wav",
  ogg: "ogg",
  opus: "ogg",
  flac: "flac",
  aac: "aac",
  wma: "asf",
  aiff: "aiff",
};

const AUDIO_OUTPUT: Record<string, string[]> = {
  mp3: ["-c:a", "libmp3lame", "-q:a", "2", "-f", "mp3"],
  wav: ["-c:a", "pcm_s16le", "-f", "wav"],
  ogg: ["-c:a", "libvorbis", "-q:a", "5", "-f", "ogg"],
  flac: ["-c:a", "flac", "-f", "flac"],
  m4a: ["-c:a", "aac", "-b:a", "192k", "-f", "ipod"],
  opus: ["-c:a", "libopus", "-b:a", "128k", "-f", "opus"],
};

// H.264 vereist even afmetingen; yuv420p speelt op vrijwel elk apparaat af.
const H264 = [
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
  "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
];
const AAC = ["-c:a", "aac", "-b:a", "160k"];
const VIDEO_STREAMS = ["-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn"];

const VIDEO_OUTPUT: Record<string, string[]> = {
  mp4: [...VIDEO_STREAMS, ...H264, ...AAC, "-movflags", "+faststart", "-f", "mp4"],
  mov: [...VIDEO_STREAMS, ...H264, ...AAC, "-f", "mov"],
  mkv: [...VIDEO_STREAMS, ...H264, ...AAC, "-f", "matroska"],
  webm: [
    ...VIDEO_STREAMS,
    "-c:v", "libvpx-vp9", "-crf", "33", "-b:v", "0", "-deadline", "good", "-cpu-used", "5",
    "-row-mt", "1", "-pix_fmt", "yuv420p",
    "-c:a", "libopus", "-b:a", "128k", "-f", "webm",
  ],
  gif: [
    "-map", "0:v:0", "-an", "-t", String(GIF_MAX_SECONDS),
    "-vf",
    "fps=12,scale='min(480,iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse",
    "-loop", "0", "-f", "gif",
  ],
};

export async function convertMedia(ctx: ConvertContext): Promise<ConvertResult> {
  const demuxer = DEMUXERS[ctx.inputExt];
  if (!demuxer) throw new ConvertError(`Onbekend mediaformaat: ${ctx.inputExt}`);

  const audioOnly = ctx.target in AUDIO_OUTPUT;
  const output = audioOnly
    ? ["-vn", "-map", "0:a:0", ...AUDIO_OUTPUT[ctx.target]]
    : VIDEO_OUTPUT[ctx.target];
  if (!output) throw new ConvertError(`Onbekend mediaformaat: ${ctx.target}`);

  const out = path.join(ctx.workDir, `output.${ctx.target}`);
  const args = [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
    // Alleen lokale bestanden lezen, geen netwerkprotocollen.
    "-protocol_whitelist", "file",
    "-f", demuxer,
    "-i", ctx.input,
    ...output,
    out,
  ];

  try {
    await run("ffmpeg", args, {
      cwd: ctx.workDir,
      timeoutMs: audioOnly ? AUDIO_TIMEOUT_MS : VIDEO_TIMEOUT_MS,
    });
  } catch (error) {
    if (error instanceof ConvertError && error.detail?.includes("matches no streams")) {
      throw new ConvertError(
        audioOnly ? "Dit bestand bevat geen geluidsspoor." : "Dit bestand bevat geen videobeeld.",
        error.detail,
      );
    }
    throw error;
  }
  return { path: out, ext: ctx.target };
}
