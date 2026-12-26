import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { test } from "node:test";
import { findProjectConfig, resolveProjectPaths } from "../src/config.ts";
import { buildSpecFile, checkSpecFile, getSpecBaseName } from "../src/core.ts";
import { discoverSpecFiles, readIndex, resolveDependencies } from "../src/index.ts";
import { extractJson } from "../src/llm.ts";
import type { LLMProvider } from "../src/llm.ts";
import { readLock } from "../src/lock.ts";
import { findExecutable } from "../src/providers.ts";
import { pythonTarget } from "../src/targets/python.ts";
import { typescriptTarget } from "../src/targets/ts.ts";

test("extractJson parses fenced markdown json", () => {
  const parsed = extractJson<{ ok: boolean }>('Result:\n```json\n{"ok": true}\n```');
  assert.equal(parsed.ok, true);
});

test("getSpecBaseName strips extension", () => {
  assert.equal(getSpecBaseName("/tmp/expiry_check.hohl"), "expiry_check");
});

test("resolveDependencies matches non-strict file mentions and exported symbols", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-deps-"));
  try {
    const medPath = resolve(dir, "medicine.hohl");
    const checkPath = resolve(dir, "expiry_check.hohl");
    writeFileSync(medPath, "Medicine { count: number }\n", "utf8");
    writeFileSync(checkPath, "use isInStock from medicine.hohl\n", "utf8");

    const allSpecs = discoverSpecFiles(dir);
    const index = {
      version: 1 as const,
      entries: {
        "medicine.hohl": {
          specPath: "medicine.hohl",
          specHash: "abc",
          exports: ["Medicine", "isInStock"],
          contract: "export interface Medicine { count: number }\nexport function isInStock(m: Medicine): boolean;",
          targets: {},
          updatedAt: "",
        },
      },
    };

    const byMention = resolveDependencies(
      checkPath,
      "use isInStock from medicine.hohl\n",
      dir,
      allSpecs,
      index,
    );
    assert.equal(byMention.dependencies.length, 1);
    assert.equal(byMention.dependencies[0].specPath, "medicine.hohl");
    assert.equal(byMention.ambiguousSymbols.length, 0);

    const bySymbolOnly = resolveDependencies(
      checkPath,
      "filter items with isInStock(item)\n",
      dir,
      allSpecs,
      index,
    );
    assert.equal(bySymbolOnly.dependencies.length, 1);
    assert.equal(bySymbolOnly.dependencies[0].specPath, "medicine.hohl");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveDependencies reports ambiguous exported symbols", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-ambig-"));
  try {
    const aPath = resolve(dir, "auth.hohl");
    const bPath = resolve(dir, "billing.hohl");
    const cPath = resolve(dir, "app.hohl");
    writeFileSync(aPath, "User\n", "utf8");
    writeFileSync(bPath, "User\n", "utf8");
    writeFileSync(cPath, "load User profile\n", "utf8");

    const index = {
      version: 1 as const,
      entries: {
        "auth.hohl": {
          specPath: "auth.hohl",
          specHash: "1",
          exports: ["User"],
          contract: "export interface User { id: string }",
          targets: {},
          updatedAt: "",
        },
        "billing.hohl": {
          specPath: "billing.hohl",
          specHash: "2",
          exports: ["User"],
          contract: "export interface User { balance: number }",
          targets: {},
          updatedAt: "",
        },
      },
    };

    const res = resolveDependencies(
      cPath,
      "load User profile\n",
      dir,
      discoverSpecFiles(dir),
      index,
    );
    assert.equal(res.ambiguousSymbols.length, 1);
    assert.equal(res.ambiguousSymbols[0].symbol, "User");
    assert.deepEqual(res.ambiguousSymbols[0].candidates, ["auth.hohl", "billing.hohl"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkSpecFile saves answered decisions to lock file", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-test-"));
  try {
    const specPath = resolve(dir, "demo.hohl");
    writeFileSync(specPath, "check list of items\n", "utf8");

    const mockLLM: LLMProvider = {
      name: "mock",
      async complete() {
        return JSON.stringify({
          questions: [{ id: "days", question: "How many days count as soon?", suggestion: "30" }],
        });
      },
    };

    const result = await checkSpecFile(specPath, mockLLM, async () => "30 days", { rootDir: dir });
    assert.equal(result.questions.length, 1);
    assert.ok(result.lockPath);

    const lock = readLock(specPath);
    assert.ok(lock);
    assert.equal(lock.decisions.length, 1);
    assert.equal(lock.decisions[0].answer, "30 days");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("buildSpecFile links two modules through local index and runs tests", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-multi-"));
  try {
    const outDir = resolve(dir, "build", "ts");
    const medSpec = resolve(dir, "medicine.hohl");
    const checkSpec = resolve(dir, "expiry_check.hohl");

    writeFileSync(medSpec, "Medicine { count: number } and isInStock\n", "utf8");
    writeFileSync(checkSpec, "use Medicine and isInStock from medicine.hohl\n", "utf8");

    const medLLM: LLMProvider = {
      name: "mock-med",
      async complete() {
        return JSON.stringify({
          summary: "Medicine type and isInStock helper",
          exports: ["Medicine", "isInStock"],
          contract:
            "export interface Medicine { name: string; count: number; }\nexport function isInStock(m: Medicine): boolean;",
          code: [
            "export interface Medicine { name: string; count: number; }",
            "export function isInStock(m: Medicine): boolean { return m.count > 0; }",
          ].join("\n"),
          tests: [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { isInStock } from "./medicine.ts";',
            'test("in stock", () => { assert.equal(isInStock({ name: "A", count: 1 }), true); assert.equal(isInStock({ name: "B", count: 0 }), false); });',
          ].join("\n"),
        });
      },
    };

    const medResult = await buildSpecFile(medSpec, typescriptTarget, medLLM, {
      rootDir: dir,
      outDir,
    });
    assert.equal(medResult.testResult?.passed, true);

    const index = readIndex(dir);
    assert.deepEqual(index.entries["medicine.hohl"]?.exports, ["Medicine", "isInStock"]);

    let receivedPrompt = "";
    const checkLLM: LLMProvider = {
      name: "mock-check",
      async complete(messages) {
        receivedPrompt = messages.map((m) => m.content).join("\n");
        return JSON.stringify({
          summary: "Filter in-stock medicines",
          exports: ["getAvailable"],
          contract: "export function getAvailable(items: Medicine[]): Medicine[];",
          code: [
            'import { isInStock, type Medicine } from "./medicine.ts";',
            "export function getAvailable(items: Medicine[]): Medicine[] { return items.filter(isInStock); }",
          ].join("\n"),
          tests: [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { getAvailable } from "./expiry_check.ts";',
            'test("filters out zero count", () => { const res = getAvailable([{ name: "A", count: 2 }, { name: "B", count: 0 }]); assert.equal(res.length, 1); assert.equal(res[0].name, "A"); });',
          ].join("\n"),
        });
      },
    };

    const checkResult = await buildSpecFile(checkSpec, typescriptTarget, checkLLM, {
      rootDir: dir,
      outDir,
    });
    assert.equal(checkResult.testResult?.passed, true);
    assert.equal(checkResult.dependencies.length, 1);
    assert.equal(checkResult.dependencies[0].specPath, "medicine.hohl");
    assert.match(receivedPrompt, /Import path: \.\/medicine\.ts/);
    assert.match(readFileSync(checkResult.codePath, "utf8"), /from "\.\/medicine\.ts"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("findExecutable locates binary in provided dirs", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-bin-"));
  try {
    const fake = resolve(dir, "claude");
    writeFileSync(fake, "#!/bin/sh\n", "utf8");
    assert.equal(findExecutable("claude", [dir]), fake);
    assert.equal(findExecutable("codex", [dir]), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("findProjectConfig walks upward and resolves relative paths from config dir", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-cfg-"));
  try {
    const specsDir = resolve(dir, "hohl", "features");
    mkdirSync(specsDir, { recursive: true });
    writeFileSync(
      resolve(dir, "hohl.config.json"),
      JSON.stringify({
        root: "./hohl",
        defaultTarget: "ts",
        targets: {
          ts: { outDir: "./frontend/src/generated" },
        },
      }),
      "utf8",
    );

    const loaded = findProjectConfig(specsDir);
    assert.ok(loaded);
    assert.equal(loaded.dir, dir);

    const fromConfig = resolveProjectPaths(loaded, "ts", { cwd: specsDir });
    assert.equal(fromConfig.rootDir, resolve(dir, "hohl"));
    assert.equal(fromConfig.outDir, resolve(dir, "frontend/src/generated"));

    const overridden = resolveProjectPaths(loaded, "ts", {
      cwd: specsDir,
      outDir: "./custom-out",
    });
    assert.equal(overridden.outDir, resolve(specsDir, "custom-out"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("buildSpecFile writes Python code and unittest tests and runs them", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "hohl-py-"));
  try {
    const outDir = resolve(dir, "build", "python");
    const specPath = resolve(dir, "add.hohl");
    writeFileSync(specPath, "add two numbers a and b\n", "utf8");

    const mockLLM: LLMProvider = {
      name: "mock-py",
      async complete() {
        return JSON.stringify({
          summary: "add(a, b) function",
          exports: ["add"],
          contract: "def add(a: int, b: int) -> int: ...",
          code: "def add(a: int, b: int) -> int:\n    return a + b\n",
          tests: [
            "import unittest",
            "from add import add",
            "",
            "class TestAdd(unittest.TestCase):",
            "    def test_add(self):",
            "        self.assertEqual(add(2, 3), 5)",
            "",
            'if __name__ == "__main__":',
            "    unittest.main()",
          ].join("\n"),
        });
      },
    };

    const result = await buildSpecFile(specPath, pythonTarget, mockLLM, {
      rootDir: dir,
      outDir,
    });
    assert.equal(result.testResult?.passed, true);
    assert.match(result.codePath, /add\.py$/);
    assert.match(result.testPath, /test_add\.py$/);
    assert.match(readFileSync(result.codePath, "utf8"), /def add/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
