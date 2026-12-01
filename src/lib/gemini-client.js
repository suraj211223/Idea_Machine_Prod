import { ProviderError, isTimeoutError } from './gemma-client.js';

const DEFAULT_TIMEOUT_MS = 25000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function normalizeHashtag(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/\s+/g, '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
  return cleaned ? `#${cleaned}` : '';
}

/**
 * Generate a YouTube description and relevant hashtags via the Gemini API.
 */
export async function generateMetadataFromGemini(
  { topic, context },
  options = {}
) {
  const apiKey = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'replace_me') {
    throw new ProviderError(
      'CONFIG_ERROR',
      'GEMINI_API_KEY is not configured on the server.'
    );
  }

  const model = (
    options.model ??
    process.env.GEMINI_MODEL ??
    DEFAULT_GEMINI_MODEL
  ).trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const promptLines = [
    'You are writing YouTube metadata for an independent music or film creator.',
    `Topic: ${topic}`,
  ];
  if (context) {
    promptLines.push(`Creative context: ${context}`);
  }
  promptLines.push(
    'Return a compelling, natural YouTube video description (2 concise paragraphs, no placeholder brackets) and 5 to 8 relevant hashtags.'
  );

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: promptLines.join('\n') }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            required: ['description', 'hashtags'],
            properties: {
              description: { type: 'STRING' },
              hashtags: {
                type: 'ARRAY',
                items: { type: 'STRING' },
              },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new ProviderError(
        'TIMEOUT',
        'Gemini timed out while generating the description and hashtags.'
      );
    }
    throw new ProviderError(
      'UNAVAILABLE',
      'Could not reach the Gemini API. Check network connectivity and try again.'
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(
      'CONFIG_ERROR',
      'Gemini rejected the configured API key. Verify GEMINI_API_KEY.'
    );
  }

  if (response.status === 429) {
    throw new ProviderError(
      'RATE_LIMITED',
      'Gemini API rate limit reached. Wait a moment and retry description & hashtags.'
    );
  }

  if (!response.ok) {
    throw new ProviderError(
      'UNAVAILABLE',
      `Gemini returned status ${response.status}.`
    );
  }

  let data;
  let parsed;
  try {
    data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    parsed = JSON.parse(rawText);
  } catch {
    throw new ProviderError(
      'INVALID_OUTPUT',
      'Gemini returned an unexpected response format.'
    );
  }

  const description =
    typeof parsed?.description === 'string' ? parsed.description.trim() : '';
  const rawTags = Array.isArray(parsed?.hashtags) ? parsed.hashtags : [];

  const seen = new Set();
  const hashtags = [];
  for (const tag of rawTags) {
    const normalized = normalizeHashtag(tag);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hashtags.push(normalized);
  }

  if (!description || hashtags.length === 0) {
    throw new ProviderError(
      'INVALID_OUTPUT',
      'Gemini returned incomplete description or hashtags.'
    );
  }

  return { description, hashtags: hashtags.slice(0, 10) };
}
