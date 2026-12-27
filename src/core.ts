import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, relative, resolve, sep } from "node:path";
import { formatProjectContext } from "./config.ts";
import type { HohlProjectConfig } from "./config.ts";
import {
  attachImplicitDependencies,
  discoverSpecFiles,
  findDependents,
  normalizeRelPath,
  readIndex,
  resolveDependencies,
  upsertIndexEntry,
} from "./index.ts";
import type { AmbiguousSymbol, ResolvedDependency } from "./index.ts";
import { extractJson } from "./llm.ts";
import type { LLMProvider } from "./llm.ts";
import { hashText, readLock, writeLock } from "./lock.ts";
import type { Decision } from "./lock.ts";
import type { TargetAdapter, TestRunResult } from "./targets/types.ts";

export type AmbiguityQuestion = {
  id: string;
  question: string;
  suggestion?: string;
};

type CheckPayload = {
  questions: AmbiguityQuestion[];
};

type BuildPayload = {
  code: string;
  tests: string;
  summary?: string;
  exports?: string[];
  contract?: string;
  kind?: string;
  files?: Array<{ path?: string; content?: string }>;
};

function resolveSafeOutPath(baseOutDir: string, relativePath: string): string {
  const cleaned = relativePath.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.split("/").includes("..")) {
    throw new Error(`Refusing to write unsafe generated path: ${relativePath}`);
  }
  return resolve(baseOutDir, cleaned);
}

export function getSpecBaseName(specPath: string): string {
  const name = basename(specPath);
  const ext = extname(name);
  return ext ? name.slice(0, -ext.length) : name;
}

export function formatDecisions(decisions: Decision[]): string {
  if (decisions.length === 0) return "(no locked decisions yet)";
  return decisions.map((d) => `- [${d.id}] ${d.question}\n  Answer: ${d.answer}`).join("\n");
}

function toPosixRelativeImport(fromFileAbs: string, toFileAbs: string): string {
  const rel = relative(dirname(fromFileAbs), toFileAbs).split(sep).join("/");
  return rel.startsWith(".") ? rel : `./${rel}`;
}

export function formatDependenciesForPrompt(
  dependencies: ResolvedDependency[],
  options?: {
    currentCodePath?: string;
    baseOutDir?: string;
    target?: TargetAdapter;
  },
): string {
  if (dependencies.length === 0) return "(none detected)";

  return dependencies
    .map((dep) => {
      let importPath = "";
      if (options?.currentCodePath && dep.codePath) {
        importPath =
          options.target?.formatImportHint && options.baseOutDir
            ? options.target.formatImportHint(
                options.baseOutDir,
                options.currentCodePath,
                dep.codePath,
              )
            : toPosixRelativeImport(options.currentCodePath, dep.codePath);
      }
      const importHint = importPath ? `\n  Import path: ${importPath}` : "";
      const exportsList =
        dep.exports.length > 0 ? `\n  Exports: ${dep.exports.join(", ")}` : "";
      const contractBlock = dep.contract ? `\n  Contract:\n${dep.contract}` : "\n  Contract: (not built yet)";
      return `- ${dep.specPath} (matched by ${dep.matchedBy.join(", ")})${importHint}${exportsList}${contractBlock}`;
    })
    .join("\n");
}

function buildAmbiguityQuestionsFromSymbols(ambiguousSymbols: AmbiguousSymbol[]): AmbiguityQuestion[] {
  return ambiguousSymbols.map((item) => ({
    id: `dep_${item.symbol}`,
    question: `Symbol "${item.symbol}" is exported by multiple files (${item.candidates.join(", ")}). Which one should be used?`,
    suggestion: item.candidates[0],
  }));
}

export async function analyzeAmbiguities(
  specContent: string,
  existingDecisions: Decision[],
  llm: LLMProvider,
  dependencies: ResolvedDependency[] = [],
  projectConfig?: HohlProjectConfig,
): Promise<AmbiguityQuestion[]> {
  const raw = await llm.complete([
    {
      role: "system",
      content: [
        "You are a strict reviewer of free-form program specifications (living pseudocode).",
        "Do NOT write implementation code. Identify only genuine ambiguities, missing edge cases, and hidden assumptions not already answered in the locked decisions.",
        "Check every action and side effect mentioned in the spec (e.g. notifications, logging, persistence, I/O): if it is unclear how to represent it (return flag, callback, console output, etc.), ask.",
        "If the spec involves large numbers, dates, or time zones, clarify practical limits and precision.",
        "For UI specs, also ask about empty/error/loading states, mobile layout, and unclear interactions.",
        "If a design system is referenced, ask when a visual rule is missing and would otherwise be invented.",
        "If the specification is already clear enough, return an empty array.",
        'Return strictly JSON: {"questions":[{"id":"q1","question":"...","suggestion":"..."}]}',
        "Write every question and suggestion in the same human language used by the specification itself.",
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        "=== SPECIFICATION ===",
        specContent.trim(),
        "",
        "=== PROJECT STACK ===",
        formatProjectContext(projectConfig),
        "",
        "=== REFERENCED CONTRACTS ===",
        formatDependenciesForPrompt(dependencies),
        "",
        "=== LOCKED DECISIONS ===",
        formatDecisions(existingDecisions),
      ].join("\n"),
    },
  ]);

  const parsed = extractJson<CheckPayload>(raw);
  if (!Array.isArray(parsed.questions)) {
    throw new Error("LLM returned an invalid check payload (expected a questions array).");
  }

  return parsed.questions.filter(
    (q) => q && typeof q.id === "string" && typeof q.question === "string" && q.question.trim(),
  );
}

export async function checkSpecFile(
  specPath: string,
  llm: LLMProvider,
  askUser: (question: AmbiguityQuestion) => Promise<string>,
  options: { save?: boolean; rootDir?: string; projectConfig?: HohlProjectConfig } = {},
): Promise<{
  questions: AmbiguityQuestion[];
  savedDecisions: Decision[];
  lockPath: string | null;
  dependencies: ResolvedDependency[];
}> {
  const rootDir = resolve(options.rootDir ?? dirname(specPath));
  const specContent = readFileSync(specPath, "utf8");
  const existingLock = readLock(specPath);
  const existingDecisions = existingLock?.decisions ?? [];

  const allSpecs = discoverSpecFiles(rootDir);
  const index = readIndex(rootDir);
  const resolved = resolveDependencies(
    specPath,
    specContent,
    rootDir,
    allSpecs,
    index,
  );
  const dependencies = attachImplicitDependencies(
    specPath,
    rootDir,
    allSpecs,
    index,
    resolved.dependencies,
  );
  const { ambiguousSymbols } = resolved;

  const symbolQuestions = buildAmbiguityQuestionsFromSymbols(ambiguousSymbols).filter(
    (q) => !existingDecisions.some((d) => d.id === q.id),
  );
  const llmQuestions = await analyzeAmbiguities(
    specContent,
    existingDecisions,
    llm,
    dependencies,
    options.projectConfig,
  );
  const questions = [...symbolQuestions, ...llmQuestions];

  if (questions.length === 0) {
    const specHash = hashText(specContent);
    if (options.save !== false && existingLock && existingLock.specHash !== specHash) {
      const lockPath = writeLock(specPath, specContent, existingDecisions);
      return { questions: [], savedDecisions: existingDecisions, lockPath, dependencies };
    }
    return { questions: [], savedDecisions: existingDecisions, lockPath: null, dependencies };
  }

  if (options.save === false) {
    return { questions, savedDecisions: existingDecisions, lockPath: null, dependencies };
  }

  const nextDecisions: Decision[] = [...existingDecisions];
  for (const q of questions) {
    const answer = (await askUser(q)).trim();
    if (!answer) continue;

    const existingIndex = nextDecisions.findIndex((d) => d.id === q.id);
    const record: Decision = { id: q.id, question: q.question, answer };
    if (existingIndex >= 0) {
      nextDecisions[existingIndex] = record;
    } else {
      nextDecisions.push(record);
    }
  }

  const lockPath = writeLock(specPath, specContent, nextDecisions);
  return { questions, savedDecisions: nextDecisions, lockPath, dependencies };
}

export async function buildSpecFile(
  specPath: string,
  target: TargetAdapter,
  llm: LLMProvider,
  options: {
    outDir?: string;
    rootDir?: string;
    runTests?: boolean;
    updateIndex?: boolean;
    projectConfig?: HohlProjectConfig;
  } = {},
): Promise<{
  codePath: string;
  testPath: string;
  extraPaths: string[];
  summary: string;
  exports: string[];
  contract: string;
  dependencies: ResolvedDependency[];
  dependents: string[];
  specHashChanged: boolean;
  testResult: TestRunResult | null;
}> {
  const absSpecPath = resolve(specPath);
  const rootDir = resolve(options.rootDir ?? dirname(absSpecPath));
  const specContent = readFileSync(absSpecPath, "utf8");
  const specHash = hashText(specContent);
  const lock = readLock(absSpecPath);
  const decisions = lock?.decisions ?? [];
  const specHashChanged = Boolean(lock && lock.specHash && lock.specHash !== specHash);

  const relSpecPath = normalizeRelPath(rootDir, absSpecPath);
  const relDir = dirname(relSpecPath) === "." ? "" : dirname(relSpecPath);
  const baseName = getSpecBaseName(absSpecPath);
  const { codeFileName, testFileName } = target.getFileNames(baseName);

  const baseOutDir = resolve(options.outDir ?? resolve(rootDir, "build", target.id));
  const moduleOutDir = relDir ? resolve(baseOutDir, relDir) : baseOutDir;
  const codePath = resolve(moduleOutDir, codeFileName);
  const testPath = resolve(moduleOutDir, testFileName);

  const allSpecs = discoverSpecFiles(rootDir);
  const index = readIndex(rootDir);
  const resolved = resolveDependencies(
    absSpecPath,
    specContent,
    rootDir,
    allSpecs,
    index,
    target.id,
  );
  const dependencies = attachImplicitDependencies(
    absSpecPath,
    rootDir,
    allSpecs,
    index,
    resolved.dependencies,
    target.id,
  );

  const raw = await llm.complete([
    {
      role: "system",
      content: [
        `You are a compiler turning free-form specifications into ${target.label}.`,
        target.systemInstructions,
        `Implementation file name: "${codeFileName}". Test file name: "${testFileName}" (in the same directory).`,
        "Implement EVERY step and action described in the specification — do not silently skip actions such as notifications or output.",
        "Before answering, double-check that every symbol imported by `tests` is exported by `code`, there are no self-imports in `code`, and there are no unintended side effects on module import.",
        "Tests must explicitly verify every rule from the specification and every locked decision.",
        "Also return `exports` (array of exported symbol names) and `contract` (concise public signatures, including UI props/events/states when relevant) so other modules can reuse this module without reading its full code.",
        "Optional `kind` can be logic, entity, ui, design, api, or feature.",
        "Optional `files` is an array of {path, content} for extra artifacts. Paths are relative to the target output directory and must not contain '..'.",
        "Write `summary` in the same human language used by the specification itself.",
        'Return strictly JSON: {"summary":"...","kind":"...","exports":["..."],"contract":"...","code":"...","tests":"...","files":[{"path":"...","content":"..."}]}',
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        "=== SPECIFICATION ===",
        specContent.trim(),
        "",
        "=== PROJECT STACK ===",
        formatProjectContext(options.projectConfig),
        "",
        "=== REFERENCED CONTRACTS ===",
        formatDependenciesForPrompt(dependencies, {
          currentCodePath: codePath,
          baseOutDir,
          target,
        }),
        "",
        "=== LOCKED DECISIONS ===",
        formatDecisions(decisions),
      ].join("\n"),
    },
  ]);

  const parsed = extractJson<BuildPayload>(raw);
  if (typeof parsed.code !== "string" || typeof parsed.tests !== "string") {
    throw new Error("LLM returned an invalid build payload (expected string fields code and tests).");
  }

  mkdirSync(moduleOutDir, { recursive: true });
  target.prepareOutputDir?.(baseOutDir, moduleOutDir);
  writeFileSync(codePath, parsed.code.trimEnd() + "\n", "utf8");
  writeFileSync(testPath, parsed.tests.trimEnd() + "\n", "utf8");

  const extraPaths: string[] = [];
  if (Array.isArray(parsed.files)) {
    for (const file of parsed.files) {
      if (!file || typeof file.path !== "string" || typeof file.content !== "string") continue;
      const extraPath = resolveSafeOutPath(baseOutDir, file.path);
      mkdirSync(dirname(extraPath), { recursive: true });
      writeFileSync(extraPath, file.content.trimEnd() + "\n", "utf8");
      extraPaths.push(extraPath);
    }
  }

  const exportsList = Array.isArray(parsed.exports)
    ? parsed.exports.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const contract = typeof parsed.contract === "string" ? parsed.contract.trim() : "";
  const kind = typeof parsed.kind === "string" ? parsed.kind.trim() : "";

  if (options.updateIndex !== false) {
    const existingEntry = index.entries[relSpecPath];
    upsertIndexEntry(rootDir, {
      specPath: relSpecPath,
      specHash,
      exports: exportsList,
      contract,
      kind: kind || existingEntry?.kind,
      artifacts: [codePath, testPath, ...extraPaths],
      dependsOn: dependencies.map((dep) => dep.specPath),
      targets: {
        ...(existingEntry?.targets ?? {}),
        [target.id]: { codePath, testPath },
      },
      updatedAt: new Date().toISOString(),
    });
  }

  const testResult =
    options.runTests === false
      ? null
      : await target.runTests(moduleOutDir, testFileName, baseOutDir);

  const dependents =
    options.updateIndex === false ? [] : findDependents(rootDir, relSpecPath, readIndex(rootDir));

  return {
    codePath,
    testPath,
    extraPaths,
    summary: typeof parsed.summary === "string" ? parsed.summary : "",
    exports: exportsList,
    contract,
    dependencies,
    dependents,
    specHashChanged,
    testResult,
  };
}
