import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { HohlProjectConfig } from "../config.ts";
import type { TargetAdapter, TestRunResult } from "./types.ts";

const execFileAsync = promisify(execFile);

async function runNodeTests(outputDir: string, testFileName: string): Promise<TestRunResult> {
  const testPath = resolve(outputDir, testFileName);
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ["--experimental-strip-types", "--test", testPath],
      { cwd: outputDir },
    );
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
}

function stylingHint(config: HohlProjectConfig | undefined): string {
  const styling = config?.frontend?.styling ?? "css";
  if (styling === "tailwind") {
    return "Use Tailwind utility classes that follow the design tokens. Do not invent one-off colors or radii when a token exists.";
  }
  if (styling === "css-modules") {
    return "Use CSS modules for component styles. Map design tokens to CSS variables or module classes.";
  }
  return "Use plain CSS. Prefer CSS variables that match design tokens from design_system.hohl.";
}

function uiInstructions(
  framework: "vue" | "react" | "none",
  config: HohlProjectConfig | undefined,
): string {
  const language = config?.frontend?.language ?? "typescript";
  const common = [
    `Generate a working frontend implementation in ${language}.`,
    stylingHint(config),
    "HOHL specs describe intent, not CSS syntax. Translate free-form visual notes into the configured styling system.",
    "If a design_system contract or tokens are provided, reuse those tokens instead of inventing new values.",
    "Keep component contracts stable: props/inputs, events, and states listed in the spec or referenced contracts must remain available.",
    "If the spec is domain logic without UI, emit a TypeScript module instead of a view component.",
    "You MAY return extra files in `files` (path relative to the target outDir) when one spec needs a component plus a helper or stylesheet.",
    "Write tests with node:test. For UI files, tests may read the generated source and assert the public contract (props, events, visible states) and any extracted logic.",
    "Do not start Vite or install packages. Only write source files.",
  ];

  if (framework === "vue") {
    return [
      "Generate Vue 3 Single File Components with <script setup lang=\"ts\">.",
      "Use defineProps and defineEmits for the public contract.",
      ...common,
    ].join("\n");
  }

  if (framework === "react") {
    return [
      "Generate React function components in TypeScript.",
      "Export a typed props object and callback props for events.",
      ...common,
    ].join("\n");
  }

  return [
    "Generate framework-free HTML, CSS, and JavaScript/TypeScript modules.",
    "Keep DOM updates explicit and testable.",
    ...common,
  ].join("\n");
}

function uiTarget(
  id: "vue" | "react" | "web",
  label: string,
  framework: "vue" | "react" | "none",
  config?: HohlProjectConfig,
): TargetAdapter {
  return {
    id,
    label,
    systemInstructions: uiInstructions(framework, config),
    getFileNames(baseName: string) {
      if (framework === "vue") {
        return { codeFileName: `${baseName}.vue`, testFileName: `${baseName}.test.ts` };
      }
      if (framework === "react") {
        return { codeFileName: `${baseName}.tsx`, testFileName: `${baseName}.test.ts` };
      }
      return { codeFileName: `${baseName}.ts`, testFileName: `${baseName}.test.ts` };
    },
    runTests: runNodeTests,
  };
}

export function createVueTarget(config?: HohlProjectConfig): TargetAdapter {
  return uiTarget("vue", "Vue 3 + TypeScript", "vue", config);
}

export function createReactTarget(config?: HohlProjectConfig): TargetAdapter {
  return uiTarget("react", "React + TypeScript", "react", config);
}

export function createWebTarget(config?: HohlProjectConfig): TargetAdapter {
  return uiTarget("web", "HTML/CSS/JS (no framework)", "none", config);
}
