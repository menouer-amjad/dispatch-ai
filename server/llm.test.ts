import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { ask, generateImage, MODEL } from "../index.ts";

type Sent = { url: string; headers: Record<string, string>; body: Record<string, any> };
let sent: Sent[] = [];

/** Replies in order; the last one repeats. An Error is thrown as a network failure. */
function replies(...queue: (Error | [status: number, body: unknown])[]) {
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string),
    });
    const next = queue.length > 1 ? queue.shift()! : queue[0]!;
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next[1]), { status: next[0] });
  });
}

const reply = (body: unknown, status = 200) => replies([status, body]);

const chatReply = {
  id: "1",
  model: "m",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "hi" } }],
};

beforeEach(() => {
  mock.restoreAll();
  sent = [];
  mock.method(console, "warn", () => {});
  delete process.env.SERVER_OPENROUTER_API_KEY;
  for (const p of ["DEEPSEEK", "OPENAI", "META", "GEMINI"]) {
    process.env[`SERVER_${p}_API_KEY`] = `key-${p}`;
  }
});

for (const [model, url, key] of [
  [MODEL.DEEPSEEK, "https://api.deepseek.com/chat/completions", "DEEPSEEK"],
  [MODEL.GPT_LUNA, "https://api.openai.com/v1/chat/completions", "OPENAI"],
  [MODEL.MUSE_EMBER, "https://api.meta.ai/v1/chat/completions", "META"],
] as const) {
  test(`routes ${model} to its provider with its own key`, async () => {
    reply(chatReply);
    assert.equal(await ask("hello", model), "hi");
    assert.equal(sent[0]!.url, url);
    assert.equal(sent[0]!.headers.Authorization, `Bearer key-${key}`);
    assert.deepEqual(sent[0]!.body, { model, messages: [{ role: "user", content: "hello" }] });
  });
}

test("defaults to DeepSeek", async () => {
  reply(chatReply);
  await ask("hello");
  assert.equal(sent[0]!.body.model, MODEL.DEEPSEEK);
});

test("temperature turns reasoning off where it is required", async () => {
  reply(chatReply);
  await ask("a", MODEL.GPT_LUNA, { temperature: 0 });
  await ask("a", MODEL.DEEPSEEK, { temperature: 0 });
  assert.equal(sent[0]!.body.temperature, 0);
  assert.equal(sent[0]!.body.reasoning_effort, "none");
  assert.deepEqual(sent[1]!.body.thinking, { type: "disabled" });
});

test("reports missing keys, unknown models and provider errors", async () => {
  reply({ error: "slow down" }, 429);
  await assert.rejects(ask("a", MODEL.GPT_LUNA), /OpenAI 429: .*slow down/);
  await assert.rejects(ask("a", "nope" as any), /Unknown chat model: nope/);
  delete process.env.SERVER_META_API_KEY;
  await assert.rejects(ask("a", MODEL.MUSE_EMBER), /SERVER_META_API_KEY is not set/);
  assert.equal(sent.length, 1);
});

test("generateImage returns a data URI from Gemini", async () => {
  reply({
    candidates: [
      { content: { parts: [{ text: "ok" }, { inlineData: { mimeType: "image/png", data: "QUJD" } }] } },
    ],
  });
  assert.equal(await generateImage("apple"), "data:image/png;base64,QUJD");
  assert.match(sent[0]!.url, /models\/gemini-2\.5-flash-image:generateContent$/);
  assert.equal(sent[0]!.headers["x-goog-api-key"], "key-GEMINI");
});

test("generateImage explains a blocked prompt", async () => {
  reply({ promptFeedback: { blockReason: "SAFETY" } });
  await assert.rejects(generateImage("x"), /returned no image/);
});

const OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";
const viaOpenRouter = () => (process.env.SERVER_OPENROUTER_API_KEY = "key-OR");

test("a working provider never touches OpenRouter", async () => {
  viaOpenRouter();
  reply(chatReply);
  await ask("a", MODEL.GPT_LUNA);
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.url, /api\.openai\.com/);
});

for (const [name, failure] of [
  ["401", [401, {}]],
  ["429", [429, {}]],
  ["503", [503, {}]],
  ["network failure", new TypeError("fetch failed")],
] as [string, Error | [number, unknown]][]) {
  test(`falls back to OpenRouter on ${name}`, async () => {
    viaOpenRouter();
    replies(failure, [200, chatReply]);
    assert.equal(await ask("a", MODEL.GPT_LUNA, { temperature: 0 }), "hi");
    assert.equal(sent[1]!.url, OPENROUTER);
    assert.equal(sent[1]!.headers.Authorization, "Bearer key-OR");
    assert.deepEqual(sent[1]!.body, {
      model: "openai/gpt-6-luna",
      messages: [{ role: "user", content: "a" }],
      temperature: 0,
      reasoning: { effort: "none" },
    });
  });
}

test("the OpenRouter key alone is enough", async () => {
  viaOpenRouter();
  delete process.env.SERVER_DEEPSEEK_API_KEY;
  reply(chatReply);
  assert.equal(await ask("a"), "hi");
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.body.model, "deepseek/deepseek-v4.1-flash-1214");
});

test("does not fall back on bad requests or aborts", async () => {
  viaOpenRouter();
  reply({}, 400);
  await assert.rejects(ask("a", MODEL.GPT_LUNA), /OpenAI 400/);
  replies(new DOMException("aborted", "AbortError"));
  await assert.rejects(ask("a", MODEL.GPT_LUNA, { signal: AbortSignal.abort() }), /aborted/);
  assert.equal(sent.length, 2);
});

test("reports both errors when the fallback fails too", async () => {
  viaOpenRouter();
  replies([503, "down"], [402, "no credits"]);
  await assert.rejects(ask("a", MODEL.GPT_LUNA), /OpenAI 503.*fallback failed: OpenRouter 402/);
});

test("generateImage falls back to OpenRouter", async () => {
  viaOpenRouter();
  const url = "data:image/png;base64,QUJD";
  replies([500, {}], [200, { choices: [{ message: { images: [{ image_url: { url } }] } }] }]);
  assert.equal(await generateImage("apple"), url);
  assert.equal(sent[1]!.body.model, "google/gemini-2.5-flash-image");
  assert.deepEqual(sent[1]!.body.modalities, ["image", "text"]);
});
