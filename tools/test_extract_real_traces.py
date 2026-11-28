#!/usr/bin/env python3
"""Unit tests for tools/extract-real-traces.py using a tiny synthetic DeepSeek-V2 model."""

from __future__ import annotations

import importlib.util
import json
import re
import sys
import unittest
from pathlib import Path

import torch
from transformers import DeepseekV2Config, DeepseekV2ForCausalLM, GraniteMoeConfig, GraniteMoeForCausalLM

ROOT = Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("extract_real_traces", ROOT / "tools" / "extract-real-traces.py")
assert SPEC and SPEC.loader
MOD = importlib.util.module_from_spec(SPEC)
sys.modules["extract_real_traces"] = MOD
SPEC.loader.exec_module(MOD)


class TinyTokenizer:
    """Minimal deterministic whitespace/char tokenizer implementing the interface extract-real-traces uses."""

    bos_token_id = 0

    def __init__(self, vocab: list[str]) -> None:
        self.id_to_tok = ["<bos>"] + vocab
        self.tok_to_id = {t: i for i, t in enumerate(self.id_to_tok)}

    def __call__(self, text: str, return_tensors: str = "pt", add_special_tokens: bool = True) -> dict[str, torch.Tensor]:
        pieces = re.findall(r" ?\S+", text)
        ids = ([0] if add_special_tokens else []) + [self.tok_to_id.get(p, 1) for p in pieces]
        return {"input_ids": torch.tensor([ids], dtype=torch.long)}

    def decode(self, ids: list[int]) -> str:
        return "".join(self.id_to_tok[i] for i in ids)


class ExtractRealTracesV2Test(unittest.TestCase):
    def test_full_lifecycle_extraction_on_synthetic_deepseek_v2(self) -> None:
        torch.manual_seed(0)
        vocab = sorted({p for text in MOD.PROMPTS for p in re.findall(r" ?\S+", text)})
        tok = TinyTokenizer(vocab)
        cfg = DeepseekV2Config(
            vocab_size=len(tok.id_to_tok),
            hidden_size=32,
            intermediate_size=64,
            moe_intermediate_size=32,
            num_hidden_layers=3,
            num_attention_heads=4,
            num_key_value_heads=4,
            first_k_dense_replace=1,
            n_routed_experts=4,
            n_shared_experts=1,
            num_experts_per_tok=2,
            qk_nope_head_dim=4,
            qk_rope_head_dim=4,
            v_head_dim=8,
            kv_lora_rank=8,
            q_lora_rank=None,
            attn_implementation="eager",
        )
        model = DeepseekV2ForCausalLM(cfg)
        model.eval()
        spec = MOD.router_spec(cfg)
        layers = (1, 2)
        lens_layers = (0, 1, 2)

        prompts, load = MOD.trace_prompts(model, tok, spec, layers, lens_layers)
        self.assertEqual([p["text"] for p in prompts], list(MOD.PROMPTS))
        self.assertEqual(len(load), len(layers))

        for p in prompts:
            self.assertEqual("".join(p["tokens"]), p["text"])
            self.assertGreaterEqual(p["focus"], 0)
            self.assertLess(p["focus"], len(p["tokens"]))
            self.assertEqual(len(p["norms"]), cfg.num_hidden_layers)
            self.assertTrue(all(n > 0 for n in p["norms"]))

            self.assertEqual(len(p["attn"]), len(layers))
            for a in p["attn"]:
                self.assertEqual(len(a["mean"]), p["focus"] + 1)
                self.assertEqual(len(a["peak"]), p["focus"] + 1)
                self.assertAlmostEqual(sum(a["mean"]), 1.0, places=3)
                self.assertAlmostEqual(sum(a["peak"]), 1.0, places=3)
                self.assertGreaterEqual(a["peakHead"], 0)
                self.assertLess(a["peakHead"], cfg.num_attention_heads)
                self.assertGreaterEqual(a["bos"], 0.0)
                self.assertLessEqual(a["bos"], 1.0)

            self.assertEqual(len(p["lens"]), len(lens_layers))
            for lrec in p["lens"]:
                self.assertEqual(len(lrec["top"]), MOD.LENS_TOP_K)
                probs = [prob for _, prob in lrec["top"]]
                self.assertEqual(probs, sorted(probs, reverse=True))
                self.assertLessEqual(sum(probs), 1.001)
                self.assertGreaterEqual(lrec["h"], 0.0)

        payload = {
            "schemaVersion": 2,
            "modelId": "deepseek-ai/DeepSeek-V2-Lite",
            "revision": "0" * 40,
            "extractedAt": "2026-11-28",
            "numLayers": spec.num_layers,
            "numRouted": spec.num_routed,
            "numShared": spec.num_shared,
            "topK": spec.top_k,
            "scoring": spec.scoring,
            "normTopK": spec.norm_top_k,
            "layers": list(layers),
            "lensLayers": list(lens_layers),
            "prompts": prompts,
            "load": load,
        }
        js = MOD.render_js(payload)
        self.assertIn("window.RealMoETraces = data;", js)
        self.assertIn("window.RealTokenTraces = data;", js)
        self.assertLess(len(js.encode("utf-8")), MOD.MAX_BYTES)
        # Round-trip JSON sanity
        m = re.search(r"const data = freeze\((\{.*\})\);", js)
        self.assertIsNotNone(m)
        assert m is not None
        parsed = json.loads(m.group(1))
        self.assertEqual(parsed["schemaVersion"], 2)

    def test_granitemoe_extraction(self) -> None:
        torch.manual_seed(0)
        vocab = sorted({p for text in MOD.PROMPTS for p in re.findall(r" ?\S+", text)})
        tok = TinyTokenizer(vocab)
        cfg = GraniteMoeConfig(
            vocab_size=len(tok.id_to_tok),
            hidden_size=32,
            intermediate_size=64,
            num_hidden_layers=4,
            num_attention_heads=4,
            num_key_value_heads=2,
            num_local_experts=8,
            num_experts_per_tok=2,
            logits_scaling=2.0,
            attn_implementation="eager",
        )
        model = GraniteMoeForCausalLM(cfg)
        model.eval()
        spec = MOD.router_spec(cfg)
        self.assertEqual(spec.model_type, "granitemoe")
        self.assertEqual(spec.num_routed, 8)
        self.assertEqual(spec.top_k, 2)
        self.assertTrue(spec.norm_top_k)
        layers = MOD.spaced_layers(0, spec.num_layers - 1, 3)
        lens_layers = MOD.spaced_layers(0, spec.num_layers - 1, 4)
        prompts, load = MOD.trace_prompts(model, tok, spec, layers, lens_layers)
        self.assertEqual(len(prompts), len(MOD.PROMPTS))
        self.assertEqual(len(load), len(layers))
        for p in prompts:
            self.assertEqual(len(p["norms"]), 4)
            self.assertEqual(len(p["attn"]), len(layers))
            self.assertEqual(len(p["lens"]), len(lens_layers))


if __name__ == "__main__":
    unittest.main()
