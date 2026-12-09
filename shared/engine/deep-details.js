/* Structured engineering details, equations, specs, citations, and unified glossary.
   Works over HTTP, offline file://, and node --test. */
(function (root) {
  'use strict';
  const data = {
  "steps": {
    "1.1": {
      "id": "1.1",
      "title": "Pool the sources",
      "prose": "Crawled web pages, code, books, papers, math and many languages are pooled into one stream. Anthropic’s recent system cards describe the mix as public web data, licensed data, data from users who opted in, and data generated internally. They don’t publish proportions or totals.",
      "specs": [
        {
          "dt": "Pretraining tokens",
          "dd": "33T",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        },
        {
          "dt": "Claude’s data volume",
          "dd": "Not published",
          "rep": false,
          "unk": true,
          "src": "Anthropic"
        }
      ]
    },
    "1.2": {
      "id": "1.2",
      "title": "Remove duplicates",
      "prose": "One common approach uses MinHash signatures to find and remove near-duplicate documents. Deduplication reduces repeated exposure, memorized output and wasted compute; it does not eliminate memorization. Claude’s exact deduplication pipeline is not published.",
      "eq": "sig  = minhash(shingles(doc))\nkeep = not lsh_index.has_near_duplicate(sig)",
      "specs": [
        {
          "dt": "Method",
          "dd": "MinHash + LSH",
          "rep": false,
          "unk": false,
          "src": "Lee et al., 2021"
        }
      ],
      "lab": {
        "id": "dedupe",
        "label": "Deduplication (MinHash LSH)"
      }
    },
    "1.3": {
      "id": "1.3",
      "title": "Filter and mix",
      "prose": "Data pipelines use filters to reduce spam, boilerplate, low-quality text and personal data, then adjust the source mix. These filters are imperfect. The drawing illustrates this process; Claude’s exact filters and mixture weights are not published.",
      "specs": [
        {
          "dt": "Mixture weights",
          "dd": "Not published",
          "rep": false,
          "unk": true,
          "src": "Anthropic"
        }
      ]
    },
    "2.1": {
      "id": "2.1",
      "title": "Byte-pair encoding",
      "prose": "When training a byte-level BPE tokenizer, frequent adjacent byte sequences are merged to build a vocabulary. Encoding new text applies those learned merge rules. Common words can form one piece with a leading space; DeepSeek‑V4‑Pro’s tokenizer makes “ Paris” one token, ID 11111.",
      "eq": "ids = tokenizer.encode(\"is in Paris.\")\n# [278, 295, 11111, 16]   DeepSeek‑V4‑Pro IDs",
      "specs": [
        {
          "dt": "Algorithm",
          "dd": "Byte-level BPE",
          "rep": false,
          "unk": false,
          "src": "Sennrich et al., 2016; Radford et al., 2019"
        }
      ],
      "lab": {
        "id": "bpe",
        "label": "Tokenization (BPE)"
      }
    },
    "2.2": {
      "id": "2.2",
      "title": "A fixed vocabulary",
      "prose": "Every ID points at one row of a table the model learns. A bigger vocabulary can shorten average sequences, but requires a bigger table.",
      "specs": [
        {
          "dt": "Vocabulary",
          "dd": "129,280",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "Fable 5.2 tokenizer",
          "dd": "Introduced with Opus 4.7",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        },
        {
          "dt": "Tokens vs. older Claude",
          "dd": "≈ 30% more than before Opus 4.7",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    },
    "2.3": {
      "id": "2.3",
      "title": "Images take another road",
      "prose": "Claude processes image inputs as visual patches. This drawing represents patch encodings as vectors alongside text; its encoder layout is illustrative, because Anthropic does not publish the full vision architecture.",
      "specs": [
        {
          "dt": "Image input",
          "dd": "Supported",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    },
    "3.1": {
      "id": "3.1",
      "title": "Forward, in parallel",
      "prose": "A batch of sequences flows up the tower at once. A causal mask lets position n see only positions ≤ n, so every position in every sequence is its own prediction problem.",
      "specs": [
        {
          "dt": "Total parameters",
          "dd": "1.6T",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        },
        {
          "dt": "Active per token",
          "dd": "49B",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        },
        {
          "dt": "Claude’s size",
          "dd": "Not published",
          "rep": false,
          "unk": true,
          "src": "Anthropic"
        }
      ]
    },
    "3.2": {
      "id": "3.2",
      "title": "Score the guess",
      "prose": "After “…the Eiffel Tower is in”, the loss is the negative log of the probability given to “ Paris”. A multi-token-prediction head also predicts the token after that, which adds training signal at every position.",
      "eq": "loss = cross_entropy(logits[:, :-1], ids[:, 1:]) + λ · mtp_loss",
      "specs": [
        {
          "dt": "MTP depth",
          "dd": "1 extra token",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        }
      ],
      "lab": {
        "id": "loss",
        "label": "Cross-Entropy Loss & Gradients"
      }
    },
    "3.3": {
      "id": "3.3",
      "title": "Update the weights",
      "prose": "Gradients flow back through the active computation, and the optimizer updates the model’s trainable weights. DeepSeek‑V4 uses Muon for most matrices and AdamW for embeddings, the output head, norms and the mHC static biases and gating factors. The report mentions an existing FP8 training framework but does not detail the pretraining precision; later, during post-training, quantization-aware training (QAT) prepares the FP4 expert weights of the released model.",
      "specs": [
        {
          "dt": "Optimizer",
          "dd": "Muon + AdamW",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        },
        {
          "dt": "Pretraining precision",
          "dd": "FP8 mixed (not detailed in the report)",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper mentions an existing FP8 training framework"
        },
        {
          "dt": "Released expert weights",
          "dd": "FP4 via QAT",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        }
      ],
      "lab": {
        "id": "optimizer",
        "label": "Muon vs AdamW"
      }
    },
    "3.4": {
      "id": "3.4",
      "title": "Stretch the context",
      "prose": "Training extends context in stages, 4K → 16K → 64K → 1M, with sparse attention from 64K. In the representative config, rotary position frequencies are rescaled from the 65,536 window (YaRN, ×16) so attention can reach 1,048,576 positions.",
      "eq": "max_positions = 65_536 × 16 = 1_048_576",
      "specs": [
        {
          "dt": "Context, representative",
          "dd": "65,536 → 1,048,576",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "Fable 5.2 context",
          "dd": "1M tokens",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ],
      "asof": "Prices and limits as of 23 November 2026. Scope note as of December 2026: DeepSeek‑V4‑Pro‑0813 is generally available and drafts with a DSpark speculative-decoding module rather than MTP; the figures here follow the V4 paper and the Preview config. DeepSeek‑V4.1‑Flash, a multimodal model, now exists. Dr. GRPO is a GRPO variant that drops the standard-deviation and length normalization. In GRPO code the “KL” term is a sampled estimator, and the common k3 form used as a loss does not give the KL gradient; this describes generic GRPO practice, not DeepSeek‑V4’s own runs. Claude’s API is stateless by default, except opt-in message threads (beta), which hold conversation state on the server. Sparse-autoencoder (SAE) features are interpretive hypotheses, not ground truth.",
      "lab": {
        "id": "yarn",
        "label": "YaRN Context Extension"
      }
    },
    "4.1": {
      "id": "4.1",
      "title": "Imitate",
      "prose": "Supervised fine-tuning trains on curated demonstrations: conversations, tool calls, worked solutions. It uses the pretraining loss on much better data."
    },
    "4.2": {
      "id": "4.2",
      "title": "Try, grade, reinforce",
      "prose": "For a prompt with a checkable answer, the policy samples a group of attempts. Verifiers grade them: the tests pass, the final answer matches. Each score is compared with the group’s mean, so no separate value model is needed. Rewarding correct answers is also how a model learns to think before it answers.",
      "eq": "A_i = (r_i − mean(r)) / (std(r) + ε_std)\nθ  ← θ + η · ∇ Σ_i A_i · log π_θ(attempt_i)\n# ε_std > 0 avoids division by zero; equal rewards give A_i = 0\n# simplified: GRPO also clips π_θ / π_old to 1 ± ε, PPO-style",
      "specs": [
        {
          "dt": "Method",
          "dd": "GRPO",
          "rep": false,
          "unk": false,
          "src": "Shao et al., 2024"
        },
        {
          "dt": "Group of 8 in the drawing",
          "dd": "Illustrative",
          "rep": false,
          "unk": false,
          "src": "—"
        }
      ],
      "lab": {
        "id": "grpo",
        "label": "GRPO Group Verifier"
      }
    },
    "4.3": {
      "id": "4.3",
      "title": "Principles as feedback",
      "prose": "Anthropic’s Constitutional AI writes down a set of principles. The model critiques and compares responses against them, and that AI feedback trains a preference model used alongside human feedback.",
      "specs": [
        {
          "dt": "Method",
          "dd": "Constitutional AI (RLAIF)",
          "rep": false,
          "unk": false,
          "src": "Bai et al., 2022"
        }
      ]
    },
    "4.4": {
      "id": "4.4",
      "title": "Stay near the anchor",
      "prose": "A KL penalty discourages divergence from the frozen starting model; it does not guarantee that reward hacking is prevented. This is the RLHF-style leash of the Constitutional AI approach above. DeepSeek‑V4’s report does not say whether its specialist GRPO runs use one: it keeps GRPO settings “closely aligned” with DeepSeek’s earlier work, whose GRPO did include a KL term. The report’s only explicit KL is the reverse KL used to distill those specialists into one model on-policy.",
      "specs": [
        {
          "dt": "Recipe, representative",
          "dd": "SFT → GRPO per domain → distillation",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        },
        {
          "dt": "Claude’s recipe",
          "dd": "Not published in detail",
          "rep": false,
          "unk": true,
          "src": "Anthropic"
        }
      ],
      "lab": {
        "id": "kl",
        "label": "KL Reference Penalty"
      }
    },
    "5.1": {
      "id": "5.1",
      "title": "Evaluate",
      "prose": "Capability suites, agentic tasks and dangerous-capability evaluations (cyber, biology, autonomy) run on the final checkpoint. Anthropic publishes the results in a system card.",
      "specs": [
        {
          "dt": "Framework",
          "dd": "Responsible Scaling Policy",
          "rep": false,
          "unk": false,
          "src": "Anthropic"
        }
      ]
    },
    "5.2": {
      "id": "5.2",
      "title": "Red-team, then set safeguards",
      "prose": "Internal and external red teams hunt for jailbreaks and misuse. Under the Responsible Scaling Policy, higher capability requires stronger safeguards before deployment."
    },
    "5.3": {
      "id": "5.3",
      "title": "Ship with classifiers",
      "prose": "Deployed models run with safety classifiers beside them. On Fable 5.2 a classifier can end a reply with stop_reason: \"refusal\" and a stop_details category, such as cyber.",
      "eq": "if (resp.stop_reason === \"refusal\")\n  handle(resp.stop_details.category)",
      "specs": [
        {
          "dt": "Refusal signal",
          "dd": "HTTP 200 · \"refusal\"",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ],
      "lab": {
        "id": "handover",
        "label": "Training → Frozen Release Handover"
      }
    },
    "6.1": {
      "id": "6.1",
      "title": "One call",
      "prose": "Your app sends one stateless HTTPS request carrying the model name, tool definitions, system prompt and messages.",
      "eq": "POST /v1/messages\n{ \"model\": \"claude-fable-5-2\",\n  \"max_tokens\": 64000, \"stream\": true,\n  \"cache_control\": { \"type\": \"ephemeral\" },\n  \"tools\": [ get_weather ],\n  \"system\": \"…\",\n  \"messages\": [{ \"role\": \"user\",\n    \"content\": \"What’s the weather in Paris right now?\" }] }",
      "specs": [
        {
          "dt": "Request body",
          "dd": "Abridged",
          "rep": false,
          "unk": false,
          "src": "Illustrative"
        },
        {
          "dt": "Price",
          "dd": "$8 in · $40 out / MTok",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        },
        {
          "dt": "Max output",
          "dd": "128K tokens",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ],
      "asof": "Prices and limits as of 23 November 2026."
    },
    "6.2": {
      "id": "6.2",
      "title": "Rendered in a fixed order",
      "prose": "Tools, then system, then messages are rendered through the chat template into one token sequence. Enabled prompt caching can reuse an eligible identical prefix at a cache boundary, so stable content goes first.",
      "specs": [
        {
          "dt": "Render order",
          "dd": "tools → system → messages",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    },
    "6.3": {
      "id": "6.3",
      "title": "The same tokenizer",
      "prose": "The prompt is cut by the same tokenizer the model was trained with, so “ Paris” gets the same ID it had in stage 2. That ID, 11111, is DeepSeek‑V4‑Pro’s; Claude uses its own tokenizer, which Anthropic doesn’t publish."
    },
    "6.4": {
      "id": "6.4",
      "title": "Check the prefix cache",
      "prose": "With prompt caching enabled, a matching prefix of at least 512 tokens can be reused at a cache boundary while its entry remains available. This drawing assumes those conditions. The first eligible request writes the cache; later hits read it. The default minimum lifetime is 5 minutes, refreshed on use.",
      "specs": [
        {
          "dt": "Cache read",
          "dd": "$0.20 / MTok",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        },
        {
          "dt": "5-minute cache write",
          "dd": "$10 / MTok",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        },
        {
          "dt": "Uncached input",
          "dd": "$8 / MTok",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        },
        {
          "dt": "Minimum prefix, Fable 5.2",
          "dd": "512 tokens",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ],
      "asof": "Prices and limits as of 23 November 2026."
    },
    "7.1": {
      "id": "7.1",
      "title": "Look up a vector",
      "prose": "The ID selects one row of the embedding table: a lookup, not a multiplication. Out comes a vector of 7,168 numbers. DeepSeek‑V4 copies it into four parallel residual streams (4 × 7,168) that run up the tower and merge before the output head.",
      "eq": "h = E[11111]        # float[7168]",
      "specs": [
        {
          "dt": "Hidden size",
          "dd": "7,168",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "Embedding table",
          "dd": "129,280 × 7,168",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        }
      ],
      "lab": {
        "id": "steering",
        "label": "Logit Lens & Causal Steering"
      }
    },
    "7.2": {
      "id": "7.2",
      "title": "Attend, sparsely",
      "prose": "RMSNorm rescales a copy of the vector, then causal attention uses only permitted current and earlier positions. In DeepSeek‑V4, compressed sparse attention (CSA) selects compressed entries with a lightweight indexer, while heavily compressed attention (HCA) reads more heavily compressed summaries without that selection step. Both also read a recent-token window. RoPE rotates part of each query and key to encode position.",
      "eq": "blocks = topk(indexer(q, kv_compressed), k=1024)\nout    = attend(q, kv_compressed[blocks] ∪ kv[-128:])",
      "specs": [
        {
          "dt": "Query heads",
          "dd": "128",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "CSA top-k entries",
          "dd": "1,024",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "Sliding window",
          "dd": "128 tokens",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "V4-Pro stored KV at 1M",
          "dd": "≈ 10% of V3.2’s",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        }
      ],
      "lab": {
        "id": "kv",
        "label": "Attention, RoPE & KV Cache"
      }
    },
    "7.3": {
      "id": "7.3",
      "title": "Route to 6 of 384 experts",
      "prose": "A router scores 384 expert networks and keeps the top 6, and one shared expert always runs. Their outputs are weighted and summed. That’s why only 49B of the 1.6T parameters touch this token. The first 3 MoE layers pick their experts by a fixed hash of the token instead.",
      "eq": "out = shared(x) + Σ_{j ∈ selected} g_j · expert_j(x)\ng_j = 2.5 · s_j / Σ_{k ∈ selected} s_k\n# s_j = sqrt(softplus(router_j(x))); load-balance bias selects experts only",
      "specs": [
        {
          "dt": "Experts",
          "dd": "384 routed + 1 shared",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "Active per token",
          "dd": "6 routed",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        },
        {
          "dt": "First layers",
          "dd": "Hash routing",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        }
      ],
      "lab": {
        "id": "moe",
        "label": "Expert Router (384 Experts)"
      }
    },
    "7.4": {
      "id": "7.4",
      "title": "Add back, sixty-one times",
      "prose": "Each sub-block’s output is added back to the stream, and the layer repeats 61 times with different weights each time: a stack, not a loop. The drawing keeps one stream for clarity; DeepSeek‑V4 widens it into four parallel streams mixed by learned doubly-stochastic matrices (manifold-constrained hyper-connections)*.",
      "eq": "for layer in layers:\n    h = h + layer.attn(rmsnorm(h))\n    h = h + layer.moe(rmsnorm(h))",
      "specs": [
        {
          "dt": "Layers",
          "dd": "61",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4‑Pro config"
        }
      ],
      "lab": {
        "id": "mix",
        "label": "4-Stream mHC Residual"
      }
    },
    "7.5": {
      "id": "7.5",
      "title": "Score the vocabulary",
      "prose": "Before the output head, the four hyper-connection streams merge through a learned reduction back to one 7,168-dimensional vector*. A final RMSNorm (preserving shape) and the LM head turn that vector into 129,280 logits, one per token, and softmax makes them probabilities. In the representative design, a small multi-token-prediction head sharing the output head also drafts the token after next, which serving can use to speculate*.",
      "eq": "h = merge_4_to_1(streams)           # 4 × 7,168 → 7,168*\np = softmax(W_out · rmsnorm(h))     # 129,280 probabilities",
      "specs": [
        {
          "dt": "After “ Paris”",
          "dd": "“ right” 0.31",
          "rep": false,
          "unk": false,
          "src": "Illustrative"
        }
      ]
    },
    "8.1": {
      "id": "8.1",
      "title": "Parallel, often compute-bound",
      "prose": "Prefill computes prompt representations without learning or backpropagation. Parallel matrix operations often keep accelerators busy. Prompt length, reused cache state, scheduling and any generated reasoning all affect time to the first visible answer token.",
      "lab": {
        "id": "pd",
        "label": "Prefill / Decode Disaggregation"
      }
    },
    "8.2": {
      "id": "8.2",
      "title": "Fill the KV cache",
      "prose": "Each layer caches attention state to avoid repeating earlier computation. DeepSeek‑V4 combines compressed entries with a recent-token window; its cache does not retain one permanent entry per token. It stores the positional dimensions in BF16 and the rest in FP8.",
      "specs": [
        {
          "dt": "KV storage",
          "dd": "FP8 + BF16 RoPE dims",
          "rep": true,
          "unk": false,
          "src": "DeepSeek‑V4 paper"
        }
      ],
      "lab": {
        "id": "roof",
        "label": "GB200 3-Bound Roofline"
      }
    },
    "8.3": {
      "id": "8.3",
      "title": "Batched with strangers",
      "prose": "In the common serving design illustrated here, a scheduler re-forms batches at each iteration, admitting work as memory and compute allow. Finished requests can leave independently. Continuous batching and paged KV storage are published techniques; Claude’s scheduler and cache layout are not published.",
      "specs": [
        {
          "dt": "Batching",
          "dd": "Continuous",
          "rep": false,
          "unk": false,
          "src": "Yu et al., OSDI 2022"
        },
        {
          "dt": "Cache memory",
          "dd": "Paged blocks",
          "rep": false,
          "unk": false,
          "src": "Kwon et al., SOSP 2023"
        }
      ]
    },
    "9.1": {
      "id": "9.1",
      "title": "Effort sets the depth",
      "prose": "You don’t set a separate thinking-token budget. You set effort, from low to max, and the model decides whether and how much to think. Effort also affects answer and tool-call tokens. For Fable 5.2, Anthropic suggests starting at high.",
      "specs": [
        {
          "dt": "Effort levels",
          "dd": "low → max",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    },
    "9.2": {
      "id": "9.2",
      "title": "Readable reasoning is summarized",
      "prose": "Raw reasoning is never returned as readable text. Thinking blocks include an encrypted signature and, by default, an empty readable field (display: \"omitted\"); \"summarized\" returns a summary. Pass complete thinking blocks back unchanged during tool loops. Thinking is billed the same in either display mode.",
      "eq": "thinking: { type: \"adaptive\", display: \"summarized\" }"
    },
    "9.3": {
      "id": "9.3",
      "title": "Reasoning picks the tool",
      "prose": "Here the model works out that it can’t know today’s weather and should call get_weather. Every reasoning step attends over the KV cache, “ Paris” included."
    },
    "10.1": {
      "id": "10.1",
      "title": "Memory-bound",
      "prose": "Basic decode often spends much of its time reading active weights and selected cached history from memory. The bottleneck depends on hardware, batch size and context length. Decode speed is measured in tokens per second; sparse experts and compressed caches can reduce the work."
    },
    "10.2": {
      "id": "10.2",
      "title": "Sample",
      "prose": "The model produces a probability distribution over possible next tokens. Sampling selects one token from that distribution, which becomes the next step in the generated reasoning, tool call or answer. The exact sampling policy for Fable 5.2 is controlled by the model provider.",
      "lab": {
        "id": "sampler",
        "label": "Temperature & Sampling"
      }
    },
    "10.3": {
      "id": "10.3",
      "title": "Draft, then verify",
      "prose": "A cheap draft proposes the next token or two, and the next pass of the big model checks them in parallel. In the representative design the draft comes from the MTP head*. When a draft is accepted, one target pass verifies two tokens; the net speedup depends on draft cost and acceptance rate. Anthropic doesn’t publish how Claude is served.",
      "specs": [
        {
          "dt": "Technique",
          "dd": "Speculative decoding",
          "rep": false,
          "unk": false,
          "src": "Leviathan et al., 2023"
        }
      ]
    },
    "10.4": {
      "id": "10.4",
      "title": "“Paris”, again",
      "prose": "The model writes a tool call: get_weather with {\"city\": \"Paris\"}. In this illustrative segmentation, the word after the JSON quote has no leading space, so its ID differs from “ Paris”. The prompt provides the city name, while the model predicts the tool-call text. Cached state is updated as generation continues; the compressed cache need not grow by one entry per token.",
      "eq": "{ \"type\": \"tool_use\", \"name\": \"get_weather\",\n  \"input\": { \"city\": \"Paris\" } }"
    },
    "11.1": {
      "id": "11.1",
      "title": "Detokenize",
      "prose": "Token pieces are decoded into text, and SSE carries UTF-8 data. Token and network chunk boundaries can split a character’s bytes; a streaming UTF-8 decoder buffers incomplete sequences before presenting text.",
      "lab": {
        "id": "stream",
        "label": "UTF-8 Buffer & SSE Stream"
      }
    },
    "11.2": {
      "id": "11.2",
      "title": "Stream",
      "prose": "Text and tool input arrive as content_block_delta events over SSE. A single response can run to 128K output tokens (as of 23 November 2026).",
      "eq": "event: content_block_delta\ndata: {\"delta\": {\"type\": \"input_json_delta\",\n        \"partial_json\": \"{\\\"city\\\": \\\"Par\"}}"
    },
    "11.3": {
      "id": "11.3",
      "title": "Stop, with a reason",
      "prose": "Generation ends with a stop reason, such as end_turn, max_tokens, refusal, pause_turn when a server-tool loop hits its limit, or, here, tool_use.",
      "specs": [
        {
          "dt": "Stop reason",
          "dd": "\"tool_use\"",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    },
    "12.1": {
      "id": "12.1",
      "title": "Your code runs the tool",
      "prose": "Claude doesn’t execute get_weather; your app does. Keep the complete assistant response unchanged, including thinking signatures, then append a tool_result. Treat that result as untrusted input. Server tools such as web search and code execution run on Anthropic’s side instead.",
      "eq": "{ \"type\": \"tool_result\", \"tool_use_id\": \"toolu_…\",\n  \"content\": \"{\\\"temp_c\\\": 18, \\\"conditions\\\": \\\"clear\\\"}\" }   # illustrative"
    },
    "12.2": {
      "id": "12.2",
      "title": "A new request, a warm prefix",
      "prose": "In this Messages API example, the app resends the conversation, including the complete assistant response and the tool result. If caching is enabled and an eligible matching prefix is still available, that prefix is reused. New assistant and tool-result content belongs to the uncached suffix unless it was already cached.",
      "lab": {
        "id": "cache",
        "label": "Prefix Cache Busting"
      }
    },
    "12.3": {
      "id": "12.3",
      "title": "The answer",
      "prose": "Decoding resumes: “It’s 18 °C and clear in Paris right now.” (illustrative). The reply ends with stop_reason: \"end_turn\", and “ Paris” reaches your screen."
    },
    "12.4": {
      "id": "12.4",
      "title": "Long sessions",
      "prose": "When a long agent session passes a set threshold (150K tokens by default, well below the 1M window), opt-in server-side compaction (beta) summarizes earlier turns so the loop can keep going.",
      "specs": [
        {
          "dt": "Compaction trigger",
          "dd": "150K tokens (beta, opt-in default)",
          "rep": false,
          "unk": false,
          "src": "Anthropic docs"
        }
      ]
    }
  },
  "eqSpecs": [
    [
      "minhash",
      "fault",
      "Computes compact document shingle signatures so near-duplicates collide."
    ],
    [
      "lsh_index",
      "fault",
      "Locality-sensitive hash table that flags near-duplicate documents for removal."
    ],
    [
      "tokenizer.encode",
      "token",
      "Applies learned byte-level BPE merge rules to map raw UTF-8 text into integer IDs."
    ],
    [
      "E[11111]",
      "attention",
      "O(1) row lookup in the 129,280 × 7,168 embedding matrix — no matrix multiply."
    ],
    [
      "float[7168]",
      "token",
      "The token’s continuous 7,168-number hidden-state vector entering the residual stream."
    ],
    [
      "11111",
      "token",
      "DeepSeek-V4-Pro’s vocabulary row ID for “ Paris” (including its leading space)."
    ],
    [
      "cross_entropy",
      "fault",
      "Next-token prediction loss: −log p(target token) across every sequence position."
    ],
    [
      "mtp_loss",
      "cache",
      "Multi-token prediction auxiliary loss scoring the token after next."
    ],
    [
      "65_536 × 16",
      "cache",
      "YaRN rotary-frequency rescaling extending the 64K base window to 1,048,576 tokens."
    ],
    [
      "A_i",
      "fault",
      "Group-relative advantage in GRPO: each rollout’s reward normalized against the group mean."
    ],
    [
      "π_θ",
      "token",
      "Current trainable policy distribution being reinforced on verified attempts."
    ],
    [
      "\"refusal\"",
      "fault",
      "Safety-classifier stop signal ending generation when a policy boundary triggers."
    ],
    [
      "\"ephemeral\"",
      "cache",
      "Marks top-level automatic caching (5-minute TTL) for eligible unchanged request prefixes."
    ],
    [
      "topk",
      "attention",
      "Lightweight CSA indexer selecting the 1,024 highest-scoring compressed KV entries."
    ],
    [
      "kv_compressed",
      "cache",
      "Compressed historical KV summaries stored in HBM so long context stays tractable."
    ],
    [
      "kv[-128:]",
      "cache",
      "Exact recent sliding window of the last 128 tokens read at full local fidelity."
    ],
    [
      "shared(x)",
      "cache",
      "Always-active shared expert FFN applied unconditionally to every token."
    ],
    [
      "expert_j(x)",
      "token",
      "Top-6 routed specialist SwiGLU FFNs activated out of 384 total experts."
    ],
    [
      "rmsnorm",
      "attention",
      "Root-mean-square normalization stabilizing vector magnitude before each sub-layer."
    ],
    [
      "merge_4_to_1",
      "attention",
      "Learned reduction collapsing the 4 × 7,168 mHC residual streams back to 7,168."
    ],
    [
      "softmax",
      "token",
      "Converts 129,280 raw vocabulary logits into normalized next-token probabilities."
    ],
    [
      "\"adaptive\"",
      "cache",
      "Effort-scaled reasoning mode where the model decides how many thinking tokens to spend."
    ],
    [
      "\"tool_use\"",
      "tool",
      "Stop signal pausing generation so client code can execute the requested tool."
    ],
    [
      "content_block_delta",
      "token",
      "Incremental Server-Sent Event streaming UTF-8 text or partial JSON chunks live."
    ],
    [
      "\"tool_result\"",
      "tool",
      "Untrusted execution output appended to the conversation for the next model pass."
    ]
  ],
  "sources": [
    {
      "category": "Claude Fable 5.2",
      "url": "https://platform.claude.com/docs",
      "title": "Anthropic, Claude API documentation",
      "note": "models, adaptive thinking and effort, tool use, prompt caching, stop reasons, compaction."
    },
    {
      "category": "Representative design",
      "url": "https://arxiv.org/abs/2606.19348",
      "title": "DeepSeek‑V4: Towards Highly Efficient Million-Token Context Intelligence",
      "note": "context schedule 4K → 16K → 64K → 1M (Sec. 4.2.2); GRPO, then reverse-KL on-policy distillation (Sec. 5.1); Table 7 scores."
    },
    {
      "category": "Representative design",
      "url": "https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro",
      "title": "DeepSeek‑V4‑Pro model card",
      "note": "Max mode reports SWE-bench Verified (Resolved) 80.6 and MRCR 1M (MMR) 83.5; FP4 experts + FP8 elsewhere."
    },
    {
      "category": "Representative design",
      "url": "https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/main/config.json",
      "title": "DeepSeek‑V4‑Pro config.json",
      "note": "YaRN factor 16 over 65,536 positions = 1,048,576."
    },
    {
      "category": "Safety",
      "url": "https://www.anthropic.com/responsible-scaling-policy",
      "title": "Anthropic, Responsible Scaling Policy",
      "note": ""
    },
    {
      "category": "Data and evaluations",
      "url": "https://www.anthropic.com/system-cards",
      "title": "Anthropic, model system cards",
      "note": "training-data description and pre-deployment evaluations."
    },
    {
      "category": "Post-training",
      "url": "https://arxiv.org/abs/2212.08073",
      "title": "Bai et al., Constitutional AI, 2022",
      "note": ""
    },
    {
      "category": "Post-training",
      "url": "https://arxiv.org/abs/2402.03300",
      "title": "Shao et al., DeepSeekMath (GRPO), 2024",
      "note": ""
    },
    {
      "category": "Data",
      "url": "https://arxiv.org/abs/2107.06499",
      "title": "Lee et al., Deduplicating Training Data, 2021",
      "note": ""
    },
    {
      "category": "Tokens",
      "url": "https://arxiv.org/abs/1508.07909",
      "title": "Sennrich et al., Subword Units (BPE), 2016",
      "note": ""
    },
    {
      "category": "Byte-level tokens",
      "url": "https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf",
      "title": "Radford et al., GPT-2, 2019, §2.2",
      "note": ""
    },
    {
      "category": "Architecture",
      "url": "https://arxiv.org/abs/1706.03762",
      "title": "Vaswani et al., Attention Is All You Need, 2017",
      "note": ""
    },
    {
      "category": "Architecture",
      "url": "https://arxiv.org/abs/2104.09864",
      "title": "Su et al., RoFormer (RoPE), 2021",
      "note": ""
    },
    {
      "category": "Long context",
      "url": "https://arxiv.org/abs/2309.00071",
      "title": "Peng et al., YaRN, 2023",
      "note": ""
    },
    {
      "category": "Experts",
      "url": "https://arxiv.org/abs/2401.06066",
      "title": "Dai et al., DeepSeekMoE, 2024",
      "note": ""
    },
    {
      "category": "Multi-token prediction",
      "url": "https://arxiv.org/abs/2412.19437",
      "title": "DeepSeek‑V3 Technical Report, 2024",
      "note": ""
    },
    {
      "category": "Serving",
      "url": "https://www.usenix.org/conference/osdi22/presentation/yu",
      "title": "Yu et al., Orca (continuous batching), OSDI 2022",
      "note": ""
    },
    {
      "category": "Serving",
      "url": "https://arxiv.org/abs/2309.06180",
      "title": "Kwon et al., PagedAttention, SOSP 2023",
      "note": ""
    },
    {
      "category": "Serving",
      "url": "https://arxiv.org/abs/2211.17192",
      "title": "Leviathan et al., Speculative Decoding, 2023",
      "note": ""
    }
  ],
  "glossary": [
    {
      "term": "Byte-pair encoding",
      "definition": "A way of building the vocabulary by repeatedly merging the most common neighbouring pieces of text.",
      "group": "Plain language"
    },
    {
      "term": "CSA",
      "definition": "Compressed sparse attention: a token reads a small, selected set of compressed history entries.",
      "group": "Technical"
    },
    {
      "term": "Decode",
      "definition": "The second serving phase: the reply is generated one token at a time, each step reading the cache.",
      "group": "Technical"
    },
    {
      "term": "Doubly-stochastic matrix",
      "definition": "A grid of non-negative numbers whose rows and columns each add up to 1, so mixing with it neither grows nor shrinks the total.",
      "group": "Technical"
    },
    {
      "term": "Embedding table",
      "definition": "A table with one row of numbers per token. Looking up a row turns a token ID into a vector.",
      "group": "Plain language"
    },
    {
      "term": "Expert",
      "definition": "A specialist sub-network. A router sends each token to a few experts instead of running the whole layer.",
      "group": "Plain language"
    },
    {
      "term": "FP8",
      "definition": "An 8-bit number format. Each value takes less memory, so training runs faster.",
      "group": "Plain language"
    },
    {
      "term": "Gradient",
      "definition": "The direction and size of the nudge each weight gets so the loss goes down.",
      "group": "Plain language"
    },
    {
      "term": "GRPO",
      "definition": "Several attempts at one prompt are scored, and the ones that beat the group average are reinforced.",
      "group": "Plain language"
    },
    {
      "term": "HCA",
      "definition": "Heavily compressed attention: the history squeezed far harder into summaries, trading detail for memory.",
      "group": "Technical"
    },
    {
      "term": "KL penalty",
      "definition": "A cost for drifting too far from another model: a frozen reference in RLHF, or the teachers in distillation.",
      "group": "Plain language"
    },
    {
      "term": "KV cache",
      "definition": "The stored keys and values for earlier tokens, kept so attention does not recompute them for every new token.",
      "group": "Technical"
    },
    {
      "term": "Logits",
      "definition": "The raw score the model gives every vocabulary entry before softmax turns the scores into probabilities.",
      "group": "Technical"
    },
    {
      "term": "Loss",
      "definition": "One number that says how wrong a guess was. Training changes the weights to make it smaller.",
      "group": "Plain language"
    },
    {
      "term": "Manifold-constrained hyper-connections (mHC)",
      "definition": "Several parallel residual streams mixed by learned matrices that are constrained to stay stable.",
      "group": "Technical"
    },
    {
      "term": "MCP",
      "definition": "Model Context Protocol: a standard way for an app to offer tools and data to a model.",
      "group": "Plain language"
    },
    {
      "term": "mHC",
      "definition": "Several parallel residual streams mixed by learned matrices that are constrained to stay stable.",
      "group": "Plain language"
    },
    {
      "term": "MoE",
      "definition": "Mixture of experts: a router sends each token to a few specialist sub-networks instead of running the whole layer.",
      "group": "Technical"
    },
    {
      "term": "Prefill",
      "definition": "The first serving phase: the whole prompt is processed in parallel and the KV cache is filled.",
      "group": "Technical"
    },
    {
      "term": "Prefix cache",
      "definition": "Saved work for the start of a conversation, so a repeated opening is not processed again.",
      "group": "Plain language"
    },
    {
      "term": "RMSNorm",
      "definition": "A step that rescales a vector so its average size stays steady before the next layer.",
      "group": "Technical"
    },
    {
      "term": "RoPE",
      "definition": "Rotary position embedding: it encodes where a token sits by rotating its query and key vectors.",
      "group": "Technical"
    },
    {
      "term": "Sampler",
      "definition": "The step that picks the next token from the model’s scores, sometimes with a little randomness.",
      "group": "Plain language"
    },
    {
      "term": "SFT",
      "definition": "Supervised fine-tuning: training on example prompts paired with good answers.",
      "group": "Plain language"
    },
    {
      "term": "SSE",
      "definition": "Server-sent events: a one-way stream of text from server to browser over ordinary HTTP.",
      "group": "Technical"
    },
    {
      "term": "Token",
      "definition": "A piece of text, such as a word, part of a word or punctuation, that the model reads and writes as one integer ID.",
      "group": "Technical"
    }
  ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  if (root) root.DeepDetails = data;
})(typeof window === 'undefined' ? null : window);
