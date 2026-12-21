import type { ImageModel } from "../llm/constants.ts";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatOptions = {
  temperature?: number;
  signal?: AbortSignal;
};

export type ImageOptions = ChatOptions & {
  model?: ImageModel;
};
