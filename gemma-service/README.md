# Gemma Title Inference Service (`gemma-service`)

Standalone FastAPI service serving **5 YouTube title suggestions** using **Gemma 2 9B Instruct (4-bit MLX)** with the **`AdamLucek/gemma-2-9b-it-lora-yt-titles`** LoRA adapter on Apple Silicon (targeted at M2 Pro / 16 GB unified memory).

## How the Adapter Works
- Original adapter: [`AdamLucek/gemma-2-9b-it-lora-yt-titles`](https://huggingface.co/AdamLucek/gemma-2-9b-it-lora-yt-titles) (PEFT LoRA `r=16`, `lora_alpha=32`, `q_proj/k_proj/v_proj/o_proj`, trained on `google/gemma-2-9b-it` with `AdamLucek/youtube-titles`).
- `adapter_converter.py` automatically downloads the PEFT adapter weights, transposes/renames the 336 tensors into MLX format (`adapters.safetensors` + `adapter_config.json` with `scale = 2.0`), and caches them under `gemma-service/adapters/` (git-ignored).
- Base weights: `mlx-community/gemma-2-9b-it-4bit` (4-bit MLX quantization of `google/gemma-2-9b-it`).
- Because the LoRA was fine-tuned on single-title completions (`"Create a YouTube title about …"`), the service runs up to 8 short sampled completions and deduplicates until 5 distinct titles are obtained.

## Setup & Run (M2 Pro / 16 GB Apple Silicon)

```bash
cd gemma-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: protect endpoint with a bearer token matching Next.js GEMMA_SERVICE_API_KEY
export GEMMA_SERVICE_API_KEY="your-local-secret"

uvicorn app:app --host 127.0.0.1 --port 8000
```

On the first `POST /generate-titles` request, `mlx-lm` downloads the 4-bit base model (~5 GB) and converts the LoRA weights (~54 MB).

## Endpoints
- `GET /health` → service status, loaded state, model/adapter IDs.
- `POST /generate-titles` → `{ "topic": "...", "context": "..." }` → `{ "titles": ["...", "...", "...", "...", "..."], "model": "...", "adapter": "..." }`.

## Tests

```bash
gemma-service/.venv/bin/python -m unittest discover -s gemma-service/tests -v
```
