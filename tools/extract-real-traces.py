#!/usr/bin/env python3
"""Extract real MoE router traces from an open model into shared/real-traces.js.

The MoE lab's "Real trace" view reads this file. It records what an open mixture-of-experts router
actually does on four short prompts, so the lab can show measured routing beside its simulated
DeepSeek-V4-Pro grid (384 experts) without conflating the two.

Default model: deepseek-ai/DeepSeek-V2-Lite (27 layers, layer 0 dense, layers 1-26 MoE with 64 routed
plus 2 shared experts, softmax router, greedy top-6, no top-k renormalisation). Fallback:
``--model allenai/OLMoE-1B-7B-0924`` (16 layers, 64 experts, top-8, no shared experts).

Both run on the native transformers classes (``trust_remote_code`` stays off), in eval mode under
``torch.no_grad()``, on CPU if no GPU is present. For each sampled layer a forward hook on the router
(``mlp.gate``) recomputes the full router softmax from the gate's own input and weight, then records:

- the top-k expert IDs, in descending gate probability;
- each chosen expert's share of the routed output, ``p_i / sum(top-k p)``, rounded to 3 decimals with
  largest-remainder rounding so the shares sum to exactly 1.000;
- ``m``, the router probability mass the top-k covers (the model's raw weights are ``share * m``);
- ``h``, the Shannon entropy of the full router distribution in bits (maximum ``log2(numRouted)``).

The hook cross-checks its top-k set against the router's own output for every token. Per-layer load
counts (tokens routed to each expert, summed over all prompts) are recorded too. The BOS token is run
through the model but left out of the traces.

Requirements: Python 3.11+, ``torch``, ``transformers`` with native ``deepseek_v2`` support (4.57 was
used), ``safetensors`` and ``huggingface_hub``. DeepSeek-V2-Lite's bf16 weights are 31.4 GB; CPU-only
extraction needs about that much free RAM and takes a few minutes. The site never loads the model: it
ships only the generated ``shared/real-traces.js``. Two runs on the same snapshot are byte-identical.

Usage::

    python tools/extract-real-traces.py --model-path C:/tmp/moe-models/deepseek-v2-lite \\
        --revision 604d5664dddd88a0433dbae533b7fe9472482de0
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import re
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import torch
import torch.nn.functional as F  # noqa: N812 (torch convention)
from transformers import AutoConfig, AutoModelForCausalLM, AutoTokenizer

LOG = logging.getLogger("extract-real-traces")

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "shared" / "real-traces.js"
DEFAULT_MODEL = "deepseek-ai/DeepSeek-V2-Lite"
PROMPTS: tuple[str, ...] = (
    "The cat sat on the mat",
    "The Eiffel Tower is in Paris.",
    "What's the weather in Paris?",
    "def fib(n): return n",
)
# Tracked token per canonical prompt for full-lifecycle attention, norm, and Logit Lens traces.
FOCUS_TOKENS: dict[str, str] = {
    "The cat sat on the mat": " sat",
    "The Eiffel Tower is in Paris.": " Paris",
    "What's the weather in Paris?": " Paris",
    "def fib(n): return n": " fib",
}
# Sampled layers per model family (0-based decoder indices; DeepSeek-V2-Lite layer 0 is dense).
DEFAULT_LAYERS: dict[str, tuple[int, ...]] = {
    "deepseek_v2": (1, 6, 13, 20, 26),
    "olmoe": (0, 4, 8, 12, 15),
}
DEFAULT_LENS_LAYERS: dict[str, tuple[int, ...]] = {
    "deepseek_v2": (0, 3, 6, 10, 13, 17, 20, 23, 26),
    "olmoe": (0, 2, 4, 6, 8, 10, 12, 14, 15),
}
SHARE_DECIMALS = 3
MASS_DECIMALS = 3
ENTROPY_DECIMALS = 2
NORM_DECIMALS = 2
LENS_TOP_K = 3
MAX_BYTES = 60_000


@dataclass(frozen=True)
class RouterSpec:
    """Router facts read from the model config, never assumed."""

    model_type: str
    num_layers: int
    num_routed: int
    num_shared: int
    top_k: int
    scoring: str
    norm_top_k: bool


@dataclass
class LayerCapture:
    """Router decisions for one layer during one forward pass."""

    ids: list[list[int]] = field(default_factory=list)
    probs: list[list[float]] = field(default_factory=list)
    mass: list[float] = field(default_factory=list)
    entropy: list[float] = field(default_factory=list)


def router_spec(config: Any) -> RouterSpec:
    """Read the router geometry from a transformers config."""
    model_type = str(config.model_type)
    if model_type == "deepseek_v2":
        if getattr(config, "topk_method", "greedy") != "greedy":
            raise ValueError(f"unsupported topk_method {config.topk_method!r}; only greedy is reproduced")
        if getattr(config, "scoring_func", "softmax") != "softmax":
            raise ValueError(f"unsupported scoring_func {config.scoring_func!r}")
        return RouterSpec(
            model_type=model_type,
            num_layers=int(config.num_hidden_layers),
            num_routed=int(config.n_routed_experts),
            num_shared=int(config.n_shared_experts or 0),
            top_k=int(config.num_experts_per_tok),
            scoring="softmax",
            norm_top_k=bool(config.norm_topk_prob),
        )
    if model_type == "olmoe":
        return RouterSpec(
            model_type=model_type,
            num_layers=int(config.num_hidden_layers),
            num_routed=int(config.num_experts),
            num_shared=0,
            top_k=int(config.num_experts_per_tok),
            scoring="softmax",
            norm_top_k=bool(getattr(config, "norm_topk_prob", False)),
        )
    if model_type == "granitemoe":
        return RouterSpec(
            model_type=model_type,
            num_layers=int(config.num_hidden_layers),
            num_routed=int(config.num_local_experts),
            num_shared=0,
            top_k=int(config.num_experts_per_tok),
            scoring="softmax",
            norm_top_k=True,
        )
    raise ValueError(f"unsupported model_type {model_type!r}")


def router_module(layer_mod: Any, model_type: str) -> torch.nn.Module:
    """Locate the linear router gate module inside a decoder layer."""
    if model_type == "granitemoe":
        return layer_mod.block_sparse_moe.router.layer
    return layer_mod.mlp.gate


def spaced_layers(start: int, end_inclusive: int, count: int) -> tuple[int, ...]:
    """Pick up to `count` evenly spaced ascending layer indices in [start, end_inclusive]."""
    span = end_inclusive - start
    if span <= 0 or count <= 1:
        return (start,)
    n = min(count, span + 1)
    return tuple(sorted({start + round(i * span / (n - 1)) for i in range(n)}))


def largest_remainder(values: list[float], decimals: int) -> list[float]:
    """Round non-negative values that sum to 1 so the rounded values sum to exactly 1."""
    scale = 10**decimals
    raw = [v * scale for v in values]
    floors = [math.floor(r) for r in raw]
    short = scale - sum(floors)
    order = sorted(range(len(raw)), key=lambda i: (raw[i] - floors[i], -i), reverse=True)
    for i in order[:short]:
        floors[i] += 1
    return [f / scale for f in floors]


def entropy_bits(scores: torch.Tensor) -> torch.Tensor:
    """Shannon entropy in bits of each row of a probability matrix."""
    safe = scores.clamp_min(1e-30)
    return -(scores * safe.log2()).sum(dim=-1)


def make_hook(spec: RouterSpec, layer: int, sink: dict[int, LayerCapture]) -> Any:
    """Forward hook that recomputes the router softmax and records the top-k decision."""

    def hook(module: torch.nn.Module, inputs: tuple[torch.Tensor, ...], output: Any) -> None:
        hidden = inputs[0].reshape(-1, inputs[0].shape[-1])
        weight = module.weight
        assert isinstance(weight, torch.Tensor)
        logits = F.linear(hidden.float(), weight.float())
        scores = logits.softmax(dim=-1)
        top_p, top_i = torch.topk(scores, k=spec.top_k, dim=-1, sorted=True)
        own_ids = next((t for t in (output if isinstance(output, tuple) else (output,))
                        if isinstance(t, torch.Tensor) and not t.is_floating_point()), None)
        if own_ids is not None:
            mine = torch.sort(top_i, dim=-1).values
            theirs = torch.sort(own_ids.reshape(mine.shape), dim=-1).values
            if not torch.equal(mine, theirs):
                raise RuntimeError(f"layer {layer}: recomputed top-{spec.top_k} differs from the router's own output")
        cap = sink.setdefault(layer, LayerCapture())
        cap.ids.extend(top_i.tolist())
        cap.probs.extend(top_p.tolist())
        cap.mass.extend(top_p.sum(dim=-1).tolist())
        cap.entropy.extend(entropy_bits(scores).tolist())

    return hook


def token_route(cap: LayerCapture, pos: int) -> dict[str, Any]:
    """Compact per-token, per-layer record."""
    probs = cap.probs[pos]
    mass = sum(probs)
    return {
        "e": cap.ids[pos],
        "w": largest_remainder([p / mass for p in probs], SHARE_DECIMALS),
        "m": round(cap.mass[pos], MASS_DECIMALS),
        "h": round(cap.entropy[pos], ENTROPY_DECIMALS),
    }


def resolve_focus_index(text: str, tokens: list[str]) -> int:
    """Resolve the 0-based index (excluding BOS) of the tracked focus token for a prompt."""
    wanted = FOCUS_TOKENS.get(text)
    if wanted:
        for i, tok in enumerate(tokens):
            if tok == wanted:
                return i
        stripped = wanted.strip()
        for i, tok in enumerate(tokens):
            if stripped and tok.strip() == stripped:
                return i
        # If a tokenizer splits the tracked word (e.g., " Paris" -> " Par" + "is"), track its leading piece.
        for i, tok in enumerate(tokens):
            piece = tok.strip()
            if len(piece) >= 3 and stripped.startswith(piece):
                return i
    return max(0, len(tokens) - 1)


def focus_attention_record(attn_layer: torch.Tensor, skip: int, focus: int) -> dict[str, Any]:
    """Causal attention from the focus token to visible tokens [skip .. skip + focus]."""
    # attn_layer: [batch=1, num_heads, seq, seq]
    row = attn_layer[0, :, skip + focus, : skip + focus + 1].float()
    bos_mass = float(row[:, :skip].sum(dim=-1).mean().item()) if skip > 0 else 0.0
    vis = row[:, skip:]  # [num_heads, focus + 1]
    vis_sums = vis.sum(dim=-1, keepdim=True).clamp_min(1e-12)
    vis_norm = vis / vis_sums
    mean_w = vis_norm.mean(dim=0)
    mean_norm = (mean_w / mean_w.sum().clamp_min(1e-12)).tolist()
    # Pick the head with highest non-BOS concentration (lowest entropy over visible tokens).
    head_ent = entropy_bits(vis_norm)
    peak_head = int(torch.argmin(head_ent).item())
    peak_norm = vis_norm[peak_head].tolist()
    return {
        "mean": largest_remainder(mean_norm, SHARE_DECIMALS),
        "peakHead": peak_head,
        "peak": largest_remainder(peak_norm, SHARE_DECIMALS),
        "bos": round(bos_mass, MASS_DECIMALS),
    }


def logit_lens_record(model: Any, tokenizer: Any, hidden: torch.Tensor) -> dict[str, Any]:
    """Project a single residual vector through the model's final norm and LM head."""
    norm_mod = model.model.norm
    lm_head = model.lm_head
    logits_scaling = float(getattr(model.config, "logits_scaling", 1.0) or 1.0)
    with torch.no_grad():
        h = hidden.unsqueeze(0).to(device=norm_mod.weight.device, dtype=norm_mod.weight.dtype)
        normed = norm_mod(h)
        logits = lm_head(normed).float().squeeze(0) / logits_scaling
        probs = logits.softmax(dim=-1)
        top_p, top_i = torch.topk(probs, k=LENS_TOP_K, dim=-1, sorted=True)
        h_bits = float(entropy_bits(probs).item())
    top = [[tokenizer.decode([int(tid)]), round(float(p), SHARE_DECIMALS)] for tid, p in zip(top_i.tolist(), top_p.tolist())]
    return {"top": top, "h": round(h_bits, ENTROPY_DECIMALS)}


Traces = tuple[list[dict[str, Any]], list[list[int]]]


def trace_prompts(
    model: Any,
    tokenizer: Any,
    spec: RouterSpec,
    layers: tuple[int, ...],
    lens_layers: tuple[int, ...] = (),
) -> Traces:
    """Run every prompt and collect MoE routes, causal attention, residual norms, and Logit Lens."""
    load = [[0] * spec.num_routed for _ in layers]
    prompts: list[dict[str, Any]] = []
    for text in PROMPTS:
        sink: dict[int, LayerCapture] = {}
        handles = [
            router_module(model.model.layers[n], spec.model_type).register_forward_hook(make_hook(spec, n, sink))
            for n in layers
        ]
        try:
            enc = tokenizer(text, return_tensors="pt", add_special_tokens=True)
            with torch.no_grad():
                out = model(**enc, use_cache=False, output_attentions=True, output_hidden_states=True)
        finally:
            for h in handles:
                h.remove()
        ids = enc["input_ids"][0].tolist()
        skip = 1 if tokenizer.bos_token_id is not None and ids and ids[0] == tokenizer.bos_token_id else 0
        tokens = [tokenizer.decode([t]) for t in ids[skip:]]
        focus = resolve_focus_index(text, tokens)
        routes = [[token_route(sink[n], pos) for n in layers] for pos in range(skip, len(ids))]
        for li, n in enumerate(layers):
            for pos in range(skip, len(ids)):
                for e in sink[n].ids[pos]:
                    load[li][e] += 1
        # Hidden states: index 0 is embeddings, 1..num_layers are post-layer residual vectors.
        layer_states = out.hidden_states[1:]
        norms = [round(float(hs[0, skip + focus].float().norm().item()), NORM_DECIMALS) for hs in layer_states]
        attn = [focus_attention_record(out.attentions[n], skip, focus) for n in layers]
        lens = [logit_lens_record(model, tokenizer, layer_states[n][0, skip + focus]) for n in lens_layers]
        prompts.append({
            "text": text,
            "tokens": tokens,
            "focus": focus,
            "routes": routes,
            "norms": norms,
            "attn": attn,
            "lens": lens,
        })
        LOG.info("traced %r: %d tokens (focus=%r @ %d)", text, len(tokens), tokens[focus], focus)
    return prompts, load


def render_js(payload: dict[str, Any]) -> str:
    """Deterministic classic script: window.RealMoETraces & window.RealTokenTraces (and module.exports)."""
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    return (
        "/* Generated by tools/extract-real-traces.py. Do not edit by hand; re-run the extractor.\n"
        f"   Measured full-lifecycle traces from {payload['modelId']} @ {payload['revision'][:7]}, extracted "
        f"{payload['extractedAt']}.\n"
        f"   {payload['numRouted']} routed + {payload['numShared']} shared experts, top-{payload['topK']}. "
        "This is NOT DeepSeek-V4-Pro (384 experts, 61 layers); the labs label it separately.\n"
        "   routes: {e: expert IDs, w: share of routed output, m: top-k mass, h: router entropy (bits)}.\n"
        "   norms: focus-token L2 residual norm per layer. attn: causal focus-token attention (mean & peakHead).\n"
        "   lens: Logit Lens top-3 predictions [token, prob] and entropy (bits) at lensLayers. */\n"
        "(function () {\n"
        "  'use strict';\n"
        "  const freeze = o => {\n"
        "    if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }\n"
        "    return o;\n"
        "  };\n"
        f"  const data = freeze({body});\n"
        "  if (typeof module !== 'undefined' && module.exports) module.exports = data;\n"
        "  if (typeof window !== 'undefined') {\n"
        "    window.RealMoETraces = data;\n"
        "    window.RealTokenTraces = data;\n"
        "  }\n"
        "})();\n"
    )


def parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--model", default=DEFAULT_MODEL, help="Hugging Face model id recorded in the output")
    p.add_argument("--model-path", type=Path, help="local snapshot directory (default: download --model)")
    p.add_argument("--revision", required=True, help="exact commit SHA of the snapshot, recorded in the output")
    p.add_argument("--layers", type=lambda s: tuple(int(x) for x in s.split(",")), help="comma-separated MoE/attention layer indices")
    p.add_argument("--lens-layers", type=lambda s: tuple(int(x) for x in s.split(",")), help="comma-separated Logit Lens layer indices")
    p.add_argument("--date", help="extraction date, YYYY-MM-DD (default: today, UTC)")
    p.add_argument("--out", type=Path, default=DEFAULT_OUT)
    return p.parse_args(argv)


SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def snapshot_revisions(path: Path) -> set[str]:
    """Commit SHAs a local snapshot declares: its directory name, or huggingface_hub download metadata."""
    found = {path.name} if SHA_RE.match(path.name) else set()
    for meta in (path / ".cache" / "huggingface" / "download").glob("*.metadata"):
        lines = meta.read_text(encoding="utf-8", errors="replace").strip().splitlines()
        first = lines[0].strip() if lines else ""
        if SHA_RE.match(first):
            found.add(first)
    return found


def check_revision(model_path: Path | None, revision: str) -> None:
    """Refuse a --revision that the local snapshot contradicts, so recorded provenance is not a guess."""
    if not SHA_RE.match(revision):
        raise SystemExit(f"--revision must be a 40-character commit SHA, got {revision!r}")
    if model_path is None:
        return
    declared = snapshot_revisions(model_path)
    if not declared:
        LOG.warning("cannot verify --revision against %s (no snapshot SHA or hub metadata found)", model_path)
    elif declared != {revision}:
        raise SystemExit(f"--revision {revision} does not match the snapshot at {model_path}: {sorted(declared)}")


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)
    check_revision(args.model_path, args.revision)
    source = str(args.model_path) if args.model_path else args.model
    revision = None if args.model_path else args.revision
    torch.manual_seed(0)
    torch.use_deterministic_algorithms(True, warn_only=True)

    config = AutoConfig.from_pretrained(source, revision=revision, trust_remote_code=False)
    spec = router_spec(config)
    moe_from = int(getattr(config, "first_k_dense_replace", 0))
    layers = args.layers or DEFAULT_LAYERS.get(spec.model_type) or spaced_layers(moe_from, spec.num_layers - 1, 5)
    lens_layers = args.lens_layers or DEFAULT_LENS_LAYERS.get(spec.model_type) or spaced_layers(0, spec.num_layers - 1, 9)
    bad = [n for n in layers if n < moe_from or n >= spec.num_layers]
    if bad:
        raise SystemExit(f"layers {bad} are not MoE layers (MoE layers are {moe_from}..{spec.num_layers - 1})")
    bad_lens = [n for n in lens_layers if n < 0 or n >= spec.num_layers]
    if bad_lens:
        raise SystemExit(f"lens-layers {bad_lens} out of range 0..{spec.num_layers - 1}")
    LOG.info("model %s: %s, layers %s, lens_layers %s", args.model, spec, layers, lens_layers)

    tokenizer = AutoTokenizer.from_pretrained(  # type: ignore[no-untyped-call]
        source, revision=revision, trust_remote_code=False
    )
    model = AutoModelForCausalLM.from_pretrained(
        source,
        revision=revision,
        trust_remote_code=False,
        torch_dtype=torch.bfloat16,
        low_cpu_mem_usage=True,
        attn_implementation="eager",
    )
    model.eval()  # type: ignore[no-untyped-call]

    prompts, load = trace_prompts(model, tokenizer, spec, layers, lens_layers)
    payload = {
        "schemaVersion": 2,
        "modelId": args.model,
        "revision": args.revision,
        "extractedAt": args.date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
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
    js = render_js(payload)
    size = len(js.encode("utf-8"))
    if size >= MAX_BYTES:
        raise SystemExit(f"{args.out} would be {size} bytes, over the {MAX_BYTES} byte budget")
    args.out.write_text(js, encoding="utf-8", newline="\n")
    LOG.info("wrote %s (%d bytes)", args.out, size)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
