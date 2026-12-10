/* Auto-generated from shared/narration/scripts/quick.json by tools/build-narration-manifests.mjs. */
(function (root) {
  'use strict';
  const manifest = {
  "version": 3,
  "track": "quick",
  "token": "sat",
  "voice": {
    "profile": "journey",
    "name": "Alice (ElevenLabs eleven_v4)",
    "note": "Forward-only Quick path; re-recordable in Audio Studio"
  },
  "totalDuration": 180.4,
  "clips": [
    {
      "id": "00-intro",
      "from": "00-intro",
      "title": "Intro",
      "src": "shared/narration/audio/quick/00-intro.mp3",
      "dur": 14.16,
      "cues": [
        {
          "t": 0,
          "s": "Follow one token through a frontier model."
        },
        {
          "t": 2.891,
          "s": "The token is \"sat\", with its leading space, in the sentence: the cat sat on the mat."
        },
        {
          "t": 9.99,
          "s": "The model is DeepSeek V4 Pro, whose design is published."
        }
      ]
    },
    {
      "id": "01-sources",
      "from": "01-sources",
      "title": "Sources from everywhere",
      "stop": 0,
      "src": "shared/narration/audio/quick/01-sources.mp3",
      "dur": 13.36,
      "cues": [
        {
          "t": 0,
          "s": "Chapter one: data and tokens."
        },
        {
          "t": 2.894,
          "s": "Web pages, code, books, math and synthetic reasoning traces are pooled into a single stream, thirty-three trillion tokens of it.",
          "d": "Web pages, code, books, math and synthetic reasoning traces are pooled into a single stream, 33T tokens of it."
        }
      ]
    },
    {
      "id": "key-03-bpe",
      "from": "03-bpe",
      "title": "Byte-pair encoding cuts the sentence",
      "stop": 2,
      "src": "shared/narration/audio/quick/key-03-bpe.mp3",
      "dur": 8.64,
      "cues": [
        {
          "t": 0,
          "s": "Common words become one token, and the leading space travels with the word."
        },
        {
          "t": 5.472,
          "s": "So our token is \"sat\", space included."
        }
      ]
    },
    {
      "id": "key-06-loss",
      "from": "06-loss",
      "title": "Score the guess, send gradients down",
      "stop": 5,
      "src": "shared/narration/audio/quick/key-06-loss.mp3",
      "dur": 11.52,
      "cues": [
        {
          "t": 0,
          "s": "After \"the cat\", the model spreads probability over the whole vocabulary."
        },
        {
          "t": 5.132,
          "s": "The loss measures how surprised it was by \"sat\", alongside a multi-token prediction term."
        }
      ]
    },
    {
      "id": "key-10-attempts",
      "from": "10-attempts",
      "title": "Draw a group of attempts",
      "stop": 9,
      "src": "shared/narration/audio/quick/key-10-attempts.mp3",
      "dur": 6.64,
      "cues": [
        {
          "t": 0,
          "s": "For a prompt with a checkable answer, the policy, which is the same tower, samples a group of attempts."
        }
      ]
    },
    {
      "id": "11-grade",
      "from": "11-grade",
      "title": "Grade against the group",
      "stop": 10,
      "src": "shared/narration/audio/quick/11-grade.mp3",
      "dur": 10.64,
      "cues": [
        {
          "t": 0,
          "s": "Verifiers grade code and math, and rubrics grade open-ended answers."
        },
        {
          "t": 4.353,
          "s": "Each score is compared with the group's average, so no separate value model is needed."
        }
      ]
    },
    {
      "id": "release-gate",
      "from": "release-gate",
      "title": "Release gate",
      "src": "shared/narration/audio/quick/release-gate.mp3",
      "dur": 8.64,
      "cues": [
        {
          "t": 0,
          "s": "Post-training is done."
        },
        {
          "t": 1.575,
          "s": "The weights pass the release gate and freeze."
        },
        {
          "t": 5.221,
          "s": "From here on, the model only answers."
        }
      ]
    },
    {
      "id": "key-13-embed",
      "from": "13-embed",
      "title": "An ID becomes a vector",
      "stop": 12,
      "src": "shared/narration/audio/quick/key-13-embed.mp3",
      "dur": 10.48,
      "cues": [
        {
          "t": 0,
          "s": "The token ID picks one row of the embedding table, a lookup, not a calculation."
        },
        {
          "t": 5.844,
          "s": "Out comes a vector of seven thousand, one hundred and sixty-eight numbers.",
          "d": "Out comes a vector of 7,168 numbers."
        }
      ]
    },
    {
      "id": "key-14-attention",
      "from": "14-attention",
      "title": "Normalize, then look back",
      "stop": 13,
      "src": "shared/narration/audio/quick/key-14-attention.mp3",
      "dur": 10.72,
      "cues": [
        {
          "t": 0,
          "s": "\"Sat\" reads selected earlier compressed blocks and a recent window, while a causal mask hides future tokens and learnable attention sinks help balance weight."
        }
      ]
    },
    {
      "id": "key-17-router",
      "from": "17-router",
      "title": "The router picks 6 of 384",
      "stop": 16,
      "src": "shared/narration/audio/quick/key-17-router.mp3",
      "dur": 9.84,
      "cues": [
        {
          "t": 0,
          "s": "In learned-router layers, affinity scores pick six of three hundred and eighty-four routed F P four experts, while one shared expert always runs.",
          "d": "In learned-router layers, affinity scores pick 6 of 384 routed FP4 experts, while one shared expert always runs."
        }
      ]
    },
    {
      "id": "key-18-layers",
      "from": "18-layers",
      "title": "Sixty-one distinct layers",
      "stop": 17,
      "src": "shared/narration/audio/quick/key-18-layers.mp3",
      "dur": 6.64,
      "cues": [
        {
          "t": 0,
          "s": "The block repeats sixty-one times, each layer with its own weights: a stack, not a loop.",
          "d": "The block repeats 61 times, each layer with its own weights: a stack, not a loop."
        }
      ]
    },
    {
      "id": "key-19-vocab",
      "from": "19-vocab",
      "title": "Score the whole vocabulary",
      "stop": 18,
      "src": "shared/narration/audio/quick/key-19-vocab.mp3",
      "dur": 7.36,
      "cues": [
        {
          "t": 0,
          "s": "At the top, a final norm and the output head turn the vector into one score for every token in the vocabulary."
        }
      ]
    },
    {
      "id": "key-21-inference",
      "from": "21-inference",
      "title": "Inference: the same tower, frozen",
      "stop": 20,
      "src": "shared/narration/audio/quick/key-21-inference.mp3",
      "dur": 6.32,
      "cues": [
        {
          "t": 0,
          "s": "Serving runs the same tower with frozen weights, including its F P four routed experts.",
          "d": "Serving runs the same tower with frozen weights, including its FP4 routed experts."
        }
      ]
    },
    {
      "id": "key-24-prefill",
      "from": "24-prefill",
      "title": "Prefill: read it all at once",
      "stop": 23,
      "src": "shared/narration/audio/quick/key-24-prefill.mp3",
      "dur": 6,
      "cues": [
        {
          "t": 0,
          "s": "Prefill processes known prompt positions in parallel within each layer, possibly in chunks."
        }
      ]
    },
    {
      "id": "key-25-decode",
      "from": "25-decode",
      "title": "Decode: one token per tick",
      "stop": 24,
      "src": "shared/narration/audio/quick/key-25-decode.mp3",
      "dur": 7.28,
      "cues": [
        {
          "t": 0,
          "s": "Ordinary decoding advances one token per step, with thinking mode generating reasoning before the reply."
        }
      ]
    },
    {
      "id": "key-26-sample",
      "from": "26-sample",
      "title": "Sample, check, stream",
      "stop": 25,
      "src": "shared/narration/audio/quick/key-26-sample.mp3",
      "dur": 8.88,
      "cues": [
        {
          "t": 0,
          "s": "The sampler selects the next token; constrained-decoding modes can enforce JSON schemas, while ordinary tool calls still need validation."
        }
      ]
    },
    {
      "id": "key-27-toolcall",
      "from": "27-toolcall",
      "title": "The model stops with a tool call",
      "stop": 26,
      "src": "shared/narration/audio/quick/key-27-toolcall.mp3",
      "dur": 7.68,
      "cues": [
        {
          "t": 0,
          "s": "Instead of more text, the model can stop with a tool call, a name and its arguments, and hand control back to your app."
        }
      ]
    },
    {
      "id": "key-28-runtool",
      "from": "28-runtool",
      "title": "Your app or an MCP server runs it",
      "stop": 27,
      "src": "shared/narration/audio/quick/key-28-runtool.mp3",
      "dur": 9.2,
      "cues": [
        {
          "t": 0,
          "s": "For client tools, your app or an M C P server runs the tool and collects the result, while provider-hosted tools can execute server-side.",
          "d": "For client tools, your app or an MCP server runs the tool and collects the result, while provider-hosted tools can execute server-side."
        }
      ]
    },
    {
      "id": "key-30-prefixcache",
      "from": "30-prefixcache",
      "title": "Prefix cache: prefill only what's new",
      "stop": 29,
      "src": "shared/narration/audio/quick/key-30-prefixcache.mp3",
      "dur": 9.68,
      "cues": [
        {
          "t": 0,
          "s": "When a reusable prefix is present in the cache, the server reuses its cached state, \"sat\" included, and prefills the unmatched suffix."
        }
      ]
    },
    {
      "id": "key-31-outro",
      "from": "31-outro",
      "title": "Outro",
      "src": "shared/narration/audio/quick/key-31-outro.mp3",
      "dur": 6.72,
      "cues": [
        {
          "t": 0,
          "s": "From a page of training text to the answer on your screen, it is the same tower, used two ways."
        }
      ]
    }
  ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = manifest;
  if (root) (root.OneTokenNarration = root.OneTokenNarration || {})["quick"] = manifest;
})(typeof window === 'undefined' ? null : window);
