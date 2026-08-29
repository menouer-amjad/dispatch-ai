# dispatch-ai

Tiny wrapper around the OpenRouter API. Import everything from the package entry point (`index.ts`).

```ts
import { ask, generateImage, MODEL } from "dispatch-ai";
```

Requires `SERVER_OPENROUTER_API_KEY` in the environment (put it in `.env`; the
scripts load it with `node --env-file=.env`).

## Exports

### `ask(prompt, opts?) => Promise<string>`

Send a single text prompt to a chat model and get the reply text back.

| arg | type | default |
| --- | --- | --- |
| `prompt` | `string` | — |
| `opts.model` | `string` | `MODEL.DEEPSEEK` |
| `opts.temperature` | `number` | model default |
| `opts.signal` | `AbortSignal` | — |

```ts
const answer = await ask("Explain TCP in one sentence.");

// pick a different model
const answer2 = await ask("Write a haiku about the sea.", {
  model: MODEL.GPT_4_O_MINI,
  temperature: 0.9,
});
```

### `generateImage(prompt, opts?) => Promise<string>`

Generate an image and get it back as a base64 `data:image/png;base64,...` URI
Same `opts` as `ask`; defaults to
`MODEL.GEMINI_IMAGE`.

```ts
import { writeFile } from "node:fs/promises";

const dataUri = await generateImage("A red apple on a white background");

// turn the data URI into a real file
const base64 = dataUri.split(",")[1];
await writeFile("out.png", Buffer.from(base64, "base64"));
```

### `MODEL`

Map of friendly names to OpenRouter model slugs. Pass any value as `opts.model`.

| key | slug | use |
| --- | --- | --- |
| `MODEL.DEEPSEEK` | `deepseek/deepseek-v4-flash-0731` | default for `ask` |
| `MODEL.GPT_4_O_MINI` | `openai/gpt-4o-mini` | cheap general chat |
| `MODEL.GPT_LUNA` | `gpt-5.6-luna` | chat |
| `MODEL.GEMINI_IMAGE` | `google/gemini-2.5-flash-image` | default for `generateImage` |

## Scripts

| command | what it does |
| --- | --- |
| `npm start` | run `index.ts` |
| `npm run dev` | run `index.ts` with `--watch` |
| `npm test -- "your prompt"` | run `main.ts` (demo: generate an image, save `out.png`) |
| `npm run typecheck` | `tsc --noEmit` |
