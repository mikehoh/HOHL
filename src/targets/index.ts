import type { HohlProjectConfig } from "../config.ts";
import { pythonTarget } from "./python.ts";
import { createReactTarget, createVueTarget, createWebTarget } from "./ui.ts";
import { typescriptTarget } from "./ts.ts";
import type { TargetAdapter } from "./types.ts";

export function getTarget(targetId: string, config?: HohlProjectConfig): TargetAdapter {
  const targets: Record<string, TargetAdapter> = {
    ts: typescriptTarget,
    python: pythonTarget,
    vue: createVueTarget(config),
    react: createReactTarget(config),
    web: createWebTarget(config),
  };

  const target = targets[targetId];
  if (!target) {
    const available = Object.keys(targets).join(", ");
    throw new Error(
      `Target "${targetId}" is not implemented yet. Available targets: ${available}.`,
    );
  }
  return target;
}

export function listTargetIds(): string[] {
  return ["ts", "python", "vue", "react", "web"];
}
