import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MimoClient, MimoApiError } from '../src/client.js';
import type { MimoChatResponse } from '../src/types.js';

function fakeFetch(handler: (url: string, init: RequestInit) => Promise<Response>) {
  return ((input: string | URL, init?: RequestInit) =>
    handler(typeof input === 'string' ? input : input.toString(), init ?? {})) as typeof fetch;
}

test('MimoClient.chat sends bearer auth + JSON body', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody: any = null;

  const client = new MimoClient({
    apiKey: 'sk-test',
    baseUrl: 'https://example.com/v1',
    model: 'mimo-v2.5-pro',
    fetchImpl: fakeFetch(async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers as Record<string, string>;
      capturedBody = JSON.parse(init.body as string);
      const body: MimoChatResponse = {
        id: 'x', model: 'mimo-v2.5-pro', created: 0,
        choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      };
      return new Response(JSON.stringify(body), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }),
  });

  const res = await client.chat([{ role: 'user', content: 'ping' }]);
  assert.equal(res.choices[0].message.content, 'pong');
  assert.equal(capturedUrl, 'https://example.com/v1/chat/completions');
  assert.equal(capturedHeaders['Authorization'], 'Bearer sk-test');
  assert.equal(capturedBody.model, 'mimo-v2.5-pro');
  assert.equal(capturedBody.stream, false);
});

test('MimoClient.chat throws MimoApiError on non-2xx', async () => {
  const client = new MimoClient({
    apiKey: 'sk-test',
    baseUrl: 'https://example.com/v1',
    model: 'mimo-v2.5-pro',
    fetchImpl: fakeFetch(async () => new Response('bad request', { status: 400 })),
  });

  await assert.rejects(
    () => client.chat([{ role: 'user', content: 'x' }]),
    (err: unknown) => err instanceof MimoApiError && err.status === 400,
  );
});

test('MimoClient constructor rejects empty apiKey', () => {
  assert.throws(() => new MimoClient({ apiKey: '', baseUrl: 'x', model: 'y' }));
});
