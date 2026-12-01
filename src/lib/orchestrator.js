import { generateTitlesFromGemma } from './gemma-client.js';
import { generateMetadataFromGemini } from './gemini-client.js';

function toSafeError(err) {
  return {
    code: err?.code || 'UNAVAILABLE',
    message:
      err?.message || 'Generation failed for this section. Please try again.',
  };
}

/**
 * Concurrently run requested providers and combine results without fabricating failures.
 */
export async function orchestrateGeneration(
  { topic, context, targets },
  deps = {}
) {
  const runTitles = deps.generateTitles ?? generateTitlesFromGemma;
  const runMetadata = deps.generateMetadata ?? generateMetadataFromGemini;

  const wantTitles = targets.includes('titles');
  const wantMetadata = targets.includes('metadata');

  const [titlesResult, metadataResult] = await Promise.allSettled([
    wantTitles ? runTitles({ topic, context }) : Promise.resolve(null),
    wantMetadata ? runMetadata({ topic, context }) : Promise.resolve(null),
  ]);

  let titles = null;
  let description = null;
  let hashtags = null;
  const errors = { titles: null, metadata: null };

  let succeededCount = 0;
  let failedCount = 0;
  const failureCodes = [];

  if (wantTitles) {
    if (titlesResult.status === 'fulfilled') {
      titles = titlesResult.value;
      succeededCount += 1;
    } else {
      const safeErr = toSafeError(titlesResult.reason);
      errors.titles = safeErr;
      failedCount += 1;
      failureCodes.push(safeErr.code);
    }
  }

  if (wantMetadata) {
    if (metadataResult.status === 'fulfilled') {
      description = metadataResult.value.description;
      hashtags = metadataResult.value.hashtags;
      succeededCount += 1;
    } else {
      const safeErr = toSafeError(metadataResult.reason);
      errors.metadata = safeErr;
      failedCount += 1;
      failureCodes.push(safeErr.code);
    }
  }

  let status = 'complete';
  let httpStatus = 200;

  if (succeededCount === 0 && failedCount > 0) {
    status = 'error';
    httpStatus = failureCodes.every((c) => c === 'TIMEOUT') ? 504 : 502;
  } else if (failedCount > 0) {
    status = 'partial';
    httpStatus = 200;
  }

  return {
    httpStatus,
    body: {
      status,
      titles,
      description,
      hashtags,
      errors,
    },
  };
}
