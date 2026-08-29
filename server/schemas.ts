import { z } from "zod";

export const ChatCompletion = z.object({
  id: z.string(),
  model: z.string(),
  choices: z
    .array(
      z.object({
        index: z.number(),
        finish_reason: z.string().nullable(),
        message: z.object({
          role: z.string(),
          content: z.string(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number(),
      completion_tokens: z.number(),
      total_tokens: z.number(),
    })
    .optional(),
});

export type ChatCompletion = z.infer<typeof ChatCompletion>;

export const ImageGeneration = z.object({
  id: z.string(),
  model: z.string(),
  choices: z
    .array(
      z.object({
        index: z.number(),
        finish_reason: z.string().nullable(),
        message: z.object({
          role: z.string(),
          content: z.string().nullable(),
          images: z
            .array(
              z.object({
                type: z.literal("image_url"),
                image_url: z.object({ url: z.string() }),
              }),
            )
            .min(1),
        }),
      }),
    )
    .min(1),
});

export type ImageGeneration = z.infer<typeof ImageGeneration>;
