"""Standalone FastAPI inference service for Gemma 2 9B + YouTube Titles LoRA (MLX)."""

import hmac
import os
import threading
from pathlib import Path
from typing import Callable, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from adapter_converter import ensure_mlx_adapter
from title_parser import build_title_prompt, collect_unique_titles

DEFAULT_BASE_MODEL = "mlx-community/gemma-2-9b-it-4bit"
DEFAULT_ADAPTER_REPO = "AdamLucek/gemma-2-9b-it-lora-yt-titles"
DEFAULT_CACHE_DIR = Path(__file__).resolve().parent / "adapters"


class GenerateTitlesRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    context: str = Field(default="", max_length=1000)


class GenerateTitlesResponse(BaseModel):
    titles: list[str]
    model: str
    adapter: str


class MlxTitleEngine:
    """Lazy-loading, thread-safe MLX Gemma 2 9B + LoRA title generator."""

    def __init__(
        self,
        base_model_id: str = DEFAULT_BASE_MODEL,
        adapter_repo_id: str = DEFAULT_ADAPTER_REPO,
        cache_dir: Path = DEFAULT_CACHE_DIR,
    ) -> None:
        self.base_model_id = base_model_id
        self.adapter_repo_id = adapter_repo_id
        self.cache_dir = Path(cache_dir)
        self._lock = threading.Lock()
        self._model = None
        self._tokenizer = None

    @property
    def is_loaded(self) -> bool:
        return self._model is not None and self._tokenizer is not None

    def load(self) -> None:
        if self.is_loaded:
            return
        with self._lock:
            if self.is_loaded:
                return
            from mlx_lm import load as mlx_load

            adapter_dir = ensure_mlx_adapter(
                self.adapter_repo_id, self.cache_dir, num_layers=42
            )
            model, tokenizer = mlx_load(
                self.base_model_id, adapter_path=str(adapter_dir)
            )
            self._model = model
            self._tokenizer = tokenizer

    def generate_titles(self, topic: str, context: str = "") -> list[str]:
        self.load()
        from mlx_lm import generate
        from mlx_lm.sample_utils import make_logits_processors, make_sampler

        user_prompt = build_title_prompt(topic, context)
        messages = [{"role": "user", "content": user_prompt}]
        formatted_prompt = self._tokenizer.apply_chat_template(
            messages, add_generation_prompt=True, tokenize=False
        )

        # Adapter was trained on 1 title per turn; sample up to 8 short completions for 5 unique titles.
        candidates: list[str] = []
        temperatures = [0.75, 0.85, 0.9, 0.95, 1.0, 0.8, 0.9, 1.05]
        logits_processors = make_logits_processors(repetition_penalty=1.15)

        with self._lock:
            for temp in temperatures:
                sampler = make_sampler(temp=temp, top_p=0.95)
                output = generate(
                    self._model,
                    self._tokenizer,
                    prompt=formatted_prompt,
                    max_tokens=48,
                    sampler=sampler,
                    logits_processors=logits_processors,
                    verbose=False,
                )
                candidates.append(output)
                try:
                    return collect_unique_titles(candidates, count=5)
                except ValueError:
                    continue

        return collect_unique_titles(candidates, count=5)


def create_app(
    title_generator: Optional[Callable[[str, str], list[str]]] = None,
    api_key: Optional[str] = None,
    base_model_id: Optional[str] = None,
    adapter_repo_id: Optional[str] = None,
) -> FastAPI:
    resolved_model = base_model_id or os.getenv("GEMMA_BASE_MODEL", DEFAULT_BASE_MODEL)
    resolved_adapter = adapter_repo_id or os.getenv(
        "GEMMA_ADAPTER_REPO", DEFAULT_ADAPTER_REPO
    )
    resolved_key = (
        api_key
        if api_key is not None
        else os.getenv("GEMMA_SERVICE_API_KEY", "").strip()
    )
    if resolved_key == "replace_me_if_service_auth_is_enabled":
        resolved_key = ""

    engine = (
        None
        if title_generator is not None
        else MlxTitleEngine(
            base_model_id=resolved_model,
            adapter_repo_id=resolved_adapter,
        )
    )

    app = FastAPI(title="Idea Machine Gemma Title Service", version="1.0.0")

    def verify_bearer(authorization: Optional[str] = Header(default=None)) -> None:
        if not resolved_key:
            return
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="Missing bearer token.")
        token = authorization.removeprefix("Bearer ").strip()
        if not hmac.compare_digest(token, resolved_key):
            raise HTTPException(status_code=401, detail="Invalid bearer token.")

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "model_loaded": True if title_generator is not None else engine.is_loaded,
            "base_model": resolved_model,
            "adapter_id": resolved_adapter,
            "device": "mlx",
        }

    @app.post("/generate-titles", response_model=GenerateTitlesResponse)
    def generate_titles(
        payload: GenerateTitlesRequest,
        _: None = Depends(verify_bearer),
    ):
        topic = payload.topic.strip()
        context = payload.context.strip()
        if len(topic) < 2:
            raise HTTPException(
                status_code=422, detail="Topic must be at least 2 characters."
            )

        try:
            runner = title_generator if title_generator is not None else engine.generate_titles
            titles = runner(topic, context)
            if len(titles) != 5:
                raise ValueError(f"Expected 5 titles, got {len(titles)}")
        except ValueError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail="Failed to generate titles with Gemma."
            ) from exc

        return GenerateTitlesResponse(
            titles=titles,
            model=resolved_model,
            adapter=resolved_adapter,
        )

    return app


app = create_app()
