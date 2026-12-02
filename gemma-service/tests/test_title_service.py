import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient
from safetensors.numpy import load_file, save_file

SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from adapter_converter import convert_peft_to_mlx  # noqa: E402
from app import create_app  # noqa: E402
from title_parser import (  # noqa: E402
    build_title_prompt,
    clean_single_title,
    collect_unique_titles,
)


class AdapterConverterTests(unittest.TestCase):
    def test_convert_peft_to_mlx_transposes_weights_and_computes_scale(self):
        with tempfile.TemporaryDirectory() as tmp:
            peft_dir = Path(tmp) / "peft"
            out_dir = Path(tmp) / "mlx"
            peft_dir.mkdir()

            peft_config = {
                "r": 16,
                "lora_alpha": 32,
                "lora_dropout": 0.05,
                "target_modules": ["q_proj", "k_proj", "v_proj", "o_proj"],
                "task_type": "CAUSAL_LM",
            }
            (peft_dir / "adapter_config.json").write_text(json.dumps(peft_config))

            lora_a = np.arange(16 * 3584, dtype=np.float32).reshape(16, 3584)
            lora_b = np.arange(4096 * 16, dtype=np.float32).reshape(4096, 16)
            save_file(
                {
                    "base_model.model.model.layers.0.self_attn.q_proj.lora_A.weight": lora_a,
                    "base_model.model.model.layers.0.self_attn.q_proj.lora_B.weight": lora_b,
                    "base_model.model.model.layers.41.self_attn.v_proj.lora_A.weight": lora_a,
                    "base_model.model.model.layers.41.self_attn.v_proj.lora_B.weight": lora_b[:2048, :],
                },
                str(peft_dir / "adapter_model.safetensors"),
            )

            result_dir = convert_peft_to_mlx(peft_dir, out_dir, num_layers=42)
            self.assertEqual(result_dir, out_dir)

            mlx_config = json.loads((out_dir / "adapter_config.json").read_text())
            self.assertEqual(mlx_config["num_layers"], 42)
            self.assertEqual(mlx_config["fine_tune_type"], "lora")
            self.assertEqual(mlx_config["lora_parameters"]["rank"], 16)
            self.assertEqual(mlx_config["lora_parameters"]["scale"], 2.0)
            self.assertEqual(
                mlx_config["lora_parameters"]["keys"],
                [
                    "self_attn.q_proj",
                    "self_attn.k_proj",
                    "self_attn.v_proj",
                    "self_attn.o_proj",
                ],
            )

            weights = load_file(str(out_dir / "adapters.safetensors"))
            self.assertIn("model.layers.0.self_attn.q_proj.lora_a", weights)
            self.assertIn("model.layers.0.self_attn.q_proj.lora_b", weights)
            self.assertEqual(
                weights["model.layers.0.self_attn.q_proj.lora_a"].shape, (3584, 16)
            )
            self.assertEqual(
                weights["model.layers.0.self_attn.q_proj.lora_b"].shape, (16, 4096)
            )
            np.testing.assert_allclose(
                weights["model.layers.0.self_attn.q_proj.lora_a"], lora_a.T
            )
            np.testing.assert_allclose(
                weights["model.layers.0.self_attn.q_proj.lora_b"], lora_b.T
            )


class TitleParserTests(unittest.TestCase):
    def test_build_title_prompt_matches_training_template(self):
        self.assertEqual(
            build_title_prompt("Midnight Neon", ""),
            "Create a YouTube title about Midnight Neon",
        )
        self.assertEqual(
            build_title_prompt("Midnight Neon", "1980s synthwave short film"),
            "Create a YouTube title about Midnight Neon (1980s synthwave short film)",
        )

    def test_clean_single_title_strips_artifacts(self):
        self.assertEqual(
            clean_single_title('1. "Midnight Neon — Synthwave Short Film"<end_of_turn>'),
            "Midnight Neon — Synthwave Short Film",
        )
        self.assertEqual(
            clean_single_title(
                "Exploring En Route to the House of War! | Series 1"
                "<start_of_turn>model"
            ),
            "Exploring En Route to the House of War! | Series 1",
        )
        self.assertEqual(
            clean_single_title("- **Behind the Score**\nExtra line"),
            "Behind the Score",
        )

    def test_collect_unique_titles_dedupes_and_enforces_five(self):
        titles = collect_unique_titles(
            [
                "Title One",
                "title one",
                '"Title Two"',
                "Title Three",
                "Title Four",
                "Title Five",
                "Title Six",
            ],
            count=5,
        )
        self.assertEqual(
            titles,
            ["Title One", "Title Two", "Title Three", "Title Four", "Title Five"],
        )

    def test_collect_unique_titles_raises_when_insufficient(self):
        with self.assertRaises(ValueError):
            collect_unique_titles(["Only One", "only one", ""], count=5)


class FastAPIAppTests(unittest.TestCase):
    def test_health_and_generate_titles_success(self):
        calls = []

        def fake_generator(topic: str, context: str) -> list[str]:
            calls.append((topic, context))
            return [
                f"{topic}: Director's Cut",
                f"Inside {topic}",
                f"Making {topic}",
                f"{topic} Official Visual",
                f"The Story Behind {topic}",
            ]

        app = create_app(title_generator=fake_generator, api_key="")
        client = TestClient(app)

        health = client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

        res = client.post(
            "/generate-titles",
            json={"topic": "Midnight Neon", "context": "Synthwave film"},
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data["titles"]), 5)
        self.assertEqual(calls, [("Midnight Neon", "Synthwave film")])

    def test_bearer_auth_enforced_when_api_key_set(self):
        app = create_app(
            title_generator=lambda t, c: ["A", "B", "C", "D", "E"],
            api_key="super-secret",
        )
        client = TestClient(app)

        unauth = client.post("/generate-titles", json={"topic": "Midnight Neon"})
        self.assertEqual(unauth.status_code, 401)

        wrong = client.post(
            "/generate-titles",
            headers={"Authorization": "Bearer wrong"},
            json={"topic": "Midnight Neon"},
        )
        self.assertEqual(wrong.status_code, 401)

        ok = client.post(
            "/generate-titles",
            headers={"Authorization": "Bearer super-secret"},
            json={"topic": "Midnight Neon"},
        )
        self.assertEqual(ok.status_code, 200)

    def test_insufficient_titles_returns_502(self):
        app = create_app(
            title_generator=lambda t, c: (_ for _ in ()).throw(ValueError("Only 2 titles")),
            api_key="",
        )
        client = TestClient(app)
        res = client.post("/generate-titles", json={"topic": "Midnight Neon"})
        self.assertEqual(res.status_code, 502)


if __name__ == "__main__":
    unittest.main()
