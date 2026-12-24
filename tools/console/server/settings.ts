import path from "node:path";
import { z } from "zod";
import type { ISettings } from "../shared/types.ts";
import { currentBranch } from "./git.ts";
import { ROOT } from "./paths.ts";
import { dataFile, readJson, writeJson } from "./store.ts";

const FILE = dataFile("settings.json");
const MAX_PARALLEL = 6;

export interface IAzureConnection {
  organizationUrl: string;
  project: string;
  repository: string;
  token: string;
}

interface IStoredSettings {
  parallel: number;
  checks: string[];
  azure: IAzureConnection;
}

export const settingsPatchSchema = z
  .object({
    parallel: z.number().int().min(1).max(MAX_PARALLEL),
    checks: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
  })
  .partial()
  .strict();

const NOT_CONNECTED: IAzureConnection = { organizationUrl: "", project: "", repository: "", token: "" };

const DEFAULTS: IStoredSettings = {
  parallel: 2,
  checks: ["pnpm build", "pnpm lint", "pnpm check-types", "pnpm test", "pnpm test:e2e:changed"],
  azure: NOT_CONNECTED,
};

export const getSettings = (): IStoredSettings => ({
  ...DEFAULTS,
  ...readJson<Partial<IStoredSettings>>(FILE, {}),
});

export const saveSettings = (patch: Partial<IStoredSettings>) => writeJson(FILE, { ...getSettings(), ...patch });

export const forgetAzure = () => {
  const { azure } = getSettings();
  saveSettings({ azure: { ...azure, token: "" } });
};

/** What the page may see: the token itself never leaves the server. */
export const getPublicSettings = async (): Promise<ISettings> => {
  const { azure, ...rest } = getSettings();
  const { token, ...connection } = azure;
  return {
    ...rest,
    azure: { ...connection, hasToken: token !== "" },
    project: path.basename(ROOT),
    folder: ROOT,
    branch: await currentBranch().catch(() => ""),
  };
};
