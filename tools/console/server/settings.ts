import { z } from "zod";
import type { ISettings } from "../shared/types.ts";
import { dataFile, readJson, writeJson } from "./store.ts";

const FILE = dataFile("settings.json");
const MAX_PARALLEL = 6;

const azureSchema = z.object({
  organizationUrl: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]).transform((url) => url.replace(/\/+$/, "")),
  project: z.string().trim().max(100),
  repository: z.string().trim().max(100),
  token: z.string().trim().max(500),
});

const settingsSchema = z.object({
  parallel: z.number().int().min(1).max(MAX_PARALLEL),
  checks: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
  azure: azureSchema,
});

export const settingsPatchSchema = settingsSchema.partial().extend({ azure: azureSchema.partial().optional() }).strict();

export type IStoredSettings = z.infer<typeof settingsSchema>;

const DEFAULTS: IStoredSettings = {
  parallel: 2,
  checks: ["pnpm build", "pnpm lint", "pnpm check-types", "pnpm test", "pnpm test:e2e:changed"],
  azure: { organizationUrl: "", project: "", repository: "", token: "" },
};

export const getSettings = (): IStoredSettings => {
  const stored = readJson<Partial<IStoredSettings>>(FILE, {});
  return { ...DEFAULTS, ...stored, azure: { ...DEFAULTS.azure, ...stored.azure } };
};

export const saveSettings = (patch: z.infer<typeof settingsPatchSchema>) => {
  const current = getSettings();
  writeJson(FILE, { ...current, ...patch, azure: { ...current.azure, ...patch.azure } });
};

/** What the page may see: the token itself never leaves the server. */
export const getPublicSettings = (): ISettings => {
  const { azure, ...rest } = getSettings();
  const { token, ...connection } = azure;
  return { ...rest, azure: { ...connection, hasToken: token !== "" } };
};
