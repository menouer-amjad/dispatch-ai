/**
 * Models this package can call. Values are the ids each provider's own API expects.
 * A const object plus a union type, because Node runs these files by stripping
 * types and `enum` is not strippable (see `erasableSyntaxOnly` in tsconfig.json).
 */
export const LLM = {
  /** Currently served by DeepSeek-V4.1-Flash-1214; DeepSeek exposes no dated id. */
  DEEPSEEK: "deepseek-flash",
  GPT_LUNA: "gpt-6-luna",
  MUSE_EMBER: "muse-ember-1.1",
  GEMINI_IMAGE: "gemini-2.5-flash-image",
} as const;

export type LLM = (typeof LLM)[keyof typeof LLM];
export type ImageModel = typeof LLM.GEMINI_IMAGE;
export type ChatModel = Exclude<LLM, ImageModel>;
