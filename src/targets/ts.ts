import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { TargetAdapter, TestRunResult } from "./types.ts";

const execFileAsync = promisify(execFile);

export const typescriptTarget: TargetAdapter = {
  id: "ts",
  label: "TypeScript (Node 22, node:test)",
  systemInstructions: [
    "Generate clean TypeScript for Node.js 22 (--experimental-strip-types).",
    "Use ONLY erasable TypeScript syntax: no enum, no namespace, no constructor parameter properties.",
    "Use import type for type-only imports and keep .ts extensions in relative imports.",
    "NEVER import types or values from the implementation file itself (no self-imports).",
    "ALWAYS export every function, type, interface, and constant imported by tests or other modules.",
    "Do NOT leave top-level side effects (console.log or script execution) at module scope: wrap script execution in function main() and guard it with `if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { main(); }`.",
    "When logic depends on the current date or time, accept `now: Date = new Date()` as an optional parameter so tests are deterministic.",
    "Write tests using built-in node:test and node:assert/strict. Verify every import from the implementation file matches an export in code.",
    "When dependency contracts are provided, import and reuse them from the given relative paths instead of redefining them.",
    "Do not add external npm dependencies.",
  ].join("\n"),

  getFileNames(baseName: string) {
    return {
      codeFileName: `${baseName}.ts`,
      testFileName: `${baseName}.test.ts`,
    };
  },

  async runTests(outputDir: string, testFileName: string): Promise<TestRunResult> {
    const testPath = resolve(outputDir, testFileName);
    try {
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        ["--experimental-strip-types", "--test", testPath],
        { cwd: outputDir },
      );
      return {
        passed: true,
        output: [stdout, stderr].filter(Boolean).join("\n").trim(),
      };
    } catch (error) {
      const err = error as { stdout?: string; stderr?: string; message?: string };
      return {
        passed: false,
        output: [err.stdout, err.stderr, err.message].filter(Boolean).join("\n").trim(),
      };
    }
  },
};
