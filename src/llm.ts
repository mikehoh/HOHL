export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface LLMProvider {
  readonly name: string;
  complete(messages: ChatMessage[]): Promise<string>;
}

export type OpenAICompatibleConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

export function readLLMConfigFromEnv(): OpenAICompatibleConfig {
  const apiKey = process.env.HOHL_API_KEY ?? "";
  const baseUrl = (process.env.HOHL_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.HOHL_MODEL ?? "gpt-4.1-mini";

  if (!apiKey) {
    throw new Error(
      "HOHL_API_KEY is not set. Copy .env.example to .env and configure your API key (or local Ollama/LM Studio).",
    );
  }

  return { apiKey, baseUrl, model };
}

export class OpenAICompatibleProvider implements LLMProvider {
  readonly name: string;
  private readonly config: OpenAICompatibleConfig;

  constructor(config: OpenAICompatibleConfig) {
    this.config = config;
    this.name = `${config.model} @ ${config.baseUrl}`;
  }

  async complete(messages: ChatMessage[]): Promise<string> {
    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`LLM API returned ${response.status}: ${body.slice(0, 400)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("LLM returned an empty response.");
    }
    return content;
  }
}

export function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch (error) {
    throw new Error(
      `Failed to parse JSON from LLM: ${(error as Error).message}\nResponse:\n${raw.slice(0, 500)}`,
    );
  }
}
