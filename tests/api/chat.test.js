const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../../src/server/app');

let server;
let baseUrl;
let savedApiKey;

before(async () => {
  savedApiKey = process.env.GOOGLE_AI_API_KEY;
  delete process.env.GOOGLE_AI_API_KEY;
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (savedApiKey === undefined) delete process.env.GOOGLE_AI_API_KEY;
  else process.env.GOOGLE_AI_API_KEY = savedApiKey;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('health endpoint responds without AI credentials', async () => {
  const response = await fetch(`${baseUrl}/healthz`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('chat API rejects invalid message payloads', async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', text: '   ' }] }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid user and assistant text/i);
});

test('chat API reports missing server-side AI credentials clearly', async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', text: 'Hello' }] }),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /GOOGLE_AI_API_KEY/);
});

test('chat API sends conversation and selected style to Gemini', async () => {
  const originalFetch = global.fetch;
  process.env.GOOGLE_AI_API_KEY = 'test-key';
  global.fetch = async (url, options) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.pathname, '/v1beta/models/gemini-3.5-flash-lite:generateContent');
    assert.equal(requestUrl.searchParams.get('key'), 'test-key');
    assert.equal(options.method, 'POST');
    const body = JSON.parse(options.body);
    assert.equal(body.contents.length, 3);
    assert.equal(body.contents[0].role, 'user');
    assert.match(body.systemInstruction.parts[0].text, /thorough/i);
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'Here is a thoughtful answer.' }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const response = await originalFetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        style: 'detailed',
        messages: [
          { role: 'user', text: 'Give me context' },
          { role: 'model', text: 'Here is some context' },
          { role: 'user', text: 'Explain this' },
        ],
      }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { response: 'Here is a thoughtful answer.' });
  } finally {
    global.fetch = originalFetch;
    delete process.env.GOOGLE_AI_API_KEY;
  }
});

test('chat API explains Gemini permission errors without exposing credentials', async () => {
  const originalFetch = global.fetch;
  process.env.GOOGLE_AI_API_KEY = 'test-key';
  global.fetch = async () => new Response('{}', { status: 403 });
  try {
    const response = await originalFetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', text: 'Hello' }] }),
    });
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.match(body.error, /API key restrictions/i);
    assert.doesNotMatch(body.error, /test-key/);
  } finally {
    global.fetch = originalFetch;
    delete process.env.GOOGLE_AI_API_KEY;
  }
});
