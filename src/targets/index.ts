import { pythonTarget } from "./python.ts";
import { typescriptTarget } from "./ts.ts";
import type { TargetAdapter } from "./types.ts";

const TARGETS: Record<string, TargetAdapter> = {
  ts: typescriptTarget,
  python: pythonTarget,
};

export function getTarget(targetId: string): TargetAdapter {
  const target = TARGETS[targetId];
  if (!target) {
    const available = Object.keys(TARGETS).join(", ");
    throw new Error(
      `Target "${targetId}" is not implemented yet. Available targets: ${available}.`,
    );
  }
  return target;
}

export function listTargetIds(): string[] {
  return Object.keys(TARGETS);
}
