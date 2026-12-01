# Idea Machine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Idea Machine — a Next.js App Router (JavaScript) web app with Memphis Design UI, server-side Gemini API metadata generation, a standalone Python MLX Gemma 2 9B + LoRA title service targeting M2 Pro 16 GB, and thorough `README.md` documentation.

**Architecture:** Browser UI posts `{ topic, context, targets? }` to Next.js `POST /api/generate`, which validates input and concurrently invokes (1) the Python FastAPI + `mlx-lm` 4-bit Gemma 2 9B + converted PEFT LoRA service for 5 titles, and (2) Google Gemini REST API for 1 description and hashtags. Either provider can fail independently without fabricating results, enabling partial success and per-section retry.

**Tech Stack:** Next.js 15 App Router (JavaScript), React 19, Tailwind CSS v4, Lucide icons (`lucide-react`), Python 3.11+ (`fastapi`, `uvicorn`, `mlx-lm`, `safetensors`, `huggingface_hub`), Node built-in test runner (`node --test`), Python `unittest`.

**Spec:** `docs/superpowers/specs/2026-12-01-idea-machine-design.md`

## Global Constraints
- Next.js App Router in **JavaScript only** (no TypeScript files in app).
- Python used **only** inside `gemma-service/` for model serving & tests.
- Strict adherence to `frontend.md` Memphis Design palette tokens, typography, borders, shadows, and WCAG 2.2 AA contrast + `prefers-reduced-motion` + keyboard accessibility.
- Exact server-only env vars: `GEMINI_API_KEY`, `GEMMA_SERVICE_URL`, `GEMMA_SERVICE_API_KEY` (never prefixed with `NEXT_PUBLIC_`).
- Never fabricate missing titles/description/hashtags on failure; never use Gemini for titles; never log secrets or full sensitive user input.
- No extra features (no auth, DB, history, tabs, dashboards, model selector, publishing tools).

## Review Focus
- Empty, whitespace-only, over-length (>200 topic / >1000 context), or malformed JSON requests to `POST /api/generate` must return structured `400` errors and focus the invalid field in the UI.
- Gemma LoRA output returning numbered lists, markdown bullets, quotes, duplicate lines, or fewer than 5 titles must be cleanly parsed or fail safely (`502`) rather than returning fewer than 5 or fabricated titles.
- Timeout (`AbortSignal.timeout`) or connection-refused on `GEMMA_SERVICE_URL` while Gemini succeeds (or vice versa) must return `200` with `status: "partial"`, valid data for the succeeded section, safe error details for the failed section, and working retry for only the failed section.
- Bearer auth mismatch on `gemma-service` (`GEMMA_SERVICE_API_KEY` set) must return `401` and Next.js must surface a safe `CONFIG_ERROR` / `UNAVAILABLE` message without leaking keys.
- Mobile viewports (`375px`), keyboard-only navigation, screen-reader labels, and `prefers-reduced-motion` must work with zero horizontal overflow and >= 4.5:1 text contrast.

---

### Task 1: Project Scaffolding, Configuration & Git Hygiene

**Files:**
- Create: `package.json`
- Create: `jsconfig.json`
- Create: `next.config.mjs`
- Create: `postcss.config.mjs`
- Create: `.env.example`
- Create: `.gitignore`

**Interfaces:**
- Produces: npm scripts (`dev`, `build`, `start`, `lint`, `test`), `@/*` path alias to `src/*`, Tailwind v4 PostCSS setup, `.env.example` documenting `GEMINI_API_KEY`, `GEMMA_SERVICE_URL`, `GEMMA_SERVICE_API_KEY`, `GEMINI_MODEL`.

- [ ] **Step 1: Write `package.json`, `jsconfig.json`, `next.config.mjs`, `postcss.config.mjs`, `.env.example`, `.gitignore`**
- [ ] **Step 2: Install npm dependencies (`next`, `react`, `react-dom`, `lucide-react`, `clsx`, `tailwind-merge`, `tailwindcss`, `@tailwindcss/postcss`, `eslint`, `eslint-config-next`)**
- [ ] **Step 3: Verify `npx next --version` and `node --version` succeed**

---

### Task 2: Python Gemma Title Service (`gemma-service/`) — Adapter Conversion, Title Parsing & FastAPI Server

**Files:**
- Create: `gemma-service/requirements.txt`
- Create: `gemma-service/adapter_converter.py`
- Create: `gemma-service/title_parser.py`
- Create: `gemma-service/app.py`
- Create: `gemma-service/README.md`
- Test: `gemma-service/tests/test_title_service.py`

**Interfaces:**
- Produces:
  - `convert_peft_to_mlx(peft_dir: Path, out_dir: Path) -> Path` in `adapter_converter.py`: maps PEFT `base_model.model.model.layers.{i}.self_attn.{q,k,v,o}_proj.lora_{A,B}.weight` to MLX `model.layers.{i}.self_attn.{q,k,v,o}_proj.lora_{a,b}` with transposed matrices, and writes MLX `adapter_config.json` (`num_layers`, `fine_tune_type: "lora"`, `lora_parameters: { rank, scale: alpha/r, dropout, keys }`).
  - `build_title_prompt(topic: str, context: str = "") -> str` and `clean_single_title(raw: str) -> str` and `collect_unique_titles(candidates: list[str], count: int = 5) -> list[str]` in `title_parser.py`.
  - FastAPI endpoints in `app.py`: `GET /health` and `POST /generate-titles` (checks optional `Authorization: Bearer <GEMMA_SERVICE_API_KEY>`, validates `topic` & `context`, runs up to 8 fast single-title completions using `mlx_lm`, returns `{ titles: [5 strings], model, adapter }` or `502` if < 5 distinct titles).

- [ ] **Step 1: Write failing tests in `gemma-service/tests/test_title_service.py`**
  - Test `convert_peft_to_mlx` using a synthetic temporary safetensors + `adapter_config.json` verifying key renaming, tensor transpose (`(16, 3584) -> (3584, 16)`), and `scale = lora_alpha / r == 2.0`.
  - Test `build_title_prompt` matches `"Create a YouTube title about ..."` format.
  - Test `clean_single_title` strips leading numbering (`1.`, `-`), surrounding quotes, `<end_of_turn>`, and whitespace.
  - Test `collect_unique_titles` deduplicates case-insensitively, preserves order, caps at 5, and raises `ValueError` when fewer than 5 unique non-empty titles exist.
  - Test `app.py` FastAPI `TestClient` (with injected mock generator for unit testing): `GET /health`, `POST /generate-titles` valid 5-title return, `401` on invalid bearer token when `GEMMA_SERVICE_API_KEY` is set, `400`/`422` on empty topic, `502` when generator produces <5 unique titles.
- [ ] **Step 2: Run tests to verify RED**
  Run: `python3 -m unittest discover -s gemma-service/tests -v`
  Expected: FAIL (`ModuleNotFoundError`).
- [ ] **Step 3: Implement `adapter_converter.py`, `title_parser.py`, `app.py`, `requirements.txt`, `gemma-service/README.md`**
- [ ] **Step 4: Run unit tests to verify GREEN**
  Run: `python3 -m unittest discover -s gemma-service/tests -v`
  Expected: PASS (all tests passing).

---

### Task 3: Server Validation, Gemma Client, Gemini Client & Concurrent Orchestrator (`src/lib/`)

**Files:**
- Create: `src/lib/utils.js`
- Create: `src/lib/validation.js`
- Create: `src/lib/gemma-client.js`
- Create: `src/lib/gemini-client.js`
- Create: `src/lib/orchestrator.js`
- Create: `src/app/api/generate/route.js`
- Test: `tests/api-and-validation.test.mjs`

**Interfaces:**
- Produces:
  - `validateGenerateRequest(body)` -> `{ ok: true, data: { topic, context, targets } } | { ok: false, fieldErrors, message }`
  - `generateTitlesFromGemma({ topic, context }, options)` -> `Promise<string[]>` (5 strings, throws typed `ProviderError`)
  - `generateMetadataFromGemini({ topic, context }, options)` -> `Promise<{ description: string, hashtags: string[] }>` (throws typed `ProviderError`)
  - `orchestrateGeneration({ topic, context, targets }, deps)` -> `{ httpStatus, body: { status, titles, description, hashtags, errors } }`
  - `POST` in `src/app/api/generate/route.js`

- [ ] **Step 1: Write failing tests in `tests/api-and-validation.test.mjs`**
  - Test `validateGenerateRequest`: rejects missing/short/over-200 topic, over-1000 context, invalid targets; normalizes trimmed topic, optional context, default `targets: ["titles", "metadata"]`.
  - Test `generateTitlesFromGemma` (using stub `fetch`): sends Bearer header when `GEMMA_SERVICE_API_KEY` set, rejects non-5 arrays (`INVALID_OUTPUT`), maps timeouts (`TIMEOUT`), `5xx` (`UNAVAILABLE`), missing URL (`CONFIG_ERROR`).
  - Test `generateMetadataFromGemini` (using stub `fetch`): parses structured JSON candidate, normalizes `#`-prefixed deduplicated hashtags, rejects empty description or missing tags (`INVALID_OUTPUT`), maps `429` (`RATE_LIMITED`), timeout (`TIMEOUT`), missing key (`CONFIG_ERROR`).
  - Test `orchestrateGeneration`: concurrent execution, `"complete"` (`200`) when both succeed, `"partial"` (`200`) when Gemma fails & Gemini succeeds (and vice versa), `"error"` (`502` / `504` on all-timeout) when all requested targets fail, single-target retry (`targets: ["titles"]`).
  - Test `POST /api/generate` route handler directly with malformed JSON (`400`), validation error (`400`), and mocked orchestrator/fetch responses.
- [ ] **Step 2: Run tests to verify RED**
  Run: `node --test tests/api-and-validation.test.mjs`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `utils.js`, `validation.js`, `gemma-client.js`, `gemini-client.js`, `orchestrator.js`, `src/app/api/generate/route.js`**
- [ ] **Step 4: Run tests to verify GREEN**
  Run: `node --test tests/api-and-validation.test.mjs`
  Expected: PASS.

---

### Task 4: Memphis Design System (`globals.css`, `layout.js`) & Reusable UI Components (`src/components/`)

**Files:**
- Create: `src/app/globals.css`
- Create: `src/app/layout.js`
- Create: `src/components/ui/button.jsx`
- Create: `src/components/ui/input.jsx`
- Create: `src/components/ui/textarea.jsx`
- Create: `src/components/MemphisDecor.jsx`
- Create: `src/components/CopyButton.jsx`
- Create: `src/components/TopicForm.jsx`
- Create: `src/components/ResultSection.jsx`
- Create: `src/components/IdeaMachineWorkspace.jsx`
- Create: `src/app/page.js`

**Interfaces:**
- Consumes: `validateGenerateRequest` from `src/lib/validation.js` (client-side validation reuse) and `POST /api/generate` contract.
- Produces: Complete single-page Idea Machine UI implementing `frontend.md` tokens (`--memphis-*`), confetti paper canvas, bold uppercase display heading, high-contrast form, 3 distinct result sections (YouTube Titles, YouTube Description, Hashtags), copy-to-clipboard with `"Copied"` feedback, empty/loading/validation/partial-error/retry states, WCAG 2.2 AA contrast, visible `:focus-visible`, and `prefers-reduced-motion`.

- [ ] **Step 1: Implement `globals.css` (all `--memphis-*` tokens, Tailwind v4 theme, dot canvas, `.memphis-card`, `.memphis-button`, `.memphis-field`, `.memphis-triangle`, reduced-motion rule) and `layout.js` (`Jost` + `League_Spartan` via `next/font/google`, page title & description)**
- [ ] **Step 2: Implement reusable `ui/` primitives (`button.jsx`, `input.jsx`, `textarea.jsx`) + `MemphisDecor.jsx` + `CopyButton.jsx`**
- [ ] **Step 3: Implement `TopicForm.jsx`, `ResultSection.jsx`, `IdeaMachineWorkspace.jsx`, and `src/app/page.js`**
- [ ] **Step 4: Verify Next.js build & ESLint pass**
  Run: `npm run lint && npm run build`
  Expected: Exit 0 with zero lint or build errors.

---

### Task 5: Comprehensive `README.md`, Contrast/Accessibility Audit & Final Verification

**Files:**
- Create: `README.md`
- Test: `tests/ui-and-contrast.test.mjs` (verify WCAG AA contrast ratios of every `--memphis-*` foreground/background pair, check `frontend.md` checklist & rendered HTML/SSR accessibility invariants)

- [ ] **Step 1: Write `tests/ui-and-contrast.test.mjs` verifying all foreground/background hex pairs meet >= 4.5:1 WCAG AA contrast and checking SSR HTML from `next build` / rendered markup**
- [ ] **Step 2: Write `README.md` covering all 11 required sections from `AGENTS.md` plus the 3 required Mermaid diagrams (System Architecture, Generation Workflow, Sequence Diagram)**
- [ ] **Step 3: Run full test suite (`node --test tests/*.test.mjs`, `python3 -m unittest discover -s gemma-service/tests -v`), `npm run lint`, and `npm run build`**
- [ ] **Step 4: Live verification — start `next dev`/`next start`, inspect rendered desktop (`1280px`) and mobile (`375px`) layout/accessibility/keyboard navigation, test `POST /api/generate` error & partial states (and live Gemini/Gemma if keys/hardware available), and run Ponytail + Web Design Guidelines final review.**
