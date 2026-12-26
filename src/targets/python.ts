import { execFile } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import type { TargetAdapter, TestRunResult } from "./types.ts";

const execFileAsync = promisify(execFile);

function pythonExecutable(): string {
  return process.env.HOHL_PYTHON ?? "python3";
}

function ensureInitFiles(baseOutDir: string, moduleOutDir: string): void {
  const base = resolve(baseOutDir);
  let current = resolve(moduleOutDir);

  while (current !== base && current.startsWith(base + sep)) {
    mkdirSync(current, { recursive: true });
    const initPath = resolve(current, "__init__.py");
    if (!existsSync(initPath)) {
      writeFileSync(initPath, "", "utf8");
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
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
    "When dependency contracts are provided, import and reuse them using the exact provided module path (e.g. `from models.medicine import ...`) instead of redefining them.",
  ].join("\n"),

  getFileNames(baseName: string) {
    return {
      codeFileName: `${baseName}.py`,
      testFileName: `test_${baseName}.py`,
    };
  },

  prepareOutputDir(baseOutDir: string, moduleOutDir: string): void {
    ensureInitFiles(baseOutDir, moduleOutDir);
  },

  formatImportHint(baseOutDir: string, _fromCodePath: string, toCodePath: string): string {
    const rel = relative(baseOutDir, toCodePath).split(sep).join("/");
    return rel.replace(/\.py$/, "").replaceAll("/", ".");
  },

  async runTests(
    outputDir: string,
    testFileName: string,
    baseOutDir: string = outputDir,
  ): Promise<TestRunResult> {
    const python = pythonExecutable();
    const topDir = resolve(baseOutDir);
    const startDir = resolve(outputDir);
    const pythonPathEntries = [topDir];
    if (startDir !== topDir) {
      pythonPathEntries.push(startDir);
    }
    if (process.env.PYTHONPATH) {
      pythonPathEntries.push(process.env.PYTHONPATH);
    }

    const args = ["-m", "unittest", "discover", "-s", startDir, "-p", testFileName, "-v"];
    if (startDir !== topDir) {
      args.push("-t", topDir);
    }

    try {
      const { stdout, stderr } = await execFileAsync(python, args, {
        cwd: topDir,
        env: {
          ...process.env,
          PYTHONPATH: pythonPathEntries.join(":"),
        },
      });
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
