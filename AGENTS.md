# AGENTS.md — Idea Machine

## 1. Product Goal
Build **Idea Machine**, a focused AI tool for music and film creators. A user enters a song/film topic and optional context; the app generates:
- **5 YouTube title suggestions** using the Gemma 2 9B YouTube-title LoRA adapter.
- **1 YouTube description** using the Gemini API.
- **Relevant hashtags** using the Gemini API.

Do not add unrelated creator-platform features.

## 2. AI Strategy — Required Hybrid Architecture
Use two separate generation paths:

1. **Title service:** Gemma 2 9B Instruct base model + the fine-tuned LoRA adapter `AdamLucek/gemma-2-9b-it-lora-yt-titles`. This service generates exactly five title suggestions only.
2. **Metadata service:** Gemini API generates the YouTube description and hashtags. Do not use Gemini for the five titles unless an explicitly documented fallback is added and approved.
3. **Backend orchestration:** A Next.js Route Handler validates the input and calls both services. Run the two independent generation calls concurrently where practical, then combine their results into one response.

### Important model/runtime requirements
- Inspect the actual Hugging Face model card, base-model reference, adapter files, license/usage terms, and inference requirements before implementing the model service. Do not assume the adapter is a standalone model.
- Keep the Gemma inference service separate from the Next.js frontend. Define a small HTTP API contract between them.
- For local development on Apple Silicon, target the M2 Pro / 16 GB unified-memory machine using a compatible quantized base model (start by evaluating 4-bit) plus the LoRA adapter. Verify that the chosen runtime supports the adapter format and Apple Silicon acceleration. Do not claim compatibility or performance until tested.
- If the adapter cannot be loaded reliably in the selected local runtime, document the blocker and use a compatible inference runtime; do not silently substitute a different model.
- A locally running Mac model service is available only while that machine and service are running. A deployed Vercel app cannot call `localhost` on the developer's Mac. For production, the Gemma service must be deployed to a reachable inference host/GPU endpoint, or the app must clearly be marked as requiring a separately running service. Never expose a private local service directly to the public internet without appropriate security.
- Make the Gemma service URL configurable through a server-only environment variable so local and hosted inference can be switched without changing application code.
- Do not download, load, or fine-tune large model weights as part of the Next.js build.

## 3. Technology Stack
- Frontend and app backend: Next.js App Router, JavaScript (not TypeScript).
- UI: Tailwind CSS and shadcn/ui.
- Title inference: Gemma 2 9B Instruct + the specified LoRA adapter, served by a compatible inference service. Choose the runtime only after checking adapter compatibility.
- Description and hashtag generation: Gemini API, called server-side.
- Deployment target: Vercel for the Next.js app; Gemma inference must run on a separately reachable host for production.

Keep the inference service independently runnable and document its actual runtime, dependencies, startup steps, and endpoint. Use Python only where needed for the model-serving service; keep the web app in JavaScript.

## 4. User Interface
Provide one simple, responsive page with:
- Topic/song/film name input (required).
- Optional context/description input.
- Generate button.
- Clearly separated output sections: **YouTube Titles**, **YouTube Description**, and **Hashtags**.
- Copy-to-clipboard action for each output section.
- Loading, empty, validation, success, and error states.
- Clear indication if one generation service fails; never invent missing output.

### Mandatory frontend design specification
- **Before writing or changing frontend code, read `frontend.md` in full.** It is the authoritative source of truth for visual styling and component appearance.
- Implement the specified **Memphis Design** direction: warm paper canvas, bold geometric palette, restrained dot/stripe/squiggle patterns, strong dark outlines, hard offset shadows, and occasional small rotations on suitable non-interactive surfaces.
- Use the exact palette tokens in `frontend.md` and centralize them as CSS variables/design tokens. Use dark foreground text on bright/light palette surfaces and verify WCAG AA contrast for actual color pairs.
- Apply the visual system to the existing page and existing components only. Do not redesign the information architecture or change the current layout, content, wording, labels, controls, inputs, state transitions, interactions, routes, API contracts, or feature scope.
- Do not add a dashboard, navigation, history, filters, tabs, settings, model selector, publishing tools, or other unrequested functionality.
- Keep text-heavy outputs and form controls stable, straight, and easy to read; reserve rotation and busy patterns for decorative or short visual surfaces.
- Preserve semantic HTML and keyboard operation. Every icon-only control must have an accessible name, keyboard focus must remain clearly visible, and status must never be communicated by color alone.
- Respect `prefers-reduced-motion`; decorative shapes must not obscure content, cover focus rings, intercept pointer events, or cause horizontal overflow.
- Verify desktop and mobile layouts, actual text contrast, keyboard navigation, and reduced-motion behavior before completion.
- If any visual reference conflicts with accessibility or usability, follow the accessibility requirements while retaining the Memphis character through backgrounds, borders, large display surfaces, and decoration.
- Keep `README.md`'s frontend design-system section accurate and reference `frontend.md` for the complete visual specification.

## 5. API Contracts
Define and document the contracts before connecting the UI.

### App endpoint
Use a Next.js Route Handler, for example `POST /api/generate`.

Example request:
```json
{
  "topic": "Song or film topic",
  "context": "Optional creative context"
}
```

Example successful response:
```json
{
  "titles": ["Title 1", "Title 2", "Title 3", "Title 4", "Title 5"],
  "description": "Generated YouTube description",
  "hashtags": ["#Music", "#NewSong"],
  "status": "complete"
}
```

The actual response may include safe, structured per-service error information when a provider fails. Do not return API keys, stack traces, internal prompts, or sensitive provider details to the client.

### Gemma title service
Create a small, documented HTTP interface for title generation. It should accept the topic and optional context and return exactly five titles in a predictable JSON structure. Validate and normalize the model output; handle malformed output and timeouts. Keep this service independent of Next.js.

### Gemini generation
Call Gemini only from the Next.js server. Ask it for a description and relevant hashtags in a structured response. Validate the response before returning it to the client.

### Orchestration and failures
- Validate input on the server, not only in the browser.
- Call the Gemma and Gemini services concurrently where practical.
- Handle unavailable services, timeouts, rate limits, invalid JSON, and malformed model output.
- Do not fabricate results when either service fails. Return clear partial status/error details so the UI can show which section succeeded and which failed; allow the failed section to be retried if practical.
- Avoid logging secrets or full sensitive user input.

## 6. Environment Configuration
Provide `.env.example` and document every required variable. Use server-only variables such as:
```env
GEMINI_API_KEY=replace_me
GEMMA_SERVICE_URL=http://127.0.0.1:8000
GEMMA_SERVICE_API_KEY=replace_me_if_service_auth_is_enabled
```

Use the actual variable names consistently throughout the implementation. Keep `.env.local` out of version control. Never prefix secrets with `NEXT_PUBLIC_` or expose them to browser code. If the local Gemma service does not require authentication, document that it is intended for local development only.

## 7. Security, Reliability, and Code Quality
- Use reusable React components and keep provider logic outside presentation components.
- Keep Gemini and Gemma calls server-side.
- Validate topic length and context length; apply sensible request timeouts and error handling.
- Protect any remotely hosted Gemma endpoint with appropriate authentication and transport security.
- Do not commit model weights, tokens, API keys, or `.env.local`.
- Add `.gitignore` entries for local model files, caches, virtual environments, and secrets where appropriate.
- Use clear names, small modules, and maintainable JavaScript. Avoid unnecessary dependencies and abstractions.
- Do not use mock output in the completed integration. Mocks may be used temporarily for UI development and must be removed or isolated from production paths.

## 8. README.md — Required Documentation
Create a thorough, accurate `README.md` in the repository root. It must explain what the application does and exactly how its parts interact. Keep it synchronized with the code; never document planned features as implemented.

Required sections:
1. Project overview, intended users, outputs, and feature list.
2. Technology stack and responsibilities of each component.
3. System architecture: explain the browser, Next.js app, orchestration route, Gemma inference service, Gemma base model + LoRA adapter, and Gemini API.
4. Generation workflow: user input, validation, parallel provider calls, response validation, combined result, and partial-failure behavior.
5. API documentation: `POST /api/generate`, request/response examples, Gemma service endpoint contract, status codes, and errors.
6. Model details: exact base model, adapter source, runtime, quantization, setup, license/usage notices, and known limitations. Only state details verified from the selected model card and actual implementation.
7. Project structure: explain important folders and files based on the real repository.
8. Local setup: prerequisites, install commands, environment setup, Gemini configuration, Gemma service setup, and how to run both services.
9. Deployment: deploy the Next.js app and Gemma inference service separately; explain required environment variables, network access, authentication, and the fact that a developer's `localhost` is not reachable by Vercel.
10. Frontend design system: summarize the Memphis visual direction and link to `frontend.md` as the detailed design specification.
11. Troubleshooting, security notes, current limitations, and possible future improvements.

### Required Mermaid diagrams
Include valid Mermaid diagrams that reflect the implemented code:

**A. System architecture** — show Browser/UI → Next.js `POST /api/generate` → (1) Gemma inference service → Gemma 2 9B base + LoRA adapter for titles, and (2) Gemini API for description + hashtags; show the combined response returning to the UI. Make clear that the Gemma service is separate from Vercel.

**B. Generation workflow** — show input, client/server validation, parallel Gemma and Gemini calls, response validation, result rendering, and error/partial-success paths.

**C. Sequence diagram** — show Browser, Next.js route, Gemma service, and Gemini API with request/response interactions.

Use Mermaid syntax supported by GitHub. Do not add diagrams that contradict the real architecture.

## 9. Scope Restrictions
Do not implement authentication for end users, payments, subscriptions, databases, persistent history, social publishing, analytics dashboards, or unrelated automation unless separately requested.

## 10. Implementation Order
1. Inspect the repository and preserve existing conventions where sensible.
2. Verify the Gemma model card, adapter format, base model, terms, and compatible inference runtime.
3. Define the Gemma service contract and prove the adapter can generate five titles on the target hardware or selected host.
4. Build the focused Next.js UI.
5. Implement server-side Gemini generation and the Next.js orchestration route.
6. Connect the UI, validation, copy actions, loading states, and partial-failure handling.
7. Test each provider independently and test the end-to-end flow, including failure cases.
8. Implement and verify the frontend against `frontend.md`, including responsive behavior and accessibility.
9. Write and verify README.md, API examples, project structure, and Mermaid diagrams.

## 11. Definition of Done
The project is complete only when:
- A real Gemma 2 9B + specified LoRA adapter generates exactly five YouTube title suggestions.
- The real Gemini API generates a description and hashtags.
- The Next.js backend securely orchestrates both services and validates their outputs.
- The UI displays the three outputs and supports copying them.
- Loading, validation, timeout, provider-failure, and partial-success states work.
- Local setup and production deployment requirements are documented honestly.
- The frontend follows `frontend.md` without changing the product's layout, content, or behavior.
- WCAG AA text contrast, visible keyboard focus, accessible icon-only controls, and reduced-motion preferences are respected.
- README.md contains accurate architecture, workflow, and sequence diagrams that match the implementation, and references `frontend.md`.
