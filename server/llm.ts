import type { ChatMessage, ChatOptions, ImageOptions } from "./model.ts";
import { ChatCompletion, ImageGeneration } from "./schemas.ts";
import { postJson, requireKey, routeFor } from "./router.ts";
import { LLM, type ChatModel } from "../llm/constants.ts";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export async function call(
  messages: ChatMessage[],
  model: ChatModel = LLM.DEEPSEEK,
  opts: ChatOptions = {},
): Promise<ChatCompletion> {
  const route = routeFor(model);
  const body = await postJson(
    route.provider,
    route.url,
    { Authorization: `Bearer ${requireKey(route.keyEnv)}` },
    {
      model,
      messages,
      ...(opts.temperature !== undefined && {
        temperature: opts.temperature,
        ...route.withTemperature,
      }),
    },
    opts.signal,
  );
  return ChatCompletion.parse(body);
}

export async function ask(
  prompt: string,
  model: ChatModel = LLM.DEEPSEEK,
  opts?: ChatOptions,
): Promise<string> {
  const completion = await call([{ role: "user", content: prompt }], model, opts);
  return completion.choices[0]!.message.content;
}

export async function generateImage(prompt: string, opts: ImageOptions = {}): Promise<string> {
  const model = opts.model ?? LLM.GEMINI_IMAGE;
  const body = await postJson(
    "Gemini",
    `${GEMINI_URL}/${model}:generateContent`,
    { "x-goog-api-key": requireKey("SERVER_GEMINI_API_KEY") },
    {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        ...(opts.temperature !== undefined && { temperature: opts.temperature }),
      },
    },
    opts.signal,
  );

  const { candidates } = ImageGeneration.parse(body);
  const image = candidates[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!image) {
    throw new Error(`Gemini returned no image (${candidates[0]?.finishReason ?? "no candidates"})`);
  }
  return `data:${image.mimeType};base64,${image.data}`;
}
