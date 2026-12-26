import type { Application } from "express";
import { vi } from "vitest";

/** The API as it starts with other settings. They stay for the rest of the test file. */
export const startApp = async (settings: Record<string, string>): Promise<Application> => {
  const { sequelize: previous } = await import("../../src/config/database.js");
  Object.assign(process.env, settings);
  vi.resetModules();
  await previous.close();
  return (await import("../../src/app.js")).buildApp();
};
