export const TOPIC_MIN_LENGTH = 2;
export const TOPIC_MAX_LENGTH = 200;
export const CONTEXT_MAX_LENGTH = 1000;
export const VALID_TARGETS = ['titles', 'metadata'];

/**
 * Validate and normalize a title/metadata generation payload.
 * Shared between browser form checks and the POST /api/generate route.
 */
export function validateGenerateRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      fieldErrors: {},
      message: 'Request body must be a JSON object.',
    };
  }

  const fieldErrors = {};
  const rawTopic = typeof body.topic === 'string' ? body.topic.trim() : '';
  const rawContext = typeof body.context === 'string' ? body.context.trim() : '';

  if (!rawTopic) {
    fieldErrors.topic = 'Enter a song or film topic before generating.';
  } else if (rawTopic.length < TOPIC_MIN_LENGTH) {
    fieldErrors.topic = `Topic must be at least ${TOPIC_MIN_LENGTH} characters.`;
  } else if (rawTopic.length > TOPIC_MAX_LENGTH) {
    fieldErrors.topic = `Topic must be ${TOPIC_MAX_LENGTH} characters or fewer.`;
  }

  if (body.context !== undefined && typeof body.context !== 'string') {
    fieldErrors.context = 'Creative context must be plain text.';
  } else if (rawContext.length > CONTEXT_MAX_LENGTH) {
    fieldErrors.context = `Creative context must be ${CONTEXT_MAX_LENGTH} characters or fewer.`;
  }

  let targets = [...VALID_TARGETS];
  if (body.targets !== undefined) {
    if (
      !Array.isArray(body.targets) ||
      body.targets.length === 0 ||
      body.targets.some((t) => !VALID_TARGETS.includes(t))
    ) {
      return {
        ok: false,
        fieldErrors,
        message: 'Requested generation targets must be "titles" and/or "metadata".',
      };
    }
    targets = [...new Set(body.targets)];
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      message: fieldErrors.topic || fieldErrors.context,
    };
  }

  return {
    ok: true,
    data: {
      topic: rawTopic,
      context: rawContext,
      targets,
    },
  };
}
