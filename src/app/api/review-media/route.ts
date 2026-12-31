import { uploadReviewMedia } from "@/features/seller";
export const runtime = "nodejs";
export const maxDuration = 90;
export async function POST(req: Request) {
  return uploadReviewMedia(req);
}
