import type { ChatMessage, ChatOptions } from "./model.ts";
import { ChatCompletion, ImageGeneration } from "./schemas.ts";
import { LLM } from "../llm/constants.ts";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";


export async function call(
  messages: ChatMessage[],
  opts: ChatOptions = {},
): Promise<ChatCompletion> {
  const apiKey = process.env.SERVER_OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("SERVER_OPENROUTER_API_KEY is not set");

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model ?? LLM.DEEPSEEK,
      messages,
      ...(opts.temperature !== undefined && { temperature: opts.temperature }),
    }),
    signal: opts.signal,
  });

  if (!res.ok) {
    throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  }

  return ChatCompletion.parse(await res.json());
}

export async function ask(prompt: string, opts?: ChatOptions): Promise<string> {
  const completion = await call([{ role: "user", content: prompt }], opts);
  return completion.choices[0]!.message.content;
}

export async function generateImage(prompt: string, opts?: ChatOptions): Promise<string> {
  const apiKey = process.env.SERVER_OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("SERVER_OPENROUTER_API_KEY is not set");

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts?.model ?? LLM.GEMINI_IMAGE,
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
      ...(opts?.temperature !== undefined && { temperature: opts.temperature }),
    }),
    signal: opts?.signal,
  });

  if (!res.ok) {
    throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  }

  const parsed = ImageGeneration.parse(await res.json());
  return parsed.choices[0]!.message.images[0]!.image_url.url;
}