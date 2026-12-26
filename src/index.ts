import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative, resolve, sep } from "node:path";

export type IndexedTargetOutput = {
  codePath: string;
  testPath: string;
};

export type IndexEntry = {
  specPath: string; // normalized POSIX relative path from rootDir
  specHash: string;
  exports: string[];
  contract: string;
  targets: Record<string, IndexedTargetOutput>;
  updatedAt: string;
};

export type HohlIndex = {
  version: 1;
  entries: Record<string, IndexEntry>;
};

export type AmbiguousSymbol = {
  symbol: string;
  candidates: string[]; // normalized relative spec paths
};

export type ResolvedDependency = {
  specPath: string;
  matchedBy: string[]; // e.g. ["path:medicine.hohl", "symbol:isInStock"]
  exports: string[];
  contract: string;
  codePath?: string;
};

export type DependencyResolution = {
  dependencies: ResolvedDependency[];
  ambiguousSymbols: AmbiguousSymbol[];
};

const IGNORED_DIRS = new Set(["node_modules", ".git", "build", "dist", ".serena"]);

export function indexFilePath(rootDir: string): string {
  return resolve(rootDir, ".hohl-index.json");
}

export function normalizeRelPath(rootDir: string, absPath: string): string {
  return relative(rootDir, absPath).split(sep).join("/");
}

export function readIndex(rootDir: string): HohlIndex {
  const path = indexFilePath(rootDir);
  if (!existsSync(path)) {
    return { version: 1, entries: {} };
  }
  const raw = readFileSync(path, "utf8");
  const parsed = JSON.parse(raw) as Partial<HohlIndex>;
  return {
    version: 1,
    entries: parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {},
  };
}

export function writeIndex(rootDir: string, index: HohlIndex): string {
  const path = indexFilePath(rootDir);
  writeFileSync(path, JSON.stringify(index, null, 2) + "\n", "utf8");
  return path;
}

export function upsertIndexEntry(rootDir: string, entry: IndexEntry): string {
  const index = readIndex(rootDir);
  index.entries[entry.specPath] = entry;
  return writeIndex(rootDir, index);
}

export function discoverSpecFiles(rootDir: string): string[] {
  const results: string[] = [];

  function walk(dir: string): void {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".hohl")) {
        results.push(resolve(fullPath));
      }
    }
  }

  walk(resolve(rootDir));
  results.sort();
  return results;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholeToken(text: string, token: string): boolean {
  if (!token) return false;
  const pattern = new RegExp(`(?<![A-Za-z0-9_./-])${escapeRegExp(token)}(?![A-Za-z0-9_./-])`, "i");
  return pattern.test(text);
}

function containsIdentifier(text: string, symbol: string): boolean {
  if (!symbol || symbol.length < 2) return false;
  const pattern = new RegExp(`(?<![A-Za-z0-9_$])${escapeRegExp(symbol)}(?![A-Za-z0-9_$])`);
  return pattern.test(text);
}

function stripExt(filePath: string): string {
  const ext = extname(filePath);
  return ext ? filePath.slice(0, -ext.length) : filePath;
}

/**
 * Non-strict local dependency resolution (zero LLM calls).
 *
 * 1. Matches mentions of any other `.hohl` file path or filename inside specContent.
 * 2. Matches mentions of exported symbols stored in `.hohl-index.json`.
 */
export function resolveDependencies(
  currentSpecAbsPath: string,
  specContent: string,
  rootDir: string,
  allSpecAbsPaths: string[],
  index: HohlIndex,
  targetId?: string,
): DependencyResolution {
  const currentRel = normalizeRelPath(rootDir, resolve(currentSpecAbsPath));
  const matched = new Map<string, Set<string>>();

  const addMatch = (relPath: string, reason: string) => {
    let reasons = matched.get(relPath);
    if (!reasons) {
      reasons = new Set<string>();
      matched.set(relPath, reasons);
    }
    reasons.add(reason);
  };

  // Step 1: Match mentioned file paths or filenames (e.g. "medicine.hohl", "models/medicine.hohl").
  for (const absPath of allSpecAbsPaths) {
    const relPath = normalizeRelPath(rootDir, absPath);
    if (relPath === currentRel) continue;

    const fileName = basename(relPath);
    const relNoExt = stripExt(relPath);
    const candidates = [relPath, fileName, relNoExt];

    for (const token of candidates) {
      if (containsWholeToken(specContent, token)) {
        addMatch(relPath, `path:${token}`);
        break;
      }
    }
  }

  // Step 2: Match exported symbols from the local contract index.
  const symbolOwners = new Map<string, string[]>();
  for (const [relPath, entry] of Object.entries(index.entries)) {
    if (relPath === currentRel) continue;
    for (const symbol of entry.exports) {
      const owners = symbolOwners.get(symbol) ?? [];
      owners.push(relPath);
      symbolOwners.set(symbol, owners);
    }
  }

  const ambiguousSymbols: AmbiguousSymbol[] = [];
  for (const [symbol, owners] of symbolOwners.entries()) {
    if (!containsIdentifier(specContent, symbol)) continue;

    if (owners.length === 1) {
      addMatch(owners[0], `symbol:${symbol}`);
    } else {
      const matchedOwners = owners.filter((owner) => matched.has(owner));
      if (matchedOwners.length === 1) {
        addMatch(matchedOwners[0], `symbol:${symbol}`);
      } else {
        ambiguousSymbols.push({ symbol, candidates: matchedOwners.length > 0 ? matchedOwners : owners });
      }
    }
  }

  const dependencies: ResolvedDependency[] = [];
  for (const [relPath, reasons] of matched.entries()) {
    const entry = index.entries[relPath];
    dependencies.push({
      specPath: relPath,
      matchedBy: Array.from(reasons),
      exports: entry?.exports ?? [],
      contract: entry?.contract ?? "",
      codePath: targetId ? entry?.targets?.[targetId]?.codePath : undefined,
    });
  }

  dependencies.sort((a, b) => a.specPath.localeCompare(b.specPath));
  ambiguousSymbols.sort((a, b) => a.symbol.localeCompare(b.symbol));

  return { dependencies, ambiguousSymbols };
}
