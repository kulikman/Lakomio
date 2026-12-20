import { logger } from "@/lib/logger";

// Local structured logs only. Do not copy URLs, request bodies, cookies or stacks.
export function onRequestError() {
  logger.error("server request failed");
}
