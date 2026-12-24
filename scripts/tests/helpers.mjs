import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");

/** A throwaway Git repository with a copy of these files and folders, removed after the test. */
export const makeCopy = (test, ...sources) => {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "scripts-")));
  test.after(() => fs.promises.rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  const root = path.join(home, "app");
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };

  const list = ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...sources, "scripts/*.mjs"];
  const files = execFileSync("git", list, { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
  for (const file of files.filter((name) => fs.existsSync(path.join(ROOT, name)))) {
    write(file, fs.readFileSync(path.join(ROOT, file)));
  }
  write(".gitignore", "node_modules\n.pm/\n");
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(root, "node_modules"), "junction");
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  git("commit", "-qm", "start");

  return {
    home,
    root,
    git,
    write,
    read: (file) => fs.readFileSync(path.join(root, file), "utf8"),
    exists: (file) => fs.existsSync(path.join(root, file)),
    run: (script, args = [], env = {}) => {
      const options = { cwd: root, encoding: "utf8", env: { ...process.env, ...env } };
      const { status, stdout, stderr } = spawnSync(process.execPath, [`scripts/${script}`, ...args], options);
      return { status, output: stdout + stderr };
    },
  };
};

/** Puts a program with this name first on the PATH, which runs `source` as a Node script. */
export const makeProgram = (home, name, source) => {
  const folder = path.join(home, "bin");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${name}.mjs`), source);
  fs.writeFileSync(path.join(folder, `${name}.cmd`), `@node "%~dp0${name}.mjs" %*\r\n`);
  fs.writeFileSync(path.join(folder, name), `#!/bin/sh\nexec node "$(dirname "$0")/${name}.mjs" "$@"\n`, {
    mode: 0o755,
  });
  return { PATH: folder + path.delimiter + process.env.PATH };
};
