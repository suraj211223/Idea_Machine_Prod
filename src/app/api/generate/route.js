import { validateGenerateRequest } from '../../../lib/validation.js';
import { orchestrateGeneration } from '../../../lib/orchestrator.js';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        status: 'error',
        fieldErrors: {},
        message: 'Invalid JSON request body.',
      },
      { status: 400 }
    );
  }

  const validated = validateGenerateRequest(body);
  if (!validated.ok) {
    return Response.json(
      {
        status: 'error',
        fieldErrors: validated.fieldErrors,
        message: validated.message,
      },
      { status: 400 }
    );
  }

  const result = await orchestrateGeneration(validated.data);
  return Response.json(result.body, { status: result.httpStatus });
}
