import { z } from "zod";
import { approvedOrigin } from "./ru-origin";

function dataOrigin(value: string) {
  return approvedOrigin(value, process.env.LAKOMIO_RU_SUPABASE_ORIGIN);
}

const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Lakomio"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  CRON_SECRET: z.string().min(16).optional(),
  UPSTASH_REDIS_REST_URL: z.union([z.literal(""), z.string().url()]).optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
});

const clientSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Lakomio"),
});

const metadataSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Lakomio"),
});

export type ServerEnv = z.infer<typeof serverSchema>;
export type ClientEnv = z.infer<typeof clientSchema>;

export function getServerEnv(): ServerEnv {
  const result = serverSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return {
    ...result.data,
    NEXT_PUBLIC_SUPABASE_URL: dataOrigin(result.data.NEXT_PUBLIC_SUPABASE_URL),
  };
}

export function getClientEnv(): ClientEnv {
  const result = clientSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  });
  if (!result.success) {
    throw new Error(`Invalid public environment variables:\n${z.prettifyError(result.error)}`);
  }
  return {
    ...result.data,
    NEXT_PUBLIC_SUPABASE_URL: dataOrigin(result.data.NEXT_PUBLIC_SUPABASE_URL),
  };
}

export function getPublicMetadataEnv(): z.infer<typeof metadataSchema> {
  const result = metadataSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  });
  if (!result.success) {
    throw new Error(`Invalid public metadata environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export function getRateLimitEnv() {
  const env = serverSchema
    .pick({ NODE_ENV: true, UPSTASH_REDIS_REST_TOKEN: true, UPSTASH_REDIS_REST_URL: true })
    .parse(process.env);
  if (
    env.NODE_ENV === "production" &&
    (!env.UPSTASH_REDIS_REST_TOKEN || !env.UPSTASH_REDIS_REST_URL)
  ) {
    throw new Error("A shared limiter is required in production");
  }
  if (env.UPSTASH_REDIS_REST_URL)
    env.UPSTASH_REDIS_REST_URL = approvedOrigin(
      env.UPSTASH_REDIS_REST_URL,
      process.env.LAKOMIO_RU_REDIS_ORIGIN
    );
  return env;
}

/** The simulated inbox is opt-in and only runs against a loopback data service. */
export function isMaxSimulationEnabled(): boolean {
  if (process.env.LAKOMIO_MAX_SIMULATION !== "1") return false;
  // Next embeds the public URL at build time. The service-role client reads the runtime environment.
  const runtime = serverSchema.pick({ NEXT_PUBLIC_SUPABASE_URL: true }).safeParse(process.env);
  if (
    !runtime.success ||
    runtime.data.NEXT_PUBLIC_SUPABASE_URL !== process.env.NEXT_PUBLIC_SUPABASE_URL
  )
    return false;
  const url = URL.parse(runtime.data.NEXT_PUBLIC_SUPABASE_URL);
  return (
    !!url &&
    ["http:", "https:"].includes(url.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  );
}
