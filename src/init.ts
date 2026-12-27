import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import {
  PROJECT_CONFIG_FILENAME,
  normalizeFrontendFramework,
  normalizeFrontendStyling,
} from "./config.ts";
import type {
  FrontendFramework,
  FrontendStyling,
  HohlProjectConfig,
} from "./config.ts";

export type InitAnswers = {
  project: string;
  kind: "logic" | "frontend" | "fullstack";
  framework: FrontendFramework;
  styling: FrontendStyling;
  root: string;
  frontendOutDir: string;
  backendOutDir: string;
};

export type InitOptions = {
  cwd?: string;
  yes?: boolean;
  project?: string;
  kind?: InitAnswers["kind"];
  framework?: string;
  styling?: string;
};

function writeIfMissing(path: string, content: string): void {
  if (!existsSync(path)) {
    writeFileSync(path, content, "utf8");
  }
}

function designSystemSpec(): string {
  return [
    "Design system for this application.",
    "Keep the look consistent. Components should reuse these tokens instead of inventing new values.",
    "",
    "Style: clean, compact, modern.",
    "Colors:",
    "  primary: #2563EB",
    "  background: #F8FAFC",
    "  surface: #FFFFFF",
    "  text: #1E293B",
    "  muted: #64748B",
    "  border: #E5E7EB",
    "  danger: #DC2626",
    "  success: #16A34A",
    "Spacing: 4px scale (4, 8, 12, 16, 24, 32).",
    "Radius: cards 12px, buttons and inputs 8px.",
    "Typography: system UI font, body 14-16px, headings semibold.",
    "",
  ].join("\n");
}

function appSpec(project: string, kind: InitAnswers["kind"]): string {
  return [
    `Application: ${project}`,
    `Kind: ${kind}`,
    "Describe the product in free form: who it is for, the main screens, and the core rules.",
    "Keep implementation details out of this file. Point to entities, features, and UI specs as they appear.",
    "",
  ].join("\n");
}

export function scaffoldProject(cwd: string, answers: InitAnswers): string[] {
  const created: string[] = [];
  const rootDir = resolve(cwd, answers.root);
  const folders = ["design", "entities", "features", "ui", "api"];

  mkdirSync(rootDir, { recursive: true });
  for (const folder of folders) {
    mkdirSync(resolve(rootDir, folder), { recursive: true });
  }

  const config: HohlProjectConfig = {
    project: answers.project,
    root: answers.root,
    defaultTarget:
      answers.kind === "logic"
        ? "ts"
        : answers.framework === "react"
          ? "react"
          : answers.framework === "none"
            ? "web"
            : "vue",
    frontend:
      answers.kind === "logic"
        ? undefined
        : {
            framework: answers.framework,
            language: "typescript",
            styling: answers.styling,
            bundler: "vite",
            outDir: answers.frontendOutDir,
          },
    backend:
      answers.kind === "fullstack"
        ? { runtime: "node", framework: "hono", outDir: answers.backendOutDir }
        : undefined,
    targets: {
      ts: {
        outDir: answers.kind === "logic" ? "./build/ts" : answers.frontendOutDir,
      },
      vue: { outDir: answers.frontendOutDir },
      react: { outDir: answers.frontendOutDir },
      web: { outDir: answers.frontendOutDir },
      python: { outDir: answers.kind === "logic" ? "./build/python" : answers.backendOutDir },
    },
  };

  const configPath = resolve(cwd, PROJECT_CONFIG_FILENAME);
  writeIfMissing(configPath, JSON.stringify(config, null, 2) + "\n");
  created.push(configPath);

  const files: Array<[string, string]> = [
    [resolve(rootDir, "app.hohl"), appSpec(answers.project, answers.kind)],
    [resolve(rootDir, "design", "design_system.hohl"), designSystemSpec()],
  ];
  for (const [path, content] of files) {
    writeIfMissing(path, content);
    created.push(path);
  }

  if (answers.kind !== "logic") {
    const frontendDir = frontendRootFromOutDir(cwd, answers.frontendOutDir);
    mkdirSync(resolve(cwd, answers.frontendOutDir), { recursive: true });
    created.push(...writeFrontendShell(frontendDir, answers));
  }

  if (answers.kind === "fullstack") {
    mkdirSync(resolve(cwd, answers.backendOutDir), { recursive: true });
  }

  return created;
}

function frontendRootFromOutDir(cwd: string, frontendOutDir: string): string {
  const first = frontendOutDir.replace(/^\.\//, "").split("/").filter(Boolean)[0];
  return resolve(cwd, first || "frontend");
}

function writeFrontendShell(frontendDir: string, answers: InitAnswers): string[] {
  const created: string[] = [];
  const srcDir = resolve(frontendDir, "src");
  mkdirSync(srcDir, { recursive: true });

  const pkg = {
    name: `${answers.project}-frontend`,
    private: true,
    type: "module",
    scripts: {
      dev: "vite",
      build: "vite build",
      preview: "vite preview",
    },
    dependencies:
      answers.framework === "react"
        ? { react: "^19.0.0", "react-dom": "^19.0.0" }
        : answers.framework === "vue"
          ? { vue: "^3.5.0" }
          : {},
    devDependencies: {
      vite: "^6.0.0",
      typescript: "^5.7.0",
      ...(answers.framework === "vue" ? { "@vitejs/plugin-vue": "^5.2.0" } : {}),
      ...(answers.framework === "react" ? { "@vitejs/plugin-react": "^4.3.0" } : {}),
    },
  };

  const files: Array<[string, string]> = [
    [resolve(frontendDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n"],
    [
      resolve(frontendDir, "index.html"),
      [
        "<!doctype html>",
        '<html lang="en">',
        "  <head>",
        '    <meta charset="UTF-8" />',
        '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        `    <title>${answers.project}</title>`,
        "  </head>",
        "  <body>",
        '    <div id="app"></div>',
        '    <script type="module" src="/src/main.ts"></script>',
        "  </body>",
        "</html>",
        "",
      ].join("\n"),
    ],
    [
      resolve(frontendDir, "vite.config.ts"),
      answers.framework === "vue"
        ? 'import { defineConfig } from "vite";\nimport vue from "@vitejs/plugin-vue";\n\nexport default defineConfig({ plugins: [vue()] });\n'
        : answers.framework === "react"
          ? 'import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()] });\n'
          : 'import { defineConfig } from "vite";\n\nexport default defineConfig({});\n',
    ],
    [
      resolve(srcDir, "style.css"),
      ":root { font-family: ui-sans-serif, system-ui, sans-serif; }\nbody { margin: 0; background: #f8fafc; color: #1e293b; }\n",
    ],
  ];

  if (answers.framework === "vue") {
    files.push(
      [
        resolve(srcDir, "main.ts"),
        'import { createApp } from "vue";\nimport App from "./App.vue";\nimport "./style.css";\n\ncreateApp(App).mount("#app");\n',
      ],
      [
        resolve(srcDir, "App.vue"),
        `<script setup lang="ts">\n</script>\n\n<template>\n  <main class="shell">\n    <h1>${answers.project}</h1>\n    <p>Specs live in ${answers.root}. Build UI specs with hohl, then mount the generated components here.</p>\n  </main>\n</template>\n`,
      ],
    );
  } else if (answers.framework === "react") {
    files.push(
      [
        resolve(srcDir, "main.ts"),
        'import { createRoot } from "react-dom/client";\nimport { App } from "./App.tsx";\nimport "./style.css";\n\ncreateRoot(document.getElementById("app")!).render(<App />);\n',
      ],
      [
        resolve(srcDir, "App.tsx"),
        `export function App() {\n  return (\n    <main>\n      <h1>${answers.project}</h1>\n      <p>Specs live in ${answers.root}. Build UI specs with hohl, then mount the generated components here.</p>\n    </main>\n  );\n}\n`,
      ],
    );
  } else {
    files.push([
      resolve(srcDir, "main.ts"),
      `import "./style.css";\n\nconst app = document.getElementById("app");\nif (app) {\n  app.innerHTML = "<main><h1>${answers.project}</h1><p>Build UI specs with hohl, then render them here.</p></main>";\n}\n`,
    ]);
  }

  for (const [path, content] of files) {
    writeIfMissing(path, content);
    created.push(path);
  }
  return created;
}

async function ask(rl: ReturnType<typeof createInterface>, question: string, fallback: string): Promise<string> {
  const answer = (await rl.question(`${question} [${fallback}]: `)).trim();
  return answer || fallback;
}

export async function runInit(options: InitOptions = {}): Promise<InitAnswers> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const defaults: InitAnswers = {
    project: options.project ?? "my-app",
    kind: options.kind ?? "frontend",
    framework: normalizeFrontendFramework(options.framework),
    styling: normalizeFrontendStyling(options.styling),
    root: "./hohl",
    frontendOutDir: "./frontend/src/generated",
    backendOutDir: "./backend/src/generated",
  };

  if (options.yes || !process.stdin.isTTY) {
    scaffoldProject(cwd, defaults);
    return defaults;
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("Create a HOHL project scaffold.\n");
    const project = await ask(rl, "Project name", defaults.project);
    const kindRaw = await ask(rl, "Project kind (logic|frontend|fullstack)", defaults.kind);
    const kind: InitAnswers["kind"] =
      kindRaw === "logic" || kindRaw === "fullstack" ? kindRaw : "frontend";
    const framework = normalizeFrontendFramework(
      kind === "logic" ? "none" : await ask(rl, "Frontend framework (vue|react|none)", defaults.framework),
    );
    const styling = normalizeFrontendStyling(
      kind === "logic" ? "css" : await ask(rl, "Styling (tailwind|css|css-modules)", defaults.styling),
    );
    const root = await ask(rl, "Specs directory", defaults.root);
    const frontendOutDir =
      kind === "logic" ? defaults.frontendOutDir : await ask(rl, "Frontend outDir", defaults.frontendOutDir);
    const backendOutDir =
      kind === "fullstack" ? await ask(rl, "Backend outDir", defaults.backendOutDir) : defaults.backendOutDir;

    const answers: InitAnswers = {
      project,
      kind,
      framework,
      styling,
      root,
      frontendOutDir,
      backendOutDir,
    };
    scaffoldProject(cwd, answers);
    return answers;
  } finally {
    rl.close();
  }
}
