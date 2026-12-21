import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { ask, generateImage, MODEL } from "../index.ts";

type Sent = { url: string; headers: Record<string, string>; body: Record<string, any> };
let sent: Sent[] = [];

function reply(body: unknown, status = 200) {
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    sent.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string),
    });
    return new Response(JSON.stringify(body), { status });
  });
}

const chatReply = {
  id: "1",
  model: "m",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "hi" } }],
};

beforeEach(() => {
  mock.restoreAll();
  sent = [];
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
