import { describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { normalizeReviewVideo } from "./review-video";
vi.mock("server-only", () => ({}));
const exec = promisify(execFile);
describe("review video processing", () => {
  it("rejects disguised text and an excessive declared size", async () => {
    await expect(
      normalizeReviewVideo(new File(["not a movie"], "movie.mp4", { type: "video/mp4" }))
    ).rejects.toThrow();
    const oversized = new File(["x"], "huge.mp4", { type: "video/mp4" });
    Object.defineProperty(oversized, "size", { value: 26 * 1024 * 1024 });
    await expect(normalizeReviewVideo(oversized)).rejects.toThrow("format");
  });
  it("normalizes an actual silent clip with a poster and rejects >30s", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lakomio-video-test-"));
    try {
      const path = join(dir, "clip.mp4");
      await exec("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=gray:s=64x64:r=1",
        "-t",
        "2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-metadata",
        "comment=private-marker",
        "-metadata:s:v:0",
        "handler_name=private-marker",
        path,
      ]);
      const input = new File([new Uint8Array(await readFile(path))], "clip.mp4", {
        type: "video/mp4",
      });
      const originalMetadata = await exec("ffprobe", [
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        path,
      ]);
      expect(originalMetadata.stdout).toContain("private-marker");
      const output = await normalizeReviewVideo(input);
      const processed = join(dir, "processed.mp4");
      await writeFile(processed, output.bytes);
      const metadata = await exec("ffprobe", [
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        processed,
      ]);
      expect(metadata.stdout).not.toContain("private-marker");
      expect(output.duration).toBe(2);
      expect(output.bytes.length).toBeGreaterThan(100);
      expect(output.poster.toString("ascii", 0, 4)).toBe("RIFF");
      const long = join(dir, "long.mp4");
      await exec("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=gray:s=64x64:r=1",
        "-t",
        "31",
        "-c:v",
        "libx264",
        long,
      ]);
      await expect(
        normalizeReviewVideo(
          new File([new Uint8Array(await readFile(long))], "long.mp4", { type: "video/mp4" })
        )
      ).rejects.toThrow("format");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 20000);
});
