import { LLM, type ChatModel } from "../llm/constants.ts";

export type Route = {
  provider: string;
  /** OpenAI-compatible chat completions endpoint. */
  url: string;
  /** Environment variable holding the provider's API key. */
  keyEnv: string;
  /**
   * Extra body fields sent when `temperature` is set. These models reason by
   * default, and while reasoning they reject (OpenAI) or ignore (DeepSeek)
   * temperature, so reasoning has to be switched off for it to apply.
   */
  withTemperature?: Record<string, unknown>;
};

const ROUTES: Record<ChatModel, Route> = {
  [LLM.DEEPSEEK]: {
    provider: "DeepSeek",
    url: "https://api.deepseek.com/chat/completions",
    keyEnv: "SERVER_DEEPSEEK_API_KEY",
    withTemperature: { thinking: { type: "disabled" } },
  },
  [LLM.GPT_LUNA]: {
    provider: "OpenAI",
    url: "https://api.openai.com/v1/chat/completions",
    keyEnv: "SERVER_OPENAI_API_KEY",
    withTemperature: { reasoning_effort: "none" },
  },
  [LLM.MUSE_EMBER]: {
    provider: "Meta",
    url: "https://api.meta.ai/v1/chat/completions",
    keyEnv: "SERVER_META_API_KEY",
  },
};

export function routeFor(model: ChatModel): Route {
  if (!Object.hasOwn(ROUTES, model)) throw new Error(`Unknown chat model: ${model}`);
  return ROUTES[model];
}

export function requireKey(name: string): string {
  const key = process.env[name];
  if (!key) throw new Error(`${name} is not set`);
  return key;
}

/** POST JSON to a provider and return the parsed body, throwing on non-2xx. */
export async function postJson(
  provider: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`${provider} ${res.status}: ${await res.text()}`);
  return res.json();
}
