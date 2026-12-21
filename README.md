# dispatch-ai

Tiny LLM client that calls each provider's API directly, with OpenRouter as an optional fallback. Import everything from the package entry point (`index.ts`).

```ts
import { ask, generateImage, MODEL } from "dispatch-ai";
```

Set the key of each provider you use (put them in `.env`; the scripts load it
with `node --env-file=.env`). A key is only needed when its model is called.

| variable | used by |
| --- | --- |
| `SERVER_DEEPSEEK_API_KEY` | `MODEL.DEEPSEEK` (default for `ask`) |
| `SERVER_OPENAI_API_KEY` | `MODEL.GPT_LUNA` |
| `SERVER_META_API_KEY` | `MODEL.MUSE_EMBER` |
| `SERVER_GEMINI_API_KEY` | `MODEL.GEMINI_IMAGE` (`generateImage`) |
| `SERVER_OPENROUTER_API_KEY` | fallback for every model (optional) |

### OpenRouter fallback

With `SERVER_OPENROUTER_API_KEY` set, a call goes to OpenRouter when the provider's
own key is missing, the provider can't be reached, or it returns an error such as
401, 429 or 5xx. Bad requests (400, 422) and aborted calls are not retried. So
the OpenRouter key alone is enough to use every model.

## Exports

### `ask(prompt, model?, opts?) => Promise<string>`

Send a single text prompt to a chat model and get the reply text back.

| arg | type | default |
| --- | --- | --- |
| `prompt` | `string` | — |
| `model` | `ChatModel` (a chat value of `MODEL`) | `MODEL.DEEPSEEK` |
| `opts.temperature` | `number` | model default |
| `opts.signal` | `AbortSignal` | — |

Setting `temperature` turns reasoning off for `DEEPSEEK` and `GPT_LUNA`, which
don't support it while reasoning.

```ts
const answer = await ask("Explain TCP in one sentence.");

// pick a different model
const answer2 = await ask("Write a haiku about the sea.", MODEL.GPT_LUNA, {
  temperature: 0.9,
});
```

### `generateImage(prompt, opts?) => Promise<string>`

Generate an image and get it back as a base64 `data:image/png;base64,...` URI.
Same `opts` as `ask`, plus `opts.model`, which defaults to `MODEL.GEMINI_IMAGE`.

```ts
import { writeFile } from "node:fs/promises";

const dataUri = await generateImage("A red apple on a white background");

// turn the data URI into a real file
const base64 = dataUri.split(",")[1];
await writeFile("out.png", Buffer.from(base64, "base64"));
```

### `MODEL`

The models that can be used, typed so that anything else is a compile error.
Prices are USD per 1M input / output tokens, checked 2026-12-21.

| key | provider id | price | use |
| --- | --- | --- | --- |
| `MODEL.DEEPSEEK` | `deepseek-flash` (V4.1 Flash 1214) | $0.15 / $0.60, double at peak | default for `ask` |
| `MODEL.GPT_LUNA` | `gpt-6-luna` | $0.10 / $0.50 | chat |
| `MODEL.MUSE_EMBER` | `muse-ember-1.1` | $0.07 / $0.35 | cheapest chat |
| `MODEL.GEMINI_IMAGE` | `gemini-2.5-flash-image` | — | default for `generateImage` |

DeepSeek has no dated model id: `deepseek-flash` always points to its latest Flash
version. The OpenRouter fallback is pinned to 1214. Peak is 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday.

To add a chat model, add it to `llm/constants.ts` and give it a route and
an OpenRouter slug in `server/router.ts` (TypeScript fails until all are there).

## Scripts

| command | what it does |
| --- | --- |
| `npm start` | run `index.ts` |
| `npm run dev` | run `index.ts` with `--watch` |
| `npm test -- "your prompt"` | run `main.ts` (demo: generate an image, save `out.png`) |
| `npm run test:unit` | router tests, no network or keys needed |
| `npm run typecheck` | `tsc --noEmit` |
