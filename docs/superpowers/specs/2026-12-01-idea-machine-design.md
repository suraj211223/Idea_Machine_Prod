# Idea Machine — Design Specification

**Date:** 2026-12-01  
**Target Hardware:** Apple Silicon MacBook Pro (M2 Pro, 16 GB unified memory) for local Gemma inference; Vercel (or Node.js server) for the Next.js web app.  
**Sources of Truth:** [AGENTS.md](../../../AGENTS.md) and [frontend.md](../../../frontend.md).

---

## 1. Intent & Product Scope

Idea Machine is a focused single-page AI tool for music and film creators. Given a required song/film topic and optional creative context, it concurrently generates:

1. **5 YouTube title suggestions** via a standalone Python inference service running **Gemma 2 9B Instruct + LoRA adapter `AdamLucek/gemma-2-9b-it-lora-yt-titles`**.
2. **1 YouTube description** and **relevant hashtags** via the **Google Gemini API** called server-side from Next.js.

### Non-Goals & Anti-Goals
- No user auth, accounts, database, history, saved drafts, tabs, navigation bars, dashboards, model selectors, or social publishing tools.
- Never fabricate missing titles, descriptions, or hashtags when a provider fails; never silently replace the Gemma + LoRA title path with Gemini.
- Never expose secrets (`GEMINI_API_KEY`, `GEMMA_SERVICE_API_KEY`, `HF_TOKEN`) or stack traces/internal prompts to the browser.

---

## 2. Constraints & Verified Model Reality

1. **Framework & Languages:** Next.js App Router in **JavaScript** (not TypeScript), Tailwind CSS, and shadcn/ui-style accessible primitives (`@radix-ui` / `clsx` / `tailwind-merge` / `lucide-react` — minimal dependencies only). Standalone **Python** service for Gemma inference only.
2. **Adapter Verification (`AdamLucek/gemma-2-9b-it-lora-yt-titles`):**
   - Verified from Hugging Face API & `adapter_config.json`: PEFT LoRA (`r=16`, `lora_alpha=32`, `lora_dropout=0.05`, `target_modules=["q_proj", "k_proj", "v_proj", "o_proj"]`, `task_type="CAUSAL_LM"`), 336 `F32` tensors across all 42 layers (`base_model.model.model.layers.{0..41}.self_attn.{q,k,v,o}_proj.lora_{A,B}.weight`).
   - Verified from the training dataset `AdamLucek/youtube-titles` (`gemma2_9b_it_format` column): the adapter is fine-tuned for **single-title completion** (`<bos><start_of_turn>user\nCreate a YouTube title about {topic_and_context}<end_of_turn>\n<start_of_turn>model\n{single_title}<end_of_turn><eos>`), and **does not support a `system` role**.
   - Therefore, to stay faithful to the LoRA's learned distribution, `gemma-service` generates **1 title per sampled completion** (short ~48-token cap, `temperature=0.8`, `top_p=0.95`, `repetition_penalty=1.15`) and runs up to 8 fast completions (stopping early once **5 distinct, clean, non-empty titles** are collected).
3. **Apple Silicon Runtime Verification (`mlx-lm`):**
   - Verified from `ml-explore/mlx-lm` source: `mlx_lm.tuner.utils.load_adapters()` expects `adapters.safetensors` (with `model.layers.{i}.self_attn.{proj}.lora_a` of shape `(in_dim, r)` and `lora_b` of shape `(r, out_dim)`) and `adapter_config.json` with `num_layers: 42`, `fine_tune_type: "lora"`, and `lora_parameters: { rank: 16, scale: 2.0, dropout: 0.05, keys: [...] }` (`scale = lora_alpha / r = 32 / 16 = 2.0`).
   - Therefore, our Python service includes a small deterministic **PEFT-to-MLX adapter converter** that fetches `AdamLucek/gemma-2-9b-it-lora-yt-titles`, transposes/renames the 336 tensors into MLX format, caches them locally, and loads them onto `mlx-community/gemma-2-9b-it-4bit` (4-bit MLX quantization of `google/gemma-2-9b-it`, ungated, ~5 GB RAM, ideal for M2 Pro 16 GB).
4. **Development Machine Note:** The current workstation is an 8 GB M1 MacBook, so we validate Next.js, Gemini integration, HTTP contracts, adapter conversion, and Python service logic/unit tests here, and document clearly that live 4-bit 9B MLX generation is targeted/verified for the 16 GB M2 Pro host (with `GEMMA_SERVICE_URL` supporting any remote PyTorch/PEFT or MLX host).

---

## 3. Architecture & Approaches Considered

| Approach | Pros | Cons | Decision |
| :--- | :--- | :--- | :--- |
| **A. Next.js (JS) + Standalone Python FastAPI/MLX-LM 4-bit Service + PEFT→MLX Converter** | Native Apple Silicon GPU acceleration; fits comfortably in 16 GB M2 Pro; preserves exact `AdamLucek/gemma-2-9b-it-lora-yt-titles` weights; clean HTTP boundary (`GEMMA_SERVICE_URL`) for remote hosting later | Needs one-time deterministic tensor transpose/rename from PEFT to MLX format | **Chosen** |
| **B. Next.js + Python PyTorch (`transformers` + `peft` + `bitsandbytes`)** | Loads PEFT `adapter_model.safetensors` directly without conversion | `bitsandbytes` 4-bit is CUDA-only; float16 9B (~18 GB) exceeds 16 GB M2 Pro RAM | Rejected for local Mac; keep HTTP boundary compatible if deployed to CUDA GPU later |
| **C. Ollama / `llama.cpp` GGUF** | Easy single-binary serving | Requires GGUF LoRA conversion and does not guarantee faithful Gemma 2 softcapping/PEFT equivalence compared to MLX `gemma2` | Rejected |

### Component Topology

```
Browser (Next.js App Router React UI)
   │  POST /api/generate  { topic, context }
   ▼
Next.js Server Route Handler (src/app/api/generate/route.js)
   ├──► validates & sanitizes input (topic 2..200 chars, context 0..1000 chars)
   ├──► [concurrently via Promise.allSettled]
   │      ├──(1)──► Gemma Service Client (src/lib/gemma-client.js)
   │      │            POST ${GEMMA_SERVICE_URL}/generate-titles
   │      │            Python FastAPI + mlx-lm (gemma-service/app.py)
   │      │            Base: mlx-community/gemma-2-9b-it-4bit + converted LoRA
   │      │            Returns strictly 5 normalized non-empty titles
   │      └──(2)──► Gemini Client (src/lib/gemini-client.js)
   │                   Google Gemini REST API (gemini-2.5-flash, JSON schema)
   │                   Returns { description, hashtags[] }
   └──◄ Combines results into partial/complete response (never fabricates failed part)
```

---

## 4. API Contracts

### 4.1 `POST /api/generate` (Next.js Route Handler)

**Request JSON:**
```json
{
  "topic": "Midnight Neon — Synthwave Short Film",
  "context": "Retro 1980s detective thriller shot on 16mm in Tokyo",
  "targets": ["titles", "metadata"]
}
```
- `topic`: required string, trimmed, 2–200 characters.
- `context`: optional string, trimmed, max 1000 characters (defaults to `""`).
- `targets`: optional array subset of `["titles", "metadata"]` (defaults to both `["titles", "metadata"]`), enabling **per-section retry** from the UI without re-running the section that already succeeded.

**Response JSON (`200 OK` on full or partial success; `400` on validation failure; `502`/`504` when all requested providers fail):**
```json
{
  "status": "complete" | "partial" | "error",
  "titles": ["Title 1", "Title 2", "Title 3", "Title 4", "Title 5"],
  "description": "Generated YouTube description...",
  "hashtags": ["#Synthwave", "#ShortFilm"],
  "errors": {
    "titles": null | { "code": "TIMEOUT" | "UNAVAILABLE" | "INVALID_OUTPUT" | "CONFIG_ERROR", "message": "Human-readable safe message" },
    "metadata": null | { "code": "RATE_LIMITED" | "TIMEOUT" | "UNAVAILABLE" | "INVALID_OUTPUT" | "CONFIG_ERROR", "message": "Human-readable safe message" }
  }
}
```
- When `targets` omits a provider (e.g. retrying only `["titles"]`), the skipped section returns `null` (or omitted in response) and `errors` only reports the requested provider.
- HTTP status mapping:
  - `400` if JSON body is invalid or `topic`/`context`/`targets` fail validation.
  - `200` if at least one requested provider succeeded (`"complete"` or `"partial"`).
  - `502` (or `504` if all requested providers timed out) if every requested provider failed (`"error"`).

### 4.2 Gemma Title Service (`gemma-service/app.py`)

- `GET /health` → `200 OK`: `{ "status": "ok" | "degraded", "model_loaded": bool, "base_model": "...", "adapter_id": "...", "device": "mlx" }`
- `POST /generate-titles` (protected by optional `Authorization: Bearer <GEMMA_SERVICE_API_KEY>` when `GEMMA_SERVICE_API_KEY` is configured):
  - **Request:** `{ "topic": string, "context": string }`
  - **Prompt:** Uses the exact Gemma 2 Instruct user-turn format from the training set (`Create a YouTube title about {topic}` plus optional context, no system role).
  - **Sampling & Output Normalization:** Generates 1 title per sampled completion (up to 8 attempts, max ~48 new tokens each, stopping once 5 distinct titles are collected), strips quotes/markdown/numbering, deduplicates case-insensitively, and rejects with `502` if fewer than 5 distinct non-empty titles are obtained instead of fabricating.
  - **Response (`200 OK`):** `{ "titles": ["...", "...", "...", "...", "..."], "model": "mlx-community/gemma-2-9b-it-4bit", "adapter": "AdamLucek/gemma-2-9b-it-lora-yt-titles" }`

### 4.3 Gemini Metadata Service (`src/lib/gemini-client.js`)

- Calls Google Gemini `generateContent` endpoint server-side (`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, defaulting `GEMINI_MODEL` to `gemini-2.5-flash`) with `responseMimeType: "application/json"` and `responseSchema` enforcing `{ description: string, hashtags: string[] }`.
- Validates that `description` is a non-empty string and `hashtags` is a deduplicated array of 3–12 `#`-prefixed tags without spaces.
- Enforces `AbortSignal.timeout(25000)` and maps 429 (`RATE_LIMITED`), timeout (`TIMEOUT`), 401/missing key (`CONFIG_ERROR`), and malformed JSON (`INVALID_OUTPUT`) safely.

---

## 5. Frontend Design Plan (Two-Pass `frontend-design` + `frontend.md` + `web-design-guidelines`)

### 5.1 Design Tokens (exact from `frontend.md`)
- **Colors:**
  - `--memphis-paper: #FFFEF7` (canvas & quiet content surfaces)
  - `--memphis-ink: #111111` (all body text, labels, borders, hard offset shadows)
  - `--memphis-pink: #FF71CE` (primary Generate CTA & YouTube Titles header band)
  - `--memphis-yellow: #FFCE5C` (hero nameplate / highlight accent & Hashtags header band)
  - `--memphis-teal: #86CCCA` (YouTube Description header band & copy confirmation accent)
  - `--memphis-periwinkle: #6A7BB4` (canvas confetti dots, secondary button hard shadow, subtle geometry)
  - `--memphis-coral: #FF6B6B` (error surface accent — paired with `#111111` ink + clear error icon/label, never color alone)
  - `--memphis-aqua: #4ECDC4` (decorative triangle & secondary interactive badge)
- **Contrast check:** `#111111` text on `#FFFEF7` (>19:1), `#FFFFFF` (>19:1), `#FFCE5C` (~13.5:1), `#86CCCA` (~10.5:1), `#4ECDC4` (~10.2:1), `#FF71CE` (~7.6:1), `#FF6B6B` (~6.5:1) — all comfortably exceed WCAG 2.2 AA (4.5:1). `#6A7BB4` is reserved for dots, shadows, and decorative shapes (not small body text).
- **Typography:** `"Futura", var(--font-jost), var(--font-league-spartan), "Avenir Next", sans-serif` for bold geometric display headings (`text-wrap: balance`, uppercase on main page title), and `"Avenir Next", var(--font-jost), sans-serif` (readable geometric sans, normal sentence case, max ~68ch line length) for inputs, labels, helper copy, and generated output.

### 5.2 Layout & Wireframe
Single centered workspace (`max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12`), left-aligned form and output cards:

```
+-------------------------------------------------------------------+
|  [▲ teal]    IDEA MACHINE                            [● yellow]   |
|  YouTube titles, description, and hashtags for music & film.      |
+-------------------------------------------------------------------+

+-------------------------------------------------------------------+
|  Topic or title *                                                 |
|  [ e.g., Midnight Neon — synthwave short film…                ]   |
|                                                                   |
|  Creative context (optional)                                      |
|  [ Mood, genre, cast, release vibe, or story hook…            ]   |
|                                                                   |
|  [ Generate Metadata ]                                            |
+-------------------------------------------------------------------+

+-------------------------------+ +---------------------------------+
| [PINK HEADER] YOUTUBE TITLES  | | [TEAL HEADER] YOUTUBE DESCRIPTION|
| [Copy]                        | | [Copy]                          |
| ----------------------------- | | ------------------------------- |
| 1. Title one...               | | Crisp paragraph description on  |
| 2. Title two...               | | quiet warm-paper surface...     |
| ... (5 items)                 | |                                 |
+-------------------------------+ +---------------------------------+
+-------------------------------------------------------------------+
| [YELLOW HEADER] HASHTAGS                                   [Copy] |
| ----------------------------------------------------------------- |
| #Synthwave  #ShortFilm  #IndieCinema  ...                         |
+-------------------------------------------------------------------+
```

### 5.3 Frontend Self-Review Against Brief & Guidelines
- **Uniqueness vs AI defaults:** No cream/terracotta cliché, no soft grey SaaS drop shadows, no generic pill cards, no unrequested sidebar/tabs/history. Boldness is spent cleanly on the geometric Memphis header plate, thick `3px` `#111111` outlines, hard offset shadows, and distinct colored section headers while keeping input fields and generated copy straight and effortlessly readable.
- **Accessibility & Web Interface Guidelines:**
  - Skip-to-main-content link (`<a href="#main-content">`).
  - Semantic `<main>`, `<header>`, `<section>`, `<form>`, `<label htmlFor>`, `<button type="submit">`, `<button type="button">`.
  - Inputs have `name`, `autocomplete="off"`, descriptive placeholders ending in `…`, inline validation linked with `aria-describedby` and `aria-invalid`, and focus moved to invalid field on client validation failure.
  - Async status updates use `aria-live="polite"`; copy buttons show icon + text (`Copy` → `Copied`) and `aria-label` specifying which section (`Copy YouTube titles`, etc.).
  - Every decorative SVG has `aria-hidden="true"` and `pointer-events: none`; hidden/tucked on narrow screens to prevent horizontal overflow.
  - All transitions target `transform, box-shadow, background-color` only (no `transition: all`), with `@media (prefers-reduced-motion: reduce)` honored globally.

---

## 6. File & Module Structure

```
Idea_Machine/
├── package.json
├── jsconfig.json
├── next.config.mjs
├── postcss.config.mjs
├── .env.example
├── .gitignore
├── README.md
├── src/
│   ├── app/
│   │   ├── layout.js                # Root layout, Google Fonts (Jost, League Spartan), metadata
│   │   ├── globals.css              # Tailwind v4 + Memphis tokens, canvas dots, borders, shadows, reduced-motion
│   │   ├── page.js                  # Server page rendering IdeaMachineWorkspace
│   │   └── api/generate/route.js    # POST /api/generate validation + concurrent orchestration
│   ├── components/
│   │   ├── ui/                      # Focused shadcn-style JS primitives (button, input, textarea, badge)
│   │   ├── IdeaMachineWorkspace.jsx # Client state, form, validation, retry, live status
│   │   ├── TopicForm.jsx            # Accessible topic + optional context form
│   │   ├── ResultSection.jsx        # Reusable Memphis result card (titles / description / hashtags + partial error + retry)
│   │   ├── CopyButton.jsx           # Clipboard button with accessible label & Copied state
│   │   └── MemphisDecor.jsx         # Lightweight aria-hidden SVG/CSS geometric accents
│   └── lib/
│       ├── utils.js                 # cn() helper
│       ├── validation.js            # Shared topic/context/targets validation & limits
│       ├── gemma-client.js          # Server-only HTTP client for GEMMA_SERVICE_URL
│       ├── gemini-client.js         # Server-only Gemini API client + structured schema validation
│       └── orchestrator.js          # Concurrent orchestration & safe error/status aggregation
├── tests/
│   └── api-and-validation.test.mjs  # Node built-in test runner (`node --test`) covering validation, clients, orchestrator, route handler
└── gemma-service/
    ├── requirements.txt
    ├── README.md
    ├── adapter_converter.py         # Downloads & converts PEFT LoRA weights to MLX format
    ├── title_parser.py              # Normalizes & enforces strictly 5 non-empty titles
    ├── app.py                       # FastAPI server exposing GET /health and POST /generate-titles
    └── tests/
        └── test_title_service.py    # Unit tests (pytest/unittest) for adapter key conversion & title parsing
```

---

## 7. What Is Left to the Builder (Minor Implementation Calls)
- Exact Next.js / Tailwind version installed (`next@15` + Tailwind v4 CSS-first `@theme` or Tailwind v3 config — whichever `create-next-app` / clean install provides cleanly in JS).
- Exact timeout defaults (`GEMMA_TIMEOUT_MS=60000`, `GEMINI_TIMEOUT_MS=25000`) configurable via optional server env vars or constants.
- Ensuring `.env.local` is never committed and `gemma-service/.venv` + downloaded HF model caches stay in `.gitignore`.
