// One headless session of the `build` agent.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { profileEnv } from "./profiles.mjs";
import { LOGS, log, ROOT } from "./shared.mjs";

function printEvent(evt) {
  if (evt.type === "assistant") {
    for (const c of evt.message?.content ?? []) {
      if (c.type === "text" && c.text.trim()) console.log(c.text.trim());
      if (c.type === "tool_use") {
        const hint = c.input?.description ?? c.input?.command ?? c.input?.file_path ?? "";
        console.log(`  → ${c.name}${hint ? `: ${String(hint).slice(0, 120)}` : ""}`);
      }
    }
  }
  if (evt.type === "result") log(`session ended: ${evt.subtype}${evt.is_error ? " (error)" : ""}`);
}

export function runSession(runNo, inputs, profile) {
  const prompt =
    `HEADLESS autobuild run #${runNo}. Continue the build per your instructions, resuming from .pm/. ` +
    `Inputs: --plan "${inputs.plan}" --schema "${inputs.schema}" --ui "${inputs.ui}".`;
  const logFile = path.join(LOGS, `run-${String(runNo).padStart(3, "0")}-${Date.now()}.jsonl`);
  const out = fs.createWriteStream(logFile);
  const args = [
    "-p",
    "--agent",
    "build",
    "--dangerously-skip-permissions",
    "--output-format",
    "stream-json",
    "--verbose",
  ];

  return new Promise((resolve) => {
    // Prompt goes via stdin so no argument needs shell quoting on Windows.
    const child = spawn("claude", args, {
      cwd: ROOT,
      shell: process.platform === "win32",
      env: profileEnv(profile),
    });
    let buffer = "";
    let stderr = "";
    let result = null;
    let lastText = "";

    child.stdin.end(prompt);
    child.stdout.on("data", (chunk) => {
      out.write(chunk);
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const evt = JSON.parse(line);
          printEvent(evt);
          if (evt.type === "result") result = evt;
          if (evt.type === "assistant") {
            const t = (evt.message?.content ?? [])
              .filter((c) => c.type === "text")
              .map((c) => c.text)
              .join("\n");
            if (t.trim()) lastText = t;
          }
        } catch {
          console.log(line);
        }
      }
    });
    child.stderr.on("data", (chunk) => {
      out.write(chunk);
      stderr += chunk.toString();
      process.stderr.write(chunk);
    });
    child.on("error", (err) => {
      stderr += String(err);
    });
    child.on("close", (code) => {
      out.end();
      const failed = code !== 0 || !result || result.is_error;
      const errorText = [stderr, result?.result ?? "", result?.subtype ?? "", failed ? lastText : ""].join(
        "\n",
      );
      const marker = (result?.result ?? lastText).match(/AUTOBUILD_(CONTINUE|BLOCKED|COMPLETE)/)?.[1] ?? null;
      resolve({ code, failed, errorText, marker });
    });
  });
}
