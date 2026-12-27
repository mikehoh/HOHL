#!/usr/bin/env -S node --experimental-strip-types
import { statSync, watch } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { findProjectConfig, inferTargetId, resolveProjectPaths } from "./config.ts";
import { buildSpecFile, checkSpecFile } from "./core.ts";
import {
  discoverSpecFiles,
  findDependents,
  normalizeRelPath,
  orderSpecsForBuild,
  readIndex,
} from "./index.ts";
import { runInit } from "./init.ts";
import { loadEnvFile } from "./env.ts";
import {
  detectLocalAgents,
  globalConfigPath,
  readGlobalConfig,
  resolveProvider,
  writeGlobalConfig,
} from "./providers.ts";
import type { ProviderKind } from "./providers.ts";
import { getTarget, listTargetIds } from "./targets/index.ts";

function printHelp(): void {
  console.log(`HOHL v0.3.0 — Human-Oriented High-level Language
Language-agnostic living pseudocode -> ambiguity check -> target code + tests

Usage:
  hohl <file.hohl> [options]        (shorthand for build)
  hohl check <file.hohl|dir> [--root <dir>] [--provider <name>] [--dry-run]
  hohl build <file.hohl|dir> [--target ${listTargetIds().join("|")}] [--root <dir>] [--out <dir>] [--provider <name>] [--no-test]
  hohl watch <file.hohl|dir> [--target ${listTargetIds().join("|")}] [--root <dir>] [--out <dir>] [--provider <name>]
  hohl init [--yes] [--project <name>] [--kind logic|frontend|fullstack] [--framework vue|react|none] [--styling tailwind|css|css-modules]
  hohl setup                        (interactive global config in ~/.config/hohl/config.json)
  hohl doctor                       (show detected local agents and active provider)

Providers (--provider):
  auto | claude | codex | gemini | agy | ollama | api

Project config (optional):
  Place hohl.config.json in your project root to set default root and per-target outDir.
  CLI flags (--root, --out, --target) always override hohl.config.json.

When no provider is explicitly configured, hohl auto-detects:
  1. HOHL_API_KEY (shell or .env)
  2. Installed agent CLI (claude -> codex -> gemini -> agy)
  3. Local ollama`);
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

function parseProviderFlag(value: string | undefined): ProviderKind | undefined {
  if (!value) return undefined;
  const allowed: ProviderKind[] = ["auto", "api", "claude", "codex", "gemini", "agy", "ollama"];
  if (!allowed.includes(value as ProviderKind)) {
    throw new Error(`Unknown provider "${value}". Allowed: ${allowed.join(", ")}.`);
  }
  return value as ProviderKind;
}

function runDoctor(): void {
  const agents = detectLocalAgents();
  const cfg = readGlobalConfig();

  console.log(`Global config: ${globalConfigPath()} (${cfg ? `provider=${cfg.provider}` : "not set"})`);
  console.log(`HOHL_API_KEY:  ${process.env.HOHL_API_KEY ? "set" : "not set"}`);
  console.log("\nDetected local agents:");
  if (agents.length === 0) {
    console.log("  (none found)");
  } else {
    for (const agent of agents) {
      console.log(`  - ${agent.id}: ${agent.path}`);
    }
  }

  try {
    const active = resolveProvider();
    console.log(`\nActive provider: ${active.name}`);
  } catch (error) {
    console.log(`\nActive provider: none (${(error as Error).message})`);
  }
}

async function runSetup(): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const agents = detectLocalAgents();
    const options: Array<{ provider: ProviderKind; label: string }> = [
      { provider: "auto", label: "auto (detect API key, installed agent CLI, or Ollama automatically)" },
    ];
    for (const agent of agents) {
      options.push({ provider: agent.id, label: `${agent.id} (${agent.path})` });
    }
    options.push({ provider: "api", label: "api (OpenAI-compatible API key)" });

    console.log("Choose default provider for hohl:\n");
    options.forEach((opt, i) => {
      console.log(`  ${i + 1}) ${opt.label}`);
    });

    const choiceRaw = (await rl.question(`\nSelect [1-${options.length}] (default 1): `)).trim();
    const choiceIndex = choiceRaw ? Number.parseInt(choiceRaw, 10) - 1 : 0;
    const selected = options[choiceIndex] ?? options[0];

    if (selected.provider === "api") {
      const apiKey = (await rl.question("API key: ")).trim();
      const baseUrl =
        (await rl.question("Base URL (default https://api.openai.com/v1): ")).trim() ||
        "https://api.openai.com/v1";
      const model =
        (await rl.question("Model (default gpt-4.1-mini): ")).trim() || "gpt-4.1-mini";
      const path = writeGlobalConfig({ version: 1, provider: "api", apiKey, baseUrl, model });
      console.log(`\nSaved global config to ${path}`);
      return;
    }

    if (selected.provider === "ollama") {
      const model =
        (await rl.question("Ollama model (default qwen2.5-coder:7b): ")).trim() ||
        "qwen2.5-coder:7b";
      const path = writeGlobalConfig({ version: 1, provider: "ollama", model });
      console.log(`\nSaved global config to ${path}`);
      return;
    }

    const path = writeGlobalConfig({ version: 1, provider: selected.provider });
    console.log(`\nSaved global config to ${path} (provider=${selected.provider})`);
  } finally {
    rl.close();
  }
}

async function runCheck(
  specPath: string,
  rootDir: string,
  providerKind: ProviderKind | undefined,
  dryRun: boolean,
  projectConfig = findProjectConfig(dirname(specPath))?.config,
): Promise<void> {
  const llm = resolveProvider(providerKind);
  const rl = dryRun ? null : createInterface({ input: process.stdin, output: process.stdout });

  try {
    console.log(`Checking ${specPath} via ${llm.name}...`);
    const result = await checkSpecFile(
      specPath,
      llm,
      async (q) => {
        console.log(`\n[${q.id}] ${q.question}`);
        if (q.suggestion) {
          console.log(`  Suggestion: ${q.suggestion}`);
        }
        return rl ? rl.question("  Answer (Enter to skip): ") : "";
      },
      { save: !dryRun, rootDir, projectConfig },
    );

    if (result.dependencies.length > 0) {
      console.log(
        `Detected dependencies: ${result.dependencies.map((d) => d.specPath).join(", ")}`,
      );
    }

    if (result.questions.length === 0) {
      if (result.lockPath) {
        console.log(`Lock updated: ${result.lockPath}`);
      }
      console.log("No ambiguities found. You can run hohl build.");
      return;
    }

    if (dryRun) {
      console.log(`\nFound ${result.questions.length} question(s):`);
      for (const q of result.questions) {
        console.log(`- [${q.id}] ${q.question}`);
        if (q.suggestion) console.log(`  Suggestion: ${q.suggestion}`);
      }
      return;
    }

    if (result.lockPath) {
      console.log(`\nDecisions saved to ${result.lockPath}`);
    }
  } finally {
    rl?.close();
  }
}

async function runBuild(
  specPath: string,
  targetId: string,
  rootDir: string,
  outDir: string | undefined,
  providerKind: ProviderKind | undefined,
  runTests: boolean,
  projectConfig = findProjectConfig(dirname(specPath))?.config,
): Promise<boolean> {
  const target = getTarget(targetId, projectConfig);
  const llm = resolveProvider(providerKind);

  console.log(`Building ${specPath} -> ${target.label} (${llm.name})...`);
  const result = await buildSpecFile(specPath, target, llm, {
    outDir,
    rootDir,
    runTests,
    projectConfig,
  });

  if (result.dependencies.length > 0) {
    console.log(`Linked:  ${result.dependencies.map((d) => d.specPath).join(", ")}`);
  }
  if (result.dependents.length > 0) {
    console.log(`Used by: ${result.dependents.join(", ")}`);
  }
  if (result.extraPaths.length > 0) {
    console.log(`Extra:   ${result.extraPaths.join(", ")}`);
  }

  if (result.specHashChanged) {
    console.log(
      "Warning: spec changed since the last hohl check; new ambiguities may exist.",
    );
  }

  console.log(`Code:    ${result.codePath}`);
  console.log(`Tests:   ${result.testPath}`);
  if (result.exports.length > 0) {
    console.log(`Exports: ${result.exports.join(", ")}`);
  }
  if (result.summary) {
    console.log(`Summary: ${result.summary}`);
  }

  if (result.testResult) {
    console.log(`\nTests: ${result.testResult.passed ? "PASSED" : "FAILED"}`);
    if (result.testResult.output) {
      console.log(result.testResult.output);
    }
    return result.testResult.passed;
  }

  return true;
}

async function main(): Promise<void> {
  loadEnvFile();

  const [, , rawCommand, rawFileArg, ...rawRest] = process.argv;
  if (!rawCommand || rawCommand === "--help" || rawCommand === "-h") {
    printHelp();
    return;
  }

  if (rawCommand === "doctor") {
    runDoctor();
    return;
  }

  if (rawCommand === "setup") {
    await runSetup();
    return;
  }

  if (rawCommand === "init") {
    const initArgs = [rawFileArg, ...rawRest].filter((arg): arg is string => Boolean(arg));
    const answers = await runInit({
      yes: initArgs.includes("--yes"),
      project: getFlagValue(initArgs, "--project"),
      kind: (getFlagValue(initArgs, "--kind") as "logic" | "frontend" | "fullstack" | undefined),
      framework: getFlagValue(initArgs, "--framework"),
      styling: getFlagValue(initArgs, "--styling"),
    });
    console.log(`Initialized ${answers.project} (${answers.kind}).`);
    console.log(`Specs: ${answers.root}`);
    if (answers.kind !== "logic") {
      console.log("Frontend shell created. Install and run it separately, for example:");
      console.log("  cd frontend && npm install && npm run dev");
    }
    return;
  }

  // Shorthand: `hohl script.hohl [flags]` behaves like `hohl build script.hohl [flags]`.
  const isShorthand = rawCommand.endsWith(".hohl");
  const command = isShorthand ? "build" : rawCommand;
  const fileArg = isShorthand ? rawCommand : rawFileArg;
  const rest = isShorthand
    ? [rawFileArg, ...rawRest].filter((arg): arg is string => Boolean(arg))
    : rawRest;

  if (!fileArg) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const specPath = resolve(process.cwd(), fileArg);
  const specStat = statSync(specPath);
  const projectConfig = findProjectConfig(specStat.isDirectory() ? specPath : dirname(specPath));
  const explicitTarget = getFlagValue(rest, "--target");
  const fallbackTarget = explicitTarget ?? projectConfig?.config.defaultTarget ?? "ts";
  const rootOverride = getFlagValue(rest, "--root");
  const outOverride = getFlagValue(rest, "--out");
  const { rootDir } = resolveProjectPaths(projectConfig, fallbackTarget, {
    root: rootOverride,
    outDir: outOverride,
  });
  const providerKind = parseProviderFlag(getFlagValue(rest, "--provider"));

  const targetFor = (specAbs: string): string =>
    explicitTarget ?? inferTargetId(specAbs, projectConfig?.config, fallbackTarget);
  const outDirFor = (targetId: string): string | undefined =>
    resolveProjectPaths(projectConfig, targetId, {
      root: rootOverride,
      outDir: outOverride,
    }).outDir;

  const listSpecs = (path: string, isDir: boolean): string[] =>
    isDir ? orderSpecsForBuild(discoverSpecFiles(path)) : [path];

  if (command === "check") {
    for (const spec of listSpecs(specPath, specStat.isDirectory())) {
      await runCheck(spec, rootDir, providerKind, rest.includes("--dry-run"), projectConfig?.config);
    }
    return;
  }

  if (command === "build") {
    let passed = true;
    for (const spec of listSpecs(specPath, specStat.isDirectory())) {
      const targetId = targetFor(spec);
      const ok = await runBuild(
        spec,
        targetId,
        rootDir,
        outDirFor(targetId),
        providerKind,
        !rest.includes("--no-test"),
        projectConfig?.config,
      );
      if (!ok) passed = false;
    }
    if (!passed) process.exitCode = 1;
    return;
  }

  if (command === "watch") {
    const watchPath = specPath;
    const isDir = specStat.isDirectory();
    console.log(
      `Watching ${watchPath} (target: ${explicitTarget ?? "auto"}). Press Ctrl+C to stop.`,
    );

    const rebuildSpecs = async (specs: string[]) => {
      for (const spec of orderSpecsForBuild(specs)) {
        const targetId = targetFor(spec);
        await runBuild(
          spec,
          targetId,
          rootDir,
          outDirFor(targetId),
          providerKind,
          true,
          projectConfig?.config,
        );
      }
    };

    const rebuild = async (changedPath: string) => {
      if (isDir && !changedPath.endsWith(".hohl")) return;
      const specs = [isDir ? changedPath : watchPath];
      try {
        const rel = normalizeRelPath(rootDir, specs[0]);
        for (const dependent of findDependents(rootDir, rel, readIndex(rootDir))) {
          specs.push(resolve(rootDir, dependent));
        }
      } catch {
        // Keep watching even if the dependency graph is incomplete.
      }
      await rebuildSpecs(specs);
    };

    await rebuildSpecs(listSpecs(watchPath, isDir));

    let timer: NodeJS.Timeout | null = null;
    let running = false;
    watch(watchPath, { recursive: isDir }, (_event, filename) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        if (running) return;
        running = true;
        try {
          console.log("\n--- Change detected, rebuilding ---");
          const changed = filename ? resolve(watchPath, filename.toString()) : watchPath;
          await rebuild(isDir ? changed : watchPath);
        } catch (error) {
          console.error((error as Error).message);
        } finally {
          running = false;
        }
      }, 300);
    });
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Error: ${(error as Error).message}`);
  process.exitCode = 1;
});
