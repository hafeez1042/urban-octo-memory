import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const isOrigin = (value: string) => URL.canParse(value) && new URL(value).origin === value;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    DATABASE_SSL: z.stringbool().optional(),
    // Browsers compare the text, so a slash at the end would silently block the web app.
    CORS_ORIGIN: z.string().refine(isOrigin, "must look like https://app.example.com").optional(),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
    AUTH_MODE: z.enum(["entra", "dev"]).default("entra"),
    ENTRA_TENANT_ID: z.uuid().optional(),
    ENTRA_AUDIENCE: z.string().min(1).optional(),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production") {
      if (value.AUTH_MODE === "dev") {
        context.addIssue({ code: "custom", path: ["AUTH_MODE"], message: "dev is refused in production" });
      }
      for (const name of ["CORS_ORIGIN", "DATABASE_SSL"] as const) {
        if (value[name] !== undefined) continue;
        context.addIssue({ code: "custom", path: [name], message: "required in production" });
      }
    }
    if (value.AUTH_MODE === "entra" && !(value.ENTRA_TENANT_ID && value.ENTRA_AUDIENCE)) {
      context.addIssue({
        code: "custom",
        path: ["ENTRA_TENANT_ID"],
        message: "required with ENTRA_AUDIENCE",
      });
    }
  })
  .transform((value) => ({
    ...value,
    DATABASE_SSL: value.DATABASE_SSL ?? false,
    CORS_ORIGIN: value.CORS_ORIGIN ?? "http://localhost:3021",
  }));

export type IEnv = z.infer<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): IEnv => {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment configuration\n  ${problems.join("\n  ")}`);
};

export const env = parseEnv(process.env);
