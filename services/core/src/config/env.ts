import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    DATABASE_SSL: z.stringbool().default(false),
    CORS_ORIGIN: z.url().default("http://localhost:3021"),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
    AUTH_MODE: z.enum(["entra", "dev"]).default("entra"),
    ENTRA_TENANT_ID: z.uuid().optional(),
    ENTRA_AUDIENCE: z.string().min(1).optional(),
  })
  .superRefine((value, context) => {
    if (value.AUTH_MODE === "dev" && value.NODE_ENV === "production") {
      context.addIssue({ code: "custom", path: ["AUTH_MODE"], message: "dev is refused in production" });
    }
    if (value.AUTH_MODE === "entra" && !(value.ENTRA_TENANT_ID && value.ENTRA_AUDIENCE)) {
      context.addIssue({ code: "custom", path: ["ENTRA_TENANT_ID"], message: "required with ENTRA_AUDIENCE" });
    }
  });

export type IEnv = z.infer<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): IEnv => {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment configuration\n  ${problems.join("\n  ")}`);
};

export const env = parseEnv(process.env);
