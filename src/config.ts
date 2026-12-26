import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type TargetProjectConfig = {
  outDir?: string;
};

export type HohlProjectConfig = {
  root?: string;
  defaultTarget?: string;
  targets?: Record<string, TargetProjectConfig>;
};

export type LoadedProjectConfig = {
  path: string;
  dir: string;
  config: HohlProjectConfig;
};

export const PROJECT_CONFIG_FILENAME = "hohl.config.json";

/**
 * Walk upward from startDir looking for hohl.config.json.
 */
export function findProjectConfig(startDir: string): LoadedProjectConfig | null {
  let current = resolve(startDir);

  while (true) {
    const candidate = resolve(current, PROJECT_CONFIG_FILENAME);
    if (existsSync(candidate)) {
      const raw = readFileSync(candidate, "utf8");
      const parsed = JSON.parse(raw) as HohlProjectConfig;
      return {
        path: candidate,
        dir: current,
        config: parsed && typeof parsed === "object" ? parsed : {},
      };
    }

    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

export function resolveProjectPaths(
  loaded: LoadedProjectConfig | null,
  targetId: string,
  overrides: { root?: string; outDir?: string; cwd?: string } = {},
): { rootDir: string; outDir: string | undefined } {
  const cwd = resolve(overrides.cwd ?? process.cwd());

  const rootDir = overrides.root
    ? resolve(cwd, overrides.root)
    : loaded?.config.root
      ? resolve(loaded.dir, loaded.config.root)
      : cwd;

  const targetOutFromConfig = loaded?.config.targets?.[targetId]?.outDir;
  const outDir = overrides.outDir
    ? resolve(cwd, overrides.outDir)
    : targetOutFromConfig
      ? resolve(loaded.dir, targetOutFromConfig)
      : undefined;

  return { rootDir, outDir };
}
