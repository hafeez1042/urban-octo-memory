import path from "node:path";
import * as z from "zod";
import type { ISettings } from "../shared/types.ts";
import { currentBranch } from "./git.ts";
import { ROOT } from "./paths.ts";
import { findChecks } from "./project.ts";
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
  /** Only when others were chosen than those of the project. */
  checks?: string[];
  azure: IAzureConnection;
}

export const settingsPatchSchema = z
  .object({
    parallel: z.number().int().min(1).max(MAX_PARALLEL),
    checks: z
      .array(z.string().trim().min(1).max(300))
      .max(20)
      // None at all: those of the project count again.
      .transform((checks) => (checks.length > 0 ? checks : undefined)),
  })
  .partial()
  .strict();

const NOT_CONNECTED: IAzureConnection = { organizationUrl: "", project: "", repository: "", token: "" };

const DEFAULT_PARALLEL = 2;

export const getSettings = (): IStoredSettings => {
  const {
    parallel = DEFAULT_PARALLEL,
    checks,
    azure = NOT_CONNECTED,
  } = readJson<Partial<IStoredSettings>>(FILE, {});
  return { parallel, checks, azure };
};

/** The chosen ones, or else those of the project as it is in this folder. */
export const getChecks = (folder: string) => getSettings().checks ?? findChecks(folder);

/** The page also opens while `package.json` cannot be read, such as halfway a merge. */
const visibleChecks = () => {
  try {
    return getChecks(ROOT);
  } catch {
    return [];
  }
};

/** Keeps only what was chosen, so the rest follows the project when that changes. */
export const saveSettings = (patch: Partial<IStoredSettings>) =>
  writeJson(FILE, { ...readJson<Partial<IStoredSettings>>(FILE, {}), ...patch });

export const forgetAzure = () => {
  const { azure } = getSettings();
  saveSettings({ azure: { ...azure, token: "" } });
};

/** What the page may see: the token itself never leaves the server. */
export const getPublicSettings = async (): Promise<ISettings> => {
  const { azure, parallel } = getSettings();
  const { token, ...connection } = azure;
  return {
    parallel,
    checks: visibleChecks(),
    azure: { ...connection, hasToken: token !== "" },
    project: path.basename(ROOT),
    folder: ROOT,
    branch: await currentBranch().catch(() => ""),
  };
};
