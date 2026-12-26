import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const isOrigin = (value: string) => URL.canParse(value) && new URL(value).origin === value;
/** Sequelize lets the URL overrule its options. Same check in `sequelize-cli.cjs`. */
const WEAK_SSL = /[?&](sslmode=(disable|no-verify)|ssl=(?!(true|1)\b)|uselibpqcompat=true)/i;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    DATABASE_SSL: z.stringbool().optional(),
    // Browsers compare the text, so a slash at the end would silently block the web app.
    CORS_ORIGIN: z.string().refine(isOrigin, "must look like https://app.example.com").optional(),
    // The top folder of the repository, because pnpm starts the API in `services/core`.
    LOG_DIR: z.string().default("../../logs"),
    LOG_KEEP_DAYS: z.coerce.number().int().positive().default(90),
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
    if (value.DATABASE_SSL && WEAK_SSL.test(value.DATABASE_URL)) {
      const message = "switches off the check that DATABASE_SSL asks for";
      context.addIssue({ code: "custom", path: ["DATABASE_URL"], message });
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
  // `NAME=` in a file or a pipeline means: not set.
  const values = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const result = envSchema.safeParse(values);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment configuration\n  ${problems.join("\n  ")}`);
};

export const env = parseEnv(process.env);
