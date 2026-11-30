import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";

process.env.PORT = "0";
const { server } = await import("./server.mjs");
if (!server.listening) await once(server, "listening");
after(() => new Promise((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));

const endpoint = `http://127.0.0.1:${server.address().port}/api/triage`;

async function post(body, signal) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal,
  });
  return { status: response.status, body: await response.json() };
}

test("returns a topic and a draft for valid input", async () => {
  const response = await post(JSON.stringify({ text: "Когда будет доставка?" }));
  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ready");
  assert.equal(response.body.topic, "delivery");
  assert.ok(response.body.draft.trim());
});

test("returns 400 for invalid input", async () => {
  for (const body of ["", "{", "null", "[]", "{}", '{"text":null}', '{"text":42}', '{"text":""}', '{"text":"  "}']) {
    assert.deepEqual(await post(body), {
      status: 400,
      body: { status: "invalid_input" },
    }, body);
  }
});

for (const marker of ["[timeout]", "[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`returns manual review and clears the API draft for ${marker}`, async () => {
    // For [timeout], allow HTTP overhead while still rejecting the mock's 1,200 ms wait.
    const response = await post(JSON.stringify({ text: marker }), AbortSignal.timeout(1_000));
    assert.deepEqual(response, {
      status: 200,
      body: { status: "manual_review", topic: null, draft: null },
    });
  });
}
