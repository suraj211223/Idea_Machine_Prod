const DEFAULT_TIMEOUT_MS = 60000;

export class ProviderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}

export function isTimeoutError(err) {
  return (
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    err?.code === 'ETIMEDOUT'
  );
}

/**
 * Call the standalone Gemma 2 9B + LoRA title service over HTTP.
 * Returns exactly five normalized, non-empty title strings.
 */
export async function generateTitlesFromGemma(
  { topic, context },
  options = {}
) {
  const serviceUrl = (
    options.serviceUrl ??
    process.env.GEMMA_SERVICE_URL ??
    ''
  ).replace(/\/+$/, '');
  if (!serviceUrl) {
    throw new ProviderError(
      'CONFIG_ERROR',
      'The Gemma title service URL is not configured on the server.'
    );
  }

  const apiKey = (
    options.apiKey ??
    process.env.GEMMA_SERVICE_API_KEY ??
    ''
  ).trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey && apiKey !== 'replace_me_if_service_auth_is_enabled') {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let response;
  try {
    response = await fetchImpl(`${serviceUrl}/generate-titles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ topic, context }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new ProviderError(
        'TIMEOUT',
        'The Gemma title service timed out. Make sure the local MLX server is warm and try retrying titles.'
      );
    }
    throw new ProviderError(
      'UNAVAILABLE',
      'Could not reach the Gemma title service. Check that the Python service is running and GEMMA_SERVICE_URL is correct.'
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(
      'CONFIG_ERROR',
      'The Gemma title service rejected server authentication. Verify GEMMA_SERVICE_API_KEY.'
    );
  }

  if (response.status === 429) {
    throw new ProviderError(
      'RATE_LIMITED',
      'The Gemma title service is busy. Wait a moment and retry titles.'
    );
  }

  if (!response.ok) {
    throw new ProviderError(
      'UNAVAILABLE',
      `The Gemma title service returned status ${response.status}.`
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ProviderError(
      'INVALID_OUTPUT',
      'The Gemma title service returned invalid JSON.'
    );
  }

  const rawTitles = Array.isArray(payload?.titles) ? payload.titles : null;
  if (!rawTitles) {
    throw new ProviderError(
      'INVALID_OUTPUT',
      'The Gemma title service response did not include a titles list.'
    );
  }

  const normalized = rawTitles
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);

  if (normalized.length !== 5) {
    throw new ProviderError(
      'INVALID_OUTPUT',
      `Expected 5 YouTube titles from Gemma, received ${normalized.length}.`
    );
  }

  return normalized;
}
