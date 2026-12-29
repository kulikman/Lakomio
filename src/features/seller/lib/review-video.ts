import "server-only";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
const exec = promisify(execFile);

export async function normalizeReviewVideo(file: File) {
  if (
    !file.size ||
    file.size > 25 * 1024 * 1024 ||
    !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)
  )
    throw new Error("format");
  const dir = await mkdtemp(join(tmpdir(), "lakomio-review-"));
  try {
    const input = join(dir, "input");
    const output = join(dir, "video.mp4");
    const poster = join(dir, "poster.png");
    await writeFile(input, Buffer.from(await file.arrayBuffer()));
    const { stdout } = await exec(
      "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-format_whitelist",
        "mov,matroska,webm",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        input,
      ],
      { timeout: 10000, maxBuffer: 128 * 1024 }
    );
    const info = JSON.parse(stdout);
    const video = info.streams?.find(
      (stream: { codec_type: string }) => stream.codec_type === "video"
    );
    const duration = Number(info.format?.duration ?? video?.duration);
    if (
      !video ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > 30 ||
      video.width < 16 ||
      video.height < 16 ||
      video.width > 4096 ||
      video.height > 4096
    )
      throw new Error("format");
    await exec(
      "ffmpeg",
      [
        "-v",
        "error",
        "-nostdin",
        "-protocol_whitelist",
        "file,pipe",
        "-format_whitelist",
        "mov,matroska,webm",
        "-i",
        input,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-sn",
        "-dn",
        "-vf",
        "scale='min(1280,trunc(iw/2)*2)':-2",
        "-r",
        "30",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "25",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-movflags",
        "+faststart",
        "-t",
        "30",
        output,
      ],
      { timeout: 45000, maxBuffer: 128 * 1024 }
    );
    await exec(
      "ffmpeg",
      ["-v", "error", "-nostdin", "-i", output, "-frames:v", "1", "-map_metadata", "-1", poster],
      { timeout: 10000, maxBuffer: 128 * 1024 }
    );
    const bytes = await readFile(output);
    if (bytes.length > 25 * 1024 * 1024) throw new Error("size");
    return {
      bytes,
      poster: await sharp(await readFile(poster))
        .webp({ quality: 80 })
        .toBuffer(),
      duration: Math.ceil(duration),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
