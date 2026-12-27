import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type FrontendFramework = "vue" | "react" | "none";
export type FrontendStyling = "tailwind" | "css" | "css-modules";
export type FrontendLanguage = "typescript" | "javascript";
export type BackendFramework = "hono" | "none";

export type TargetProjectConfig = {
  outDir?: string;
};

export type FrontendProjectConfig = {
  framework?: FrontendFramework;
  language?: FrontendLanguage;
  styling?: FrontendStyling;
  bundler?: "vite" | "none";
  outDir?: string;
};

export type BackendProjectConfig = {
  runtime?: "node" | "python";
  framework?: BackendFramework;
  outDir?: string;
};

export type HohlProjectConfig = {
  project?: string;
  root?: string;
  defaultTarget?: string;
  frontend?: FrontendProjectConfig;
  backend?: BackendProjectConfig;
  targets?: Record<string, TargetProjectConfig>;
};

export type LoadedProjectConfig = {
  path: string;
  dir: string;
  config: HohlProjectConfig;
};

export const PROJECT_CONFIG_FILENAME = "hohl.config.json";

const FRONTEND_FRAMEWORKS: FrontendFramework[] = ["vue", "react", "none"];
const FRONTEND_STYLINGS: FrontendStyling[] = ["tailwind", "css", "css-modules"];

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
  const frontendOut = loaded?.config.frontend?.outDir;
  const backendOut = loaded?.config.backend?.outDir;

  let configuredOut = targetOutFromConfig;
  if (!configuredOut && (targetId === "vue" || targetId === "react" || targetId === "web")) {
    configuredOut = frontendOut;
  }
  if (!configuredOut && targetId === "ts") {
    configuredOut = frontendOut ?? backendOut;
  }
  if (!configuredOut && targetId === "python") {
    configuredOut = backendOut;
  }

  const outDir = overrides.outDir
    ? resolve(cwd, overrides.outDir)
    : configuredOut
      ? resolve(loaded?.dir ?? cwd, configuredOut)
      : undefined;

  return { rootDir, outDir };
}

export function normalizeFrontendFramework(value: string | undefined): FrontendFramework {
  if (value && FRONTEND_FRAMEWORKS.includes(value as FrontendFramework)) {
    return value as FrontendFramework;
  }
  return "vue";
}

export function normalizeFrontendStyling(value: string | undefined): FrontendStyling {
  if (value && FRONTEND_STYLINGS.includes(value as FrontendStyling)) {
    return value as FrontendStyling;
  }
  return "css";
}

export function inferTargetId(
  specPath: string,
  config: HohlProjectConfig | undefined,
  fallback: string,
): string {
  const posix = specPath.replaceAll("\\", "/");
  const isUiSpec = /(^|\/)ui(\/|$)/i.test(posix);

  if (isUiSpec && config?.frontend) {
    const framework = config.frontend.framework ?? "vue";
    if (framework === "react") return "react";
    if (framework === "none") return "web";
    return "vue";
  }

  if (fallback === "vue" || fallback === "react" || fallback === "web") {
    if (config?.backend?.runtime === "python" && /(^|\/)api(\/|$)/i.test(posix)) {
      return "python";
    }
    return "ts";
  }

  return fallback;
}

export function formatProjectContext(config: HohlProjectConfig | undefined): string {
  if (!config) {
    return "(no project config; use the selected --target defaults)";
  }

  const lines = [
    `project: ${config.project ?? "(unnamed)"}`,
    `defaultTarget: ${config.defaultTarget ?? "(cli default ts)"}`,
  ];

  if (config.frontend) {
    lines.push(
      "frontend:",
      `  framework: ${config.frontend.framework ?? "vue"}`,
      `  language: ${config.frontend.language ?? "typescript"}`,
      `  styling: ${config.frontend.styling ?? "css"}`,
      `  bundler: ${config.frontend.bundler ?? "vite"}`,
      `  outDir: ${config.frontend.outDir ?? "(target default)"}`,
    );
  }

  if (config.backend) {
    lines.push(
      "backend:",
      `  runtime: ${config.backend.runtime ?? "node"}`,
      `  framework: ${config.backend.framework ?? "none"}`,
      `  outDir: ${config.backend.outDir ?? "(target default)"}`,
    );
  }

  lines.push(
    "HOHL stores intent. Generate ordinary source files for this stack. Do not invent a different framework or styling system.",
  );
  return lines.join("\n");
}
