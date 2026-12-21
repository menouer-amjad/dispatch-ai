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

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const OPENROUTER_SLUGS: Record<LLM, string> = {
  [LLM.DEEPSEEK]: "deepseek/deepseek-v4.1-flash-1214",
  [LLM.GPT_LUNA]: "openai/gpt-6-luna",
  [LLM.MUSE_EMBER]: "meta/muse-ember-1.1",
  [LLM.GEMINI_IMAGE]: "google/gemini-2.5-flash-image",
};

export class MissingKeyError extends Error {}

export class ProviderError extends Error {
  readonly status: number;
  constructor(provider: string, status: number, body: string) {
    super(`${provider} ${status}: ${body}`);
    this.status = status;
  }
}

export function routeFor(model: ChatModel): Route {
  if (!Object.hasOwn(ROUTES, model)) throw new Error(`Unknown chat model: ${model}`);
  return ROUTES[model];
}

export function requireKey(name: string): string {
  const key = process.env[name];
  if (!key) throw new MissingKeyError(`${name} is not set`);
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
  if (!res.ok) throw new ProviderError(provider, res.status, await res.text());
  return res.json();
}

export function postOpenRouter(
  model: LLM,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  return postJson(
    "OpenRouter",
    OPENROUTER_URL,
    { Authorization: `Bearer ${requireKey("SERVER_OPENROUTER_API_KEY")}` },
    { ...body, model: OPENROUTER_SLUGS[model] },
    signal,
  );
}

/** Whether another router could succeed: not for bad requests or caller aborts. */
function canFallBack(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return false;
  if (error instanceof ProviderError) return error.status !== 400 && error.status !== 422;
  // fetch reports network failures as TypeError
  return error instanceof MissingKeyError || error instanceof TypeError;
}

/** Try the provider directly, then OpenRouter if it is configured. */
export async function withFallback<T>(
  direct: () => Promise<T>,
  openRouter: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  try {
    return await direct();
  } catch (error) {
    if (!process.env.SERVER_OPENROUTER_API_KEY || !canFallBack(error, signal)) throw error;
    // A missing key is a setup choice (OpenRouter only); anything else is worth seeing.
    if (!(error instanceof MissingKeyError)) {
      console.warn(`dispatch-ai: falling back to OpenRouter (${(error as Error).message})`);
    }
    try {
      return await openRouter();
    } catch (fallbackError) {
      if (signal?.aborted) throw fallbackError;
      throw new AggregateError(
        [error, fallbackError],
        `${(error as Error).message}; fallback failed: ${(fallbackError as Error).message}`,
      );
    }
  }
}
