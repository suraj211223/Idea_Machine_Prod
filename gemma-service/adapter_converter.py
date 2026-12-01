"""Convert Hugging Face PEFT LoRA weights into MLX-LM adapter format."""

import json
import re
from pathlib import Path

from safetensors.numpy import load_file, save_file

_PEFT_KEY_RE = re.compile(
    r"^base_model\.model\.model\.layers\.(\d+)\.self_attn\.([a-z_]+)\.lora_([AB])\.weight$"
)


def convert_peft_to_mlx(
    peft_dir: Path, out_dir: Path, num_layers: int = 42
) -> Path:
    """Convert a PEFT LoRA directory into MLX `adapter_config.json` + `adapters.safetensors`."""
    peft_dir = Path(peft_dir)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    peft_cfg = json.loads((peft_dir / "adapter_config.json").read_text(encoding="utf-8"))
    rank = int(peft_cfg["r"])
    alpha = float(peft_cfg["lora_alpha"])
    dropout = float(peft_cfg.get("lora_dropout", 0.0))
    target_modules = list(peft_cfg["target_modules"])

    mlx_keys = [
        mod if "." in mod else f"self_attn.{mod}" for mod in target_modules
    ]
    mlx_cfg = {
        "num_layers": int(num_layers),
        "fine_tune_type": "lora",
        "lora_parameters": {
            "rank": rank,
            "scale": alpha / rank,
            "dropout": dropout,
            "keys": mlx_keys,
        },
    }

    peft_weights = load_file(str(peft_dir / "adapter_model.safetensors"))
    mlx_weights = {}
    for key, tensor in peft_weights.items():
        match = _PEFT_KEY_RE.match(key)
        if not match:
            raise ValueError(f"Unsupported PEFT adapter key: {key}")
        layer_idx, proj, ab = match.groups()
        mlx_key = f"model.layers.{layer_idx}.self_attn.{proj}.lora_{ab.lower()}"
        # PEFT stores Linear weights as (out, in); MLX LoRALinear stores (in, r) / (r, out).
        mlx_weights[mlx_key] = tensor.T.copy()

    if not mlx_weights:
        raise ValueError("PEFT adapter contained no convertible LoRA tensors.")

    save_file(mlx_weights, str(out_dir / "adapters.safetensors"))
    (out_dir / "adapter_config.json").write_text(
        json.dumps(mlx_cfg, indent=2), encoding="utf-8"
    )
    return out_dir


def ensure_mlx_adapter(
    adapter_repo_id: str, cache_dir: Path, num_layers: int = 42
) -> Path:
    """Download the PEFT adapter from Hugging Face if needed and convert it for MLX."""
    from huggingface_hub import snapshot_download

    out_dir = Path(cache_dir) / adapter_repo_id.replace("/", "__")
    if (out_dir / "adapters.safetensors").exists() and (
        out_dir / "adapter_config.json"
    ).exists():
        return out_dir

    peft_path = Path(
        snapshot_download(
            repo_id=adapter_repo_id,
            allow_patterns=["adapter_config.json", "adapter_model.safetensors"],
        )
    )
    return convert_peft_to_mlx(peft_path, out_dir, num_layers=num_layers)
