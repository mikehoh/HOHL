import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { OpenAICompatibleProvider } from "./llm.ts";
import type { ChatMessage, LLMProvider } from "./llm.ts";

export type ProviderKind = "auto" | "api" | "claude" | "codex" | "gemini" | "agy" | "ollama";

export type HohlGlobalConfig = {
  version: 1;
  provider: ProviderKind;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
};

export type DetectedAgent = {
  id: "claude" | "codex" | "gemini" | "agy" | "ollama";
  path: string;
};

const AGENT_IDS = ["claude", "codex", "gemini", "agy", "ollama"] as const;

export function globalConfigPath(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  const base = xdg ? resolve(xdg) : join(homedir(), ".config");
  return join(base, "hohl", "config.json");
}

export function readGlobalConfig(): HohlGlobalConfig | null {
  const path = globalConfigPath();
  if (!existsSync(path)) return null;
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as Partial<HohlGlobalConfig>;
    return {
      version: 1,
      provider: typeof parsed.provider === "string" ? (parsed.provider as ProviderKind) : "auto",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : undefined,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : undefined,
      model: typeof parsed.model === "string" ? parsed.model : undefined,
    };
  } catch {
    return null;
  }
}

export function writeGlobalConfig(config: HohlGlobalConfig): string {
  const path = globalConfigPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n", "utf8");
  return path;
}

export function candidateBinDirs(): string[] {
  const fromPath = (process.env.PATH ?? "")
    .split(":")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const home = homedir();
  const common = [
    "/opt/homebrew/bin",
    "/usr/local/bin",
    join(home, ".local", "bin"),
    join(home, ".npm-global", "bin"),
  ];
  return Array.from(new Set([...fromPath, ...common]));
}

export function findExecutable(name: string, dirs: string[] = candidateBinDirs()): string | null {
  for (const dir of dirs) {
    const full = join(dir, name);
    if (existsSync(full)) {
      return full;
    }
  }
  return null;
}

export function detectLocalAgents(dirs?: string[]): DetectedAgent[] {
  const found: DetectedAgent[] = [];
  for (const id of AGENT_IDS) {
    const path = findExecutable(id, dirs);
    if (path) {
      found.push({ id, path });
    }
  }
  return found;
}

function formatMessagesForCli(messages: ChatMessage[]): string {
  return messages
    .map((m) => {
      const label = m.role.toUpperCase();
      return `[${label}]\n${m.content.trim()}`;
    })
    .join("\n\n");
}

function cliArgsForAgent(id: "claude" | "codex" | "gemini" | "agy", prompt: string): {
  args: string[];
  stdinText?: string;
} {
  switch (id) {
    case "claude":
      return { args: ["-p"], stdinText: prompt };
    case "codex":
      return { args: ["exec", "-"], stdinText: prompt };
    case "gemini":
      return { args: ["-p", prompt] };
    case "agy":
      return { args: ["-p", prompt] };
  }
}

export class CLIAgentProvider implements LLMProvider {
  readonly name: string;
  private readonly agentId: "claude" | "codex" | "gemini" | "agy";
  private readonly binaryPath: string;

  constructor(agentId: "claude" | "codex" | "gemini" | "agy", binaryPath: string) {
    this.agentId = agentId;
    this.binaryPath = binaryPath;
    this.name = `${agentId} CLI (${binaryPath})`;
  }

  async complete(messages: ChatMessage[]): Promise<string> {
    const prompt = formatMessagesForCli(messages);
    const { args, stdinText } = cliArgsForAgent(this.agentId, prompt);

    return new Promise<string>((resolvePromise, rejectPromise) => {
      const child = spawn(this.binaryPath, args, {
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });
      child.on("error", (error) => {
        rejectPromise(new Error(`Failed to run ${this.agentId} CLI: ${error.message}`));
      });
      child.on("close", (code) => {
        if (code !== 0) {
          rejectPromise(
            new Error(
              `${this.agentId} CLI exited with code ${code}: ${(stderr || stdout).trim().slice(0, 400)}`,
            ),
          );
          return;
        }
        const trimmed = stdout.trim();
        if (!trimmed) {
          rejectPromise(new Error(`${this.agentId} CLI returned an empty response.`));
          return;
        }
        resolvePromise(trimmed);
      });

      if (stdinText !== undefined) {
        child.stdin.write(stdinText);
      }
      child.stdin.end();
    });
  }
}

export function resolveProvider(preferred?: ProviderKind): LLMProvider {
  const globalCfg = readGlobalConfig();
  const mode: ProviderKind = preferred ?? globalCfg?.provider ?? "auto";

  const makeApiProvider = (apiKey: string, baseUrl?: string, model?: string) =>
    new OpenAICompatibleProvider({
      apiKey,
      baseUrl: (baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, ""),
      model: model ?? "gpt-4.1-mini",
    });

  const makeOllamaProvider = (model?: string, baseUrl?: string) =>
    new OpenAICompatibleProvider({
      apiKey: "ollama",
      baseUrl: (baseUrl ?? "http://localhost:11434/v1").replace(/\/+$/, ""),
      model: model ?? "qwen2.5-coder:7b",
    });

  if (mode === "api") {
    const apiKey = process.env.HOHL_API_KEY ?? globalCfg?.apiKey ?? "";
    if (!apiKey) {
      throw new Error(
        "Provider is set to 'api', but no API key is configured. Run `hohl setup` or set HOHL_API_KEY.",
      );
    }
    return makeApiProvider(
      apiKey,
      process.env.HOHL_BASE_URL ?? globalCfg?.baseUrl,
      process.env.HOHL_MODEL ?? globalCfg?.model,
    );
  }

  if (mode === "ollama") {
    return makeOllamaProvider(
      process.env.HOHL_MODEL ?? globalCfg?.model,
      process.env.HOHL_BASE_URL ?? globalCfg?.baseUrl,
    );
  }

  if (mode === "claude" || mode === "codex" || mode === "gemini" || mode === "agy") {
    const binary = findExecutable(mode);
    if (!binary) {
      throw new Error(`Agent CLI "${mode}" was not found. Run \`hohl doctor\` to inspect detected agents.`);
    }
    return new CLIAgentProvider(mode, binary);
  }

  // Auto-detection order:
  // 1. Explicit env/config API key
  const envApiKey = process.env.HOHL_API_KEY ?? globalCfg?.apiKey;
  if (envApiKey) {
    return makeApiProvider(
      envApiKey,
      process.env.HOHL_BASE_URL ?? globalCfg?.baseUrl,
      process.env.HOHL_MODEL ?? globalCfg?.model,
    );
  }

  // 2. Installed CLI agent (claude -> codex -> gemini -> agy)
  const agents = detectLocalAgents();
  for (const id of ["claude", "codex", "gemini", "agy"] as const) {
    const found = agents.find((a) => a.id === id);
    if (found) {
      return new CLIAgentProvider(id, found.path);
    }
  }

  // 3. Local Ollama if installed
  if (agents.some((a) => a.id === "ollama")) {
    return makeOllamaProvider(process.env.HOHL_MODEL ?? globalCfg?.model);
  }

  throw new Error(
    "No AI provider found. Install an agent CLI (claude, codex, gemini, agy, or ollama) or run `hohl setup` to configure an API key.",
  );
}
