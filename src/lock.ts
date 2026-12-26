import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export type Decision = {
  id: string;
  question: string;
  answer: string;
};

export type HohlLock = {
  version: 1;
  specHash: string;
  decisions: Decision[];
  updatedAt: string;
};

export function lockPathFor(specPath: string): string {
  return `${specPath}.lock.json`;
}

export function hashText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
}

export function readLock(specPath: string): HohlLock | null {
  const path = lockPathFor(specPath);
  if (!existsSync(path)) return null;

  const raw = readFileSync(path, "utf8");
  const parsed = JSON.parse(raw) as Partial<HohlLock>;
  return {
    version: 1,
    specHash: typeof parsed.specHash === "string" ? parsed.specHash : "",
    decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
  };
}

export function writeLock(specPath: string, specContent: string, decisions: Decision[]): string {
  const path = lockPathFor(specPath);
  const lock: HohlLock = {
    version: 1,
    specHash: hashText(specContent),
    decisions,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(path, JSON.stringify(lock, null, 2) + "\n", "utf8");
  return path;
}
