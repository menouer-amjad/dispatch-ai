import type { ChatMessage, ChatOptions, ImageOptions } from "./model.ts";
import { ChatCompletion, ImageGeneration, OpenRouterImage } from "./schemas.ts";
import { postJson, postOpenRouter, requireKey, routeFor, withFallback } from "./router.ts";
import { LLM, type ChatModel, type ImageModel } from "../llm/constants.ts";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export async function call(
  messages: ChatMessage[],
  model: ChatModel = LLM.DEEPSEEK,
  opts: ChatOptions = {},
): Promise<ChatCompletion> {
  const route = routeFor(model);
  const { temperature, signal } = opts;
  const body = await withFallback(
    async () =>
      postJson(
        route.provider,
        route.url,
        { Authorization: `Bearer ${requireKey(route.keyEnv)}` },
        {
          model,
          messages,
          ...(temperature !== undefined && { temperature, ...route.withTemperature }),
        },
        signal,
      ),
    async () =>
      postOpenRouter(
        model,
        {
          messages,
          ...(temperature !== undefined && {
            temperature,
            ...(route.withTemperature && { reasoning: { effort: "none" } }),
          }),
        },
        signal,
      ),
    signal,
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
  return withFallback(
    () => geminiImage(prompt, model, opts),
    () => openRouterImage(prompt, model, opts),
    opts.signal,
  );
}

async function geminiImage(prompt: string, model: ImageModel, opts: ImageOptions): Promise<string> {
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

async function openRouterImage(
  prompt: string,
  model: ImageModel,
  opts: ImageOptions,
): Promise<string> {
  const body = await postOpenRouter(
    model,
    {
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
      ...(opts.temperature !== undefined && { temperature: opts.temperature }),
    },
    opts.signal,
  );
  return OpenRouterImage.parse(body).choices[0]!.message.images[0]!.image_url.url;
}
