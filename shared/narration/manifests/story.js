/* Auto-generated from shared/narration/scripts/story.json by tools/build-narration-manifests.mjs. */
(function (root) {
  'use strict';
  const manifest = {
  "version": 3,
  "track": "story",
  "token": "sat",
  "voice": {
    "profile": "journey",
    "name": "Alice (ElevenLabs eleven_v4)",
    "note": "Re-recordable in Audio Studio"
  },
  "totalDuration": 481.44,
  "clips": [
    {
      "id": "00-intro",
      "title": "Intro",
      "src": "shared/narration/audio/story/00-intro.mp3",
      "dur": 14,
      "cues": [
        {
          "t": 0,
          "s": "Follow one token through a frontier model."
        },
        {
          "t": 2.859,
          "s": "The token is \"sat\", with its leading space, in the sentence: the cat sat on the mat."
        },
        {
          "t": 9.877,
          "s": "The model is DeepSeek V4 Pro, whose design is published."
        }
      ]
    },
    {
      "id": "01-sources",
      "title": "Sources from everywhere",
      "stop": 0,
      "src": "shared/narration/audio/story/01-sources.mp3",
      "dur": 13.2,
      "cues": [
        {
          "t": 0,
          "s": "Chapter one: data and tokens."
        },
        {
          "t": 2.86,
          "s": "Web pages, code, books, math and synthetic reasoning traces are pooled into a single stream, thirty-three trillion tokens of it.",
          "d": "Web pages, code, books, math and synthetic reasoning traces are pooled into a single stream, 33T tokens of it."
        }
      ]
    },
    {
      "id": "02-dedupe",
      "title": "Duplicates out, quality in",
      "stop": 1,
      "src": "shared/narration/audio/story/02-dedupe.mp3",
      "dur": 12.24,
      "cues": [
        {
          "t": 0,
          "s": "Deduplication hashes and trims repeated documents to reduce memorization."
        },
        {
          "t": 4.789,
          "s": "Quality and privacy filters reduce unwanted material, and source weighting controls the data mix."
        }
      ]
    },
    {
      "id": "03-bpe",
      "title": "Byte-pair encoding cuts the sentence",
      "stop": 2,
      "src": "shared/narration/audio/story/03-bpe.mp3",
      "dur": 12.72,
      "cues": [
        {
          "t": 0,
          "s": "The tokenizer cuts text into pieces from a fixed vocabulary."
        },
        {
          "t": 4.125,
          "s": "Common words become one token, and the leading space travels with the word."
        },
        {
          "t": 9.569,
          "s": "So our token is \"sat\", space included."
        }
      ]
    },
    {
      "id": "04-ids",
      "title": "Every token becomes an ID",
      "stop": 3,
      "src": "shared/narration/audio/story/04-ids.mp3",
      "dur": 19.04,
      "cues": [
        {
          "t": 0,
          "s": "Rare words can split into several pieces, each an integer ID, from a vocabulary of one hundred twenty-nine thousand, two hundred and eighty.",
          "d": "Rare words can split into several pieces, each an integer ID, from a vocabulary of 129,280."
        },
        {
          "t": 10.677,
          "s": "In vision-language models, image encoders supply vectors instead of IDs, though our DeepSeek V4 Pro reference is text-only."
        }
      ]
    },
    {
      "id": "05-streams",
      "title": "Streams rise through the tower",
      "stop": 4,
      "src": "shared/narration/audio/story/05-streams.mp3",
      "dur": 14.96,
      "cues": [
        {
          "t": 0,
          "s": "Chapter two: pretraining."
        },
        {
          "t": 1.819,
          "s": "Batches of token sequences pass through the layers in order, processing many positions in parallel within each layer, with a causal mask so no position can use future tokens."
        }
      ]
    },
    {
      "id": "06-loss",
      "title": "Score the guess, send gradients down",
      "stop": 5,
      "src": "shared/narration/audio/story/06-loss.mp3",
      "dur": 20.48,
      "cues": [
        {
          "t": 0,
          "s": "After \"the cat\", the model spreads probability over the whole vocabulary."
        },
        {
          "t": 4.963,
          "s": "The loss measures how surprised it was by \"sat\", alongside a multi-token prediction term."
        },
        {
          "t": 11.141,
          "s": "Gradients travel back down the same layers, and Muon, with AdamW for embeddings, the head, and norms, updates the weights."
        }
      ]
    },
    {
      "id": "07-racks",
      "title": "Sharded across racks, trained in FP8",
      "stop": 6,
      "src": "shared/narration/audio/story/07-racks.mp3",
      "dur": 20.16,
      "cues": [
        {
          "t": 0,
          "s": "The one point six trillion parameter model is sharded across racks of accelerators using several kinds of parallelism at once, including expert parallelism.",
          "d": "The 1.6T parameter model is sharded across racks of accelerators using several kinds of parallelism at once, including expert parallelism."
        },
        {
          "t": 10.292,
          "s": "DeepSeek V4 trains in F P eight mixed precision; quantization-aware training later stores its routed experts in F P four for release.",
          "d": "DeepSeek V4 trains in FP8 mixed precision; quantization-aware training later stores its routed experts in FP4 for release."
        }
      ]
    },
    {
      "id": "08-context",
      "title": "Then, a million-token memory",
      "stop": 7,
      "src": "shared/narration/audio/story/08-context.mp3",
      "dur": 12.8,
      "cues": [
        {
          "t": 0,
          "s": "Then the memory stretches."
        },
        {
          "t": 2.28,
          "s": "Pretraining lengthens the context in stages, from four thousand tokens to sixteen thousand, then sixty-four thousand, and finally one million.",
          "d": "Pretraining lengthens the context in stages, from 4K tokens to 16K, then 64K, and finally 1M."
        }
      ]
    },
    {
      "id": "09-specialists",
      "title": "First, specialist SFT and RL",
      "stop": 8,
      "src": "shared/narration/audio/story/09-specialists.mp3",
      "dur": 12.64,
      "cues": [
        {
          "t": 0,
          "s": "Chapter three: post-training."
        },
        {
          "t": 2.078,
          "s": "First, separate specialists for math, code, agents and instructions are trained on worked examples, and then with reinforcement learning."
        }
      ]
    },
    {
      "id": "10-attempts",
      "title": "Draw a group of attempts",
      "stop": 9,
      "src": "shared/narration/audio/story/10-attempts.mp3",
      "dur": 9.68,
      "cues": [
        {
          "t": 0,
          "s": "For a prompt with a checkable answer, the policy, which is the same tower, samples a group of attempts."
        },
        {
          "t": 6.615,
          "s": "The group of eight in the drawing is illustrative."
        }
      ]
    },
    {
      "id": "11-grade",
      "title": "Grade against the group",
      "stop": 10,
      "src": "shared/narration/audio/story/11-grade.mp3",
      "dur": 10.96,
      "cues": [
        {
          "t": 0,
          "s": "Verifiers grade code and math, and rubrics grade open-ended answers."
        },
        {
          "t": 4.484,
          "s": "Each score is compared with the group's average, so no separate value model is needed."
        }
      ]
    },
    {
      "id": "12-distill",
      "title": "Distill specialists into one model",
      "stop": 11,
      "src": "shared/narration/audio/story/12-distill.mp3",
      "dur": 17.44,
      "cues": [
        {
          "t": 0,
          "s": "Relative rewards guide each specialist's updates, while a K L penalty can constrain drift from the reference policy.",
          "d": "Relative rewards guide each specialist's updates, while a KL penalty can constrain drift from the reference policy."
        },
        {
          "t": 8.72,
          "s": "DeepSeek V4 then uses on-policy distillation, letting one student learn from specialist teachers on its own generated trajectories."
        }
      ]
    },
    {
      "id": "release-gate",
      "title": "Release gate",
      "src": "shared/narration/audio/story/release-gate.mp3",
      "dur": 8.16,
      "cues": [
        {
          "t": 0,
          "s": "Post-training is done."
        },
        {
          "t": 1.487,
          "s": "The weights pass the release gate and freeze."
        },
        {
          "t": 4.931,
          "s": "From here on, the model only answers."
        }
      ]
    },
    {
      "id": "13-embed",
      "title": "An ID becomes a vector",
      "stop": 12,
      "src": "shared/narration/audio/story/13-embed.mp3",
      "dur": 14,
      "cues": [
        {
          "t": 0,
          "s": "Chapter four: inside the model."
        },
        {
          "t": 2.417,
          "s": "The token ID picks one row of the embedding table, a lookup, not a calculation."
        },
        {
          "t": 8.876,
          "s": "Out comes a vector of seven thousand, one hundred and sixty-eight numbers.",
          "d": "Out comes a vector of 7,168 numbers."
        }
      ]
    },
    {
      "id": "14-attention",
      "title": "Normalize, then look back",
      "stop": 13,
      "src": "shared/narration/audio/story/14-attention.mp3",
      "dur": 14.48,
      "cues": [
        {
          "t": 0,
          "s": "R M S norm rescales the attention branch input.",
          "d": "RMSNorm rescales the attention branch input."
        },
        {
          "t": 4.049,
          "s": "\"Sat\" reads selected earlier compressed blocks and a recent window, while a causal mask hides future tokens and learnable attention sinks help balance weight."
        }
      ]
    },
    {
      "id": "15-compressed",
      "title": "Hybrid compressed attention",
      "stop": 14,
      "src": "shared/narration/audio/story/15-compressed.mp3",
      "dur": 12.16,
      "cues": [
        {
          "t": 0,
          "s": "To reach a million tokens, attention compresses its memory."
        },
        {
          "t": 4.176,
          "s": "Some layers read a sparse selection of compressed blocks plus a recent window."
        },
        {
          "t": 9.797,
          "s": "Others read heavily compressed summaries."
        }
      ]
    },
    {
      "id": "16-mhc",
      "title": "Merge via hyper-connections",
      "stop": 15,
      "src": "shared/narration/audio/story/16-mhc.mp3",
      "dur": 10.72,
      "cues": [
        {
          "t": 0,
          "s": "Attention's output is added back to the residual stream, which here runs as four parallel lanes, mixed by learned connections that keep the signal stable through the depth of the tower."
        }
      ]
    },
    {
      "id": "17-router",
      "title": "The router picks 6 of 384",
      "stop": 16,
      "src": "shared/narration/audio/story/17-router.mp3",
      "dur": 19.84,
      "cues": [
        {
          "t": 0,
          "s": "In learned-router layers, affinity scores pick six of three hundred and eighty-four routed F P four experts, while one shared expert always runs.",
          "d": "In learned-router layers, affinity scores pick 6 of 384 routed FP4 experts, while one shared expert always runs."
        },
        {
          "t": 9.618,
          "s": "The first three layers use hash routing, and this sparse design activates about forty-nine billion of the model's one point six trillion parameters per token.",
          "d": "The first three layers use hash routing, and this sparse design activates about 49B of the model's 1.6T parameters per token."
        }
      ]
    },
    {
      "id": "18-layers",
      "title": "Sixty-one distinct layers",
      "stop": 17,
      "src": "shared/narration/audio/story/18-layers.mp3",
      "dur": 11.12,
      "cues": [
        {
          "t": 0,
          "s": "The block repeats sixty-one times, each layer with its own weights: a stack, not a loop.",
          "d": "The block repeats 61 times, each layer with its own weights: a stack, not a loop."
        },
        {
          "t": 6.317,
          "s": "The first three layers route tokens by hash instead of a learned router."
        }
      ]
    },
    {
      "id": "19-vocab",
      "title": "Score the whole vocabulary",
      "stop": 18,
      "src": "shared/narration/audio/story/19-vocab.mp3",
      "dur": 11.84,
      "cues": [
        {
          "t": 0,
          "s": "At the top, a final norm and the output head turn the vector into one score for every token in the vocabulary."
        },
        {
          "t": 8.329,
          "s": "A multi-token prediction module guesses one token further ahead."
        }
      ]
    },
    {
      "id": "20-training",
      "title": "Weights stay fixed; activations change",
      "stop": 19,
      "src": "shared/narration/audio/story/20-training.mp3",
      "dur": 16.48,
      "cues": [
        {
          "t": 0,
          "s": "In ordinary inference, the checkpoint stays fixed while \"sat\" produces new activations and attention-cache state."
        },
        {
          "t": 7.398,
          "s": "No loss, backpropagation, or optimizer step runs here."
        },
        {
          "t": 11.814,
          "s": "The output scores simply rank possible continuations, including \"on\"."
        }
      ]
    },
    {
      "id": "21-inference",
      "title": "Inference: the same tower, frozen",
      "stop": 20,
      "src": "shared/narration/audio/story/21-inference.mp3",
      "dur": 14.56,
      "cues": [
        {
          "t": 0,
          "s": "Serving runs the same tower with frozen weights, including its F P four routed experts.",
          "d": "Serving runs the same tower with frozen weights, including its FP4 routed experts."
        },
        {
          "t": 5.99,
          "s": "The forward pass updates compressed and sliding-window attention state in the K V cache, and the top output goes to a sampler.",
          "d": "The forward pass updates compressed and sliding-window attention state in the KV cache, and the top output goes to a sampler."
        }
      ]
    },
    {
      "id": "22-gate",
      "title": "Through the gate",
      "stop": 21,
      "src": "shared/narration/audio/story/22-gate.mp3",
      "dur": 14.56,
      "cues": [
        {
          "t": 0,
          "s": "Chapter five: serving your request."
        },
        {
          "t": 2.809,
          "s": "The API checks credentials, rate limits, and generation settings like thinking and effort, while providers or apps can add abuse screening and cache-aware routing."
        }
      ]
    },
    {
      "id": "23-batching",
      "title": "Disaggregated and continuously batched",
      "stop": 22,
      "src": "shared/narration/audio/story/23-batching.mp3",
      "dur": 16.88,
      "cues": [
        {
          "t": 0,
          "s": "Continuous batching admits and removes requests between iterations."
        },
        {
          "t": 4.132,
          "s": "Some deployments also split prefill and decode onto separate accelerator pools, transferring cached attention state between them — serving choices, not requirements of the model."
        }
      ]
    },
    {
      "id": "24-prefill",
      "title": "Prefill: read it all at once",
      "stop": 23,
      "src": "shared/narration/audio/story/24-prefill.mp3",
      "dur": 18.96,
      "cues": [
        {
          "t": 0,
          "s": "Prefill processes known prompt positions in parallel within each layer, possibly in chunks."
        },
        {
          "t": 6.24,
          "s": "It fills attention-cache state, \"sat\" included, with higher compute utilization than small-batch decode, while scheduling, cache hits, and network delays also shape time to first token."
        }
      ]
    },
    {
      "id": "25-decode",
      "title": "Decode: one token per tick",
      "stop": 24,
      "src": "shared/narration/audio/story/25-decode.mp3",
      "dur": 22.4,
      "cues": [
        {
          "t": 0,
          "s": "Ordinary decoding advances one token per step, with thinking mode generating reasoning before the reply."
        },
        {
          "t": 7.398,
          "s": "Small-batch decode is often limited by memory bandwidth, though batch size, context length, and communication can shift the bottleneck."
        },
        {
          "t": 17.028,
          "s": "Speculative decoding can verify and accept several drafted tokens at once."
        }
      ]
    },
    {
      "id": "26-sample",
      "title": "Sample, check, stream",
      "stop": 25,
      "src": "shared/narration/audio/story/26-sample.mp3",
      "dur": 16.96,
      "cues": [
        {
          "t": 0,
          "s": "The sampler selects the next token; constrained-decoding modes can enforce JSON schemas, while ordinary tool calls still need validation."
        },
        {
          "t": 9.501,
          "s": "Detokenization buffers partial characters, and a deployment may check buffered output before streaming server-sent events."
        }
      ]
    },
    {
      "id": "27-toolcall",
      "title": "The model stops with a tool call",
      "stop": 26,
      "src": "shared/narration/audio/story/27-toolcall.mp3",
      "dur": 10.8,
      "cues": [
        {
          "t": 0,
          "s": "Chapter six: the tool loop."
        },
        {
          "t": 2.083,
          "s": "Instead of more text, the model can stop with a tool call, a name and its arguments, and hand control back to your app."
        }
      ]
    },
    {
      "id": "28-runtool",
      "title": "Your app or an MCP server runs it",
      "stop": 27,
      "src": "shared/narration/audio/story/28-runtool.mp3",
      "dur": 18.72,
      "cues": [
        {
          "t": 0,
          "s": "For client tools, your app or an M C P server runs the tool and collects the result, while provider-hosted tools can execute server-side.",
          "d": "For client tools, your app or an MCP server runs the tool and collects the result, while provider-hosted tools can execute server-side."
        },
        {
          "t": 10.727,
          "s": "Treat tool definitions, retrieved documents, and tool results as untrusted input: each can carry indirect prompt injection."
        }
      ]
    },
    {
      "id": "29-newrequest",
      "title": "A brand-new request",
      "stop": 28,
      "src": "shared/narration/audio/story/29-newrequest.mp3",
      "dur": 10.8,
      "cues": [
        {
          "t": 0,
          "s": "For this stateless Messages endpoint, your app sends the conversation again, including the assistant's complete content, any required thinking blocks, and the matching tool results."
        }
      ]
    },
    {
      "id": "30-prefixcache",
      "title": "Prefix cache: prefill only what's new",
      "stop": 29,
      "src": "shared/narration/audio/story/30-prefixcache.mp3",
      "dur": 18.48,
      "cues": [
        {
          "t": 0,
          "s": "When a reusable prefix is present in the cache, the server reuses its cached state, \"sat\" included, and prefills the unmatched suffix."
        },
        {
          "t": 10.155,
          "s": "DeepSeek V4 may also recompute a short tail to restore sliding-window state before decoding continues to the final answer."
        }
      ]
    },
    {
      "id": "31-outro",
      "title": "Outro",
      "src": "shared/narration/audio/story/31-outro.mp3",
      "dur": 9.2,
      "cues": [
        {
          "t": 0,
          "s": "Thirty stops, one token."
        },
        {
          "t": 1.792,
          "s": "From a page of training text to the answer on your screen, it is the same tower, used two ways."
        }
      ]
    }
  ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = manifest;
  if (root) (root.OneTokenNarration = root.OneTokenNarration || {})["story"] = manifest;
})(typeof window === 'undefined' ? null : window);
