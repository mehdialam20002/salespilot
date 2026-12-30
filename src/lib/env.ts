import { z } from "zod";
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32).default("dev-only-session-secret-change-me-please-32"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.0-flash"),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
});
export const env = schema.parse(process.env);
