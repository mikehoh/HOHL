import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { TargetAdapter, TestRunResult } from "./types.ts";

const execFileAsync = promisify(execFile);

function pythonExecutable(): string {
  return process.env.HOHL_PYTHON ?? "python3";
}

export const pythonTarget: TargetAdapter = {
  id: "python",
  label: "Python 3 (unittest)",
  systemInstructions: [
    "Generate clean Python 3.10+ code using standard library modules only (no third-party packages).",
    "Use clear type annotations (from __future__ import annotations, dataclasses where appropriate).",
    "Do NOT leave top-level side effects (print statements or script execution) at module scope: wrap script execution in `def main() -> None:` and guard it with `if __name__ == \"__main__\": main()`.",
    "When logic depends on the current date or time, accept `now: datetime | None = None` as an optional parameter so tests are deterministic.",
    "Write tests using built-in `unittest` (`class Test...(unittest.TestCase):` and `if __name__ == \"__main__\": unittest.main()`).",
    "Import the implementation module directly by module name (e.g. `from <module> import ...`). Verify every imported name exists at module scope in code.",
    "When dependency contracts are provided, import and reuse them instead of redefining them.",
  ].join("\n"),

  getFileNames(baseName: string) {
    return {
      codeFileName: `${baseName}.py`,
      testFileName: `test_${baseName}.py`,
    };
  },

  async runTests(outputDir: string, testFileName: string): Promise<TestRunResult> {
    const python = pythonExecutable();
    try {
      const { stdout, stderr } = await execFileAsync(
        python,
        ["-m", "unittest", "discover", "-s", outputDir, "-p", testFileName, "-v"],
        {
          cwd: outputDir,
          env: {
            ...process.env,
            PYTHONPATH: process.env.PYTHONPATH
              ? `${outputDir}:${process.env.PYTHONPATH}`
              : outputDir,
          },
        },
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
