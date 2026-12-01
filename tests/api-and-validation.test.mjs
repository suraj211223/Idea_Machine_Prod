import test from 'node:test';
import assert from 'node:assert/strict';

import { validateGenerateRequest } from '../src/lib/validation.js';
import { generateTitlesFromGemma } from '../src/lib/gemma-client.js';
import { generateMetadataFromGemini } from '../src/lib/gemini-client.js';
import { orchestrateGeneration } from '../src/lib/orchestrator.js';
import { POST } from '../src/app/api/generate/route.js';

test('validateGenerateRequest trims valid topic/context and defaults targets', () => {
  const res = validateGenerateRequest({
    topic: '  Midnight Neon  ',
    context: '  Retro synthwave short film  ',
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.data, {
    topic: 'Midnight Neon',
    context: 'Retro synthwave short film',
    targets: ['titles', 'metadata'],
  });
});

test('validateGenerateRequest rejects blank, too-short, or over-length inputs', () => {
  const empty = validateGenerateRequest({ topic: '   ' });
  assert.equal(empty.ok, false);
  assert.ok(empty.fieldErrors.topic);

  const tooShort = validateGenerateRequest({ topic: 'A' });
  assert.equal(tooShort.ok, false);
  assert.ok(tooShort.fieldErrors.topic);

  const tooLongTopic = validateGenerateRequest({ topic: 'x'.repeat(201) });
  assert.equal(tooLongTopic.ok, false);
  assert.ok(tooLongTopic.fieldErrors.topic);

  const tooLongContext = validateGenerateRequest({
    topic: 'Valid Film',
    context: 'c'.repeat(1001),
  });
  assert.equal(tooLongContext.ok, false);
  assert.ok(tooLongContext.fieldErrors.context);

  const badTargets = validateGenerateRequest({
    topic: 'Valid Film',
    targets: ['unknown'],
  });
  assert.equal(badTargets.ok, false);
});

test('generateTitlesFromGemma sends Bearer token and validates 5 titles', async () => {
  let capturedHeaders;
  let capturedBody;
  const fakeFetch = async (_url, init) => {
    capturedHeaders = init.headers;
    capturedBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        titles: ['  Title 1  ', 'Title 2', 'Title 3', 'Title 4', 'Title 5'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const titles = await generateTitlesFromGemma(
    { topic: 'Midnight Neon', context: 'Short film' },
    {
      serviceUrl: 'http://127.0.0.1:8000',
      apiKey: 'secret-token',
      fetchImpl: fakeFetch,
      timeoutMs: 5000,
    }
  );

  assert.equal(capturedHeaders.Authorization, 'Bearer secret-token');
  assert.deepEqual(capturedBody, { topic: 'Midnight Neon', context: 'Short film' });
  assert.deepEqual(titles, ['Title 1', 'Title 2', 'Title 3', 'Title 4', 'Title 5']);
});

test('generateTitlesFromGemma rejects malformed counts and surfaces timeouts', async () => {
  await assert.rejects(
    () =>
      generateTitlesFromGemma(
        { topic: 'Midnight Neon', context: '' },
        {
          serviceUrl: 'http://127.0.0.1:8000',
          fetchImpl: async () =>
            new Response(JSON.stringify({ titles: ['Only 1', 'Only 2'] }), {
              status: 200,
            }),
        }
      ),
    (err) => err.code === 'INVALID_OUTPUT'
  );

  await assert.rejects(
    () =>
      generateTitlesFromGemma(
        { topic: 'Midnight Neon', context: '' },
        {
          serviceUrl: 'http://127.0.0.1:8000',
          fetchImpl: async () => {
            const err = new Error('Timed out');
            err.name = 'TimeoutError';
            throw err;
          },
        }
      ),
    (err) => err.code === 'TIMEOUT'
  );
});

test('generateMetadataFromGemini parses structured JSON and normalizes hashtags', async () => {
  const fakeFetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    description: 'Step into the neon rain of Tokyo in this synthwave short film.',
                    hashtags: ['Synthwave', '#synthwave', '#ShortFilm', 'Indie Cinema', '#16mm'],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const result = await generateMetadataFromGemini(
    { topic: 'Midnight Neon', context: 'Tokyo' },
    { apiKey: 'fake-key', fetchImpl: fakeFetch, timeoutMs: 5000 }
  );

  assert.equal(
    result.description,
    'Step into the neon rain of Tokyo in this synthwave short film.'
  );
  assert.deepEqual(result.hashtags, [
    '#Synthwave',
    '#ShortFilm',
    '#IndieCinema',
    '#16mm',
  ]);
});

test('generateMetadataFromGemini maps 429 rate limits and missing keys safely', async () => {
  await assert.rejects(
    () => generateMetadataFromGemini({ topic: 'Test', context: '' }, { apiKey: '' }),
    (err) => err.code === 'CONFIG_ERROR'
  );

  await assert.rejects(
    () =>
      generateMetadataFromGemini(
        { topic: 'Test', context: '' },
        {
          apiKey: 'fake-key',
          fetchImpl: async () => new Response('Rate limited', { status: 429 }),
        }
      ),
    (err) => err.code === 'RATE_LIMITED'
  );
});

test('orchestrateGeneration returns complete, partial, and error without fabricating', async () => {
  const full = await orchestrateGeneration(
    { topic: 'Midnight Neon', context: '', targets: ['titles', 'metadata'] },
    {
      generateTitles: async () => ['T1', 'T2', 'T3', 'T4', 'T5'],
      generateMetadata: async () => ({
        description: 'Desc',
        hashtags: ['#Film', '#Music', '#Indie'],
      }),
    }
  );
  assert.equal(full.httpStatus, 200);
  assert.equal(full.body.status, 'complete');
  assert.equal(full.body.titles.length, 5);
  assert.equal(full.body.description, 'Desc');
  assert.deepEqual(full.body.errors, { titles: null, metadata: null });

  const partial = await orchestrateGeneration(
    { topic: 'Midnight Neon', context: '', targets: ['titles', 'metadata'] },
    {
      generateTitles: async () => {
        const err = new Error('Connection refused');
        err.code = 'UNAVAILABLE';
        throw err;
      },
      generateMetadata: async () => ({
        description: 'Desc',
        hashtags: ['#Film', '#Music', '#Indie'],
      }),
    }
  );
  assert.equal(partial.httpStatus, 200);
  assert.equal(partial.body.status, 'partial');
  assert.equal(partial.body.titles, null);
  assert.equal(partial.body.description, 'Desc');
  assert.equal(partial.body.errors.titles.code, 'UNAVAILABLE');
  assert.equal(partial.body.errors.metadata, null);

  const allTimeout = await orchestrateGeneration(
    { topic: 'Midnight Neon', context: '', targets: ['titles'] },
    {
      generateTitles: async () => {
        const err = new Error('Timeout');
        err.code = 'TIMEOUT';
        throw err;
      },
      generateMetadata: async () => {
        throw new Error('Should not run');
      },
    }
  );
  assert.equal(allTimeout.httpStatus, 504);
  assert.equal(allTimeout.body.status, 'error');
  assert.equal(allTimeout.body.titles, null);
  assert.equal(allTimeout.body.errors.titles.code, 'TIMEOUT');
});

test('POST /api/generate returns 400 for invalid JSON and validation failures', async () => {
  const badJsonReq = new Request('http://localhost/api/generate', {
    method: 'POST',
    body: '{invalid',
    headers: { 'Content-Type': 'application/json' },
  });
  const badJsonRes = await POST(badJsonReq);
  assert.equal(badJsonRes.status, 400);

  const badTopicReq = new Request('http://localhost/api/generate', {
    method: 'POST',
    body: JSON.stringify({ topic: '' }),
    headers: { 'Content-Type': 'application/json' },
  });
  const badTopicRes = await POST(badTopicReq);
  assert.equal(badTopicRes.status, 400);
  const badTopicJson = await badTopicRes.json();
  assert.ok(badTopicJson.fieldErrors.topic);
});
