import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { parseEnv } from "../../src/config/env";

const LOCAL = { DATABASE_URL: "postgres://app:hunter2@db/app", AUTH_MODE: "dev" };
const PRODUCTION = {
  NODE_ENV: "production",
  DATABASE_URL: "postgres://app:hunter2@db/app",
  DATABASE_SSL: "true",
  CORS_ORIGIN: "https://app.example.com",
  ENTRA_TENANT_ID: "11111111-1111-4111-8111-111111111111",
  ENTRA_AUDIENCE: "22222222-2222-4222-8222-222222222222",
};
const problemsOf = (source: Record<string, string | undefined>) => {
  try {
    parseEnv(source);
    return "";
  } catch (error) {
    return (error as Error).message;
  }
};

describe("configuration", () => {
  it("needs only a database on this computer", () => {
    expect(parseEnv(LOCAL)).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      CORS_ORIGIN: "http://localhost:3021",
      DATABASE_SSL: false,
      TRUST_PROXY_HOPS: 0,
      LOG_LEVEL: "info",
      LOG_KEEP_DAYS: 90,
    });
  });

  it("accepts a complete production setup", () => {
    expect(parseEnv(PRODUCTION)).toMatchObject({ AUTH_MODE: "entra", DATABASE_SSL: true });
    expect(parseEnv({ ...PRODUCTION, DATABASE_SSL: "false" }).DATABASE_SSL).toBe(false);
  });

  it.each(["DATABASE_URL", "DATABASE_SSL", "CORS_ORIGIN", "ENTRA_TENANT_ID", "ENTRA_AUDIENCE"])(
    "stops production without %s",
    (name) => {
      const problem = name === "ENTRA_AUDIENCE" ? "ENTRA_TENANT_ID: required with ENTRA_AUDIENCE" : name;
      expect(problemsOf({ ...PRODUCTION, [name]: undefined })).toContain(problem);
    },
  );

  it("takes an empty value for one that is not set", () => {
    const empty = { PORT: "", ENTRA_AUDIENCE: "", CORS_ORIGIN: "", LOG_LEVEL: "" };
    expect(parseEnv({ ...LOCAL, ...empty })).toEqual(parseEnv(LOCAL));
    expect(problemsOf({ ...PRODUCTION, DATABASE_SSL: "" })).toContain("DATABASE_SSL: required in production");
    expect(problemsOf({ ...PRODUCTION, AUTH_MODE: "", ENTRA_TENANT_ID: "" })).toContain("ENTRA_TENANT_ID");
  });

  it("stops production with the development sign-in, whatever else is set", () => {
    expect(problemsOf({ ...PRODUCTION, AUTH_MODE: "dev" })).toContain(
      "AUTH_MODE: dev is refused in production",
    );
  });

  it("uses Microsoft Entra ID unless told otherwise", () => {
    expect(problemsOf({ DATABASE_URL: LOCAL.DATABASE_URL })).toContain("ENTRA_TENANT_ID");
  });

  it.each([
    ["CORS_ORIGIN", "https://app.example.com/"],
    ["CORS_ORIGIN", "https://app.example.com/start"],
    ["CORS_ORIGIN", "*"],
    ["CORS_ORIGIN", "app.example.com"],
    ["PORT", "0"],
    ["PORT", "http"],
    ["DATABASE_URL", "mysql://db/app"],
    ["DATABASE_SSL", "perhaps"],
    ["TRUST_PROXY_HOPS", "-1"],
    ["TRUST_PROXY_HOPS", "true"],
    ["RATE_LIMIT_PER_MINUTE", "0"],
    ["LOG_LEVEL", "loud"],
    ["LOG_KEEP_DAYS", "0"],
    ["LOG_KEEP_DAYS", "a week"],
    ["NODE_ENV", "prod"],
  ])("refuses %s=%s", (name, value) => {
    expect(problemsOf({ ...LOCAL, [name]: value })).toContain(`${name}:`);
  });

  it("lists every problem at once and never prints a value", () => {
    const message = problemsOf({
      ...LOCAL,
      DATABASE_URL: "mysql://app:hunter2@db",
      PORT: "x",
      CORS_ORIGIN: "y",
    });
    for (const name of ["PORT", "DATABASE_URL", "CORS_ORIGIN"]) expect(message).toContain(`${name}:`);
    expect(message).not.toContain("hunter2");
  });
});

describe("an encrypted database connection", () => {
  const addressWith = (options: string) => `${PRODUCTION.DATABASE_URL}?${options}`;

  /** Both read the environment while they load, so each value gets its own process. */
  const read = async (DATABASE_SSL: string | undefined, DATABASE_URL = PRODUCTION.DATABASE_URL) => {
    const script = `
      const { sequelize } = require("./src/config/database.ts");
      const cli = require("./src/config/sequelize-cli.cjs").production;
      console.log(JSON.stringify([sequelize.options.dialectOptions.ssl, cli.dialectOptions.ssl]));`;
    const args = ["--require", "ts-node/register/transpile-only", "--eval", script];
    const NODE_ENV = DATABASE_SSL === undefined ? "development" : "production";
    const values = { ...PRODUCTION, AUTH_MODE: "entra", NODE_ENV, DATABASE_SSL, DATABASE_URL };
    const environment = { ...process.env, ...values };
    const { stdout } = await promisify(execFile)(process.execPath, args, { env: environment });
    return JSON.parse(stdout) as unknown;
  };

  it("checks the server's certificate, in the API and in migrations", async () => {
    const [on, other, off, unset] = await Promise.all(
      ["true", "1", "false", undefined].map((value) => read(value)),
    );
    const checked = [{ rejectUnauthorized: true }, { rejectUnauthorized: true }];
    expect([on, other]).toEqual([checked, checked]);
    expect([off, unset]).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it.each([
    "sslmode=disable",
    "sslmode=no-verify",
    "ssl=false",
    "a=b&ssl=0",
    "sslmode=require&uselibpqcompat=true",
  ])("is not switched off by %s in the address", async (options) => {
    const DATABASE_URL = addressWith(options);
    expect(problemsOf({ ...PRODUCTION, DATABASE_URL })).toContain("DATABASE_URL: switches off the check");
    expect(parseEnv({ ...LOCAL, DATABASE_URL }).DATABASE_URL).toBe(DATABASE_URL);
  });

  it("may be asked for in the address too, and then the certificate is still checked", async () => {
    for (const options of ["sslmode=require", "sslmode=verify-full", "ssl=true", "ssl=1"]) {
      expect(parseEnv({ ...PRODUCTION, DATABASE_URL: addressWith(options) }).DATABASE_SSL).toBe(true);
    }
    const [api] = (await read("true", addressWith("sslmode=require"))) as [object];
    expect(api).not.toHaveProperty("rejectUnauthorized", false);
    expect(api).toBeTypeOf("object");
  });

  it("is not switched off in migrations either", async () => {
    const script = 'require("./src/config/sequelize-cli.cjs")';
    const environment = { ...process.env, ...PRODUCTION, DATABASE_URL: addressWith("sslmode=no-verify") };
    const run = promisify(execFile)(process.execPath, ["--eval", script], { env: environment });
    await expect(run).rejects.toThrow("DATABASE_URL switches off the check that DATABASE_SSL asks for");
  });
});
