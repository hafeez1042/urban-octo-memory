import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readDevPorts } from "../devPorts";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ports-"));
const file = path.join(folder, "settings");
afterAll(() => fs.rmSync(folder, { recursive: true }));

const DEFAULTS = { api: "3000", web: 3021 };

describe("the ports of the dev server", () => {
  it("come from the settings of the API", () => {
    fs.writeFileSync(file, "PORT=3100\r\nCORS_ORIGIN=http://localhost:3121\r\n");
    expect(readDevPorts(file, {})).toEqual({ api: "3100", web: 3121 });
    expect(readDevPorts(file, { PORT: "3200", CORS_ORIGIN: "" })).toEqual({ api: "3200", web: 3121 });
  });

  it("are the usual ones when nothing is set", () => {
    expect(readDevPorts(path.join(folder, "missing"), {})).toEqual(DEFAULTS);
    for (const origin of ["", "https://app.example.com", "nonsense"]) {
      fs.writeFileSync(file, `PORT=\nCORS_ORIGIN=${origin}\n`);
      expect(readDevPorts(file, {})).toEqual(DEFAULTS);
    }
  });
});
