/* Auto-generated from shared/narration/scripts/deep.json by tools/build-narration-manifests.mjs. */
(function (root) {
  'use strict';
  const manifest = {
  "version": 3,
  "track": "deep",
  "token": "paris",
  "voice": {
    "profile": "beamline",
    "name": "Alice (ElevenLabs eleven_v4)",
    "note": "12-stage Deep path following \" Paris\"; re-recordable in Audio Studio"
  },
  "totalDuration": 688.32,
  "clips": [
    {
      "id": "hero",
      "stage": 0,
      "stepId": "1.1",
      "stepIds": [
        "1.1"
      ],
      "title": "One token, end to end",
      "engine": "diagram",
      "beat": "hero",
      "overview": true,
      "lead": true,
      "src": "shared/narration/audio/deep/hero.mp3",
      "dur": 22.24,
      "cues": [
        {
          "t": 0,
          "s": "One token, end to end."
        },
        {
          "t": 2.299,
          "s": "This is one beamline."
        },
        {
          "t": 4.065,
          "s": "A single token, Paris, enters on the left as raw text and leaves on the right as a streamed reply from a modern frontier language model."
        },
        {
          "t": 14.256,
          "s": "Where frontier providers don't publish the internals, the drawing uses DeepSeek V4 Pro as a representative design, and says so."
        }
      ]
    },
    {
      "id": "p1",
      "stage": 1,
      "stepId": "1.1",
      "stepIds": [
        "1.1"
      ],
      "title": "Part 1 · Make the data",
      "engine": "spatial",
      "beat": "p1",
      "src": "shared/narration/audio/deep/p1.mp3",
      "dur": 13.68,
      "cues": [
        {
          "t": 0,
          "s": "Part one: make the data."
        },
        {
          "t": 2.575,
          "s": "Months before your request, text and code are gathered, cleaned, and encoded using a fixed vocabulary."
        },
        {
          "t": 10.054,
          "s": "Image inputs follow their own visual preprocessing path."
        }
      ]
    },
    {
      "id": "1a",
      "stage": 1,
      "stepId": "1.1",
      "stepIds": [
        "1.1"
      ],
      "title": "Pool the sources",
      "engine": "diagram",
      "beat": "1a",
      "src": "shared/narration/audio/deep/1a.mp3",
      "dur": 17.28,
      "cues": [
        {
          "t": 0,
          "s": "Many sources become one stream: public web pages, licensed data, labeled examples, data from users who opted in, and data the lab generates itself."
        },
        {
          "t": 10.551,
          "s": "Our token starts here, inside a web page that says the Eiffel Tower is in Paris."
        }
      ]
    },
    {
      "id": "1b",
      "stage": 1,
      "stepId": "1.2",
      "stepIds": [
        "1.2",
        "1.3"
      ],
      "title": "Remove duplicates, filter and mix",
      "engine": "diagram",
      "beat": "1b",
      "src": "shared/narration/audio/deep/1b.mp3",
      "dur": 17.92,
      "cues": [
        {
          "t": 0,
          "s": "At the gate, near-duplicate documents are removed to reduce repeated exposure, and filters aim to cut low-quality, unsafe and private text before the source mix is adjusted."
        },
        {
          "t": 11.647,
          "s": "These methods are imperfect, and in this drawing, rejected documents fall into the tray."
        }
      ]
    },
    {
      "id": "1c",
      "stage": 2,
      "stepId": "2.1",
      "stepIds": [
        "2.1",
        "2.2"
      ],
      "stepCues": {
        "2.2": 2
      },
      "title": "Byte-pair encoding & vocabulary",
      "engine": "diagram",
      "beat": "1c",
      "src": "shared/narration/audio/deep/1c.mp3",
      "dur": 17.68,
      "cues": [
        {
          "t": 0,
          "s": "Then a byte-level B P E tokenizer applies its learned merge rules to cut the text into pieces.",
          "d": "Then a byte-level BPE tokenizer applies its learned merge rules to cut the text into pieces."
        },
        {
          "t": 7.337,
          "s": "Common words can form a single piece, sometimes with their leading space included."
        },
        {
          "t": 12.899,
          "s": "In this illustration, space-Paris is one piece and one integer ID."
        }
      ]
    },
    {
      "id": "1d",
      "stage": 2,
      "stepId": "2.3",
      "stepIds": [
        "2.3"
      ],
      "title": "Images take another road",
      "engine": "diagram",
      "beat": "1d",
      "src": "shared/narration/audio/deep/1d.mp3",
      "dur": 12.88,
      "cues": [
        {
          "t": 0,
          "s": "Images take a different road."
        },
        {
          "t": 2.532,
          "s": "Frontier models process image inputs as visual patches, drawn here as vectors alongside text, though the exact vision encoder layout is illustrative."
        }
      ]
    },
    {
      "id": "p2",
      "stage": 3,
      "stepId": "3.1",
      "stepIds": [
        "3.1"
      ],
      "title": "Part 2 · Pretrain the tower",
      "engine": "spatial",
      "beat": "p2",
      "src": "shared/narration/audio/deep/p2.mp3",
      "dur": 12.4,
      "cues": [
        {
          "t": 0,
          "s": "Part two: pretrain the tower."
        },
        {
          "t": 2.605,
          "s": "A stack of sixty-one layers starts with random weights.",
          "d": "A stack of 61 layers starts with random weights."
        },
        {
          "t": 6.69,
          "s": "Predicting the next token, over and over, turns it into a model."
        }
      ]
    },
    {
      "id": "2a",
      "stage": 3,
      "stepId": "3.1",
      "stepIds": [
        "3.1",
        "3.2"
      ],
      "stepCues": {
        "3.2": 2
      },
      "title": "Forward in parallel, score the guess",
      "engine": "diagram",
      "beat": "2a",
      "src": "shared/narration/audio/deep/2a.mp3",
      "dur": 12.96,
      "cues": [
        {
          "t": 0,
          "s": "At every position, the tower is asked what comes next."
        },
        {
          "t": 3.909,
          "s": "After 'the Eiffel Tower is in', the right answer is Paris."
        },
        {
          "t": 8.165,
          "s": "The bars on top are its scores for every entry in the vocabulary."
        }
      ]
    },
    {
      "id": "2b",
      "stage": 3,
      "stepId": "3.3",
      "stepIds": [
        "3.3"
      ],
      "title": "Gradients & weight updates",
      "engine": "diagram",
      "beat": "2b",
      "src": "shared/narration/audio/deep/2b.mp3",
      "dur": 15.44,
      "cues": [
        {
          "t": 0,
          "s": "The loss flows back through the active computation as gradients, the copper rings, and the optimizer updates trainable weights."
        },
        {
          "t": 7.739,
          "s": "This is where the training copy of Paris ends."
        },
        {
          "t": 11.402,
          "s": "It survives only as tiny changes spread across the weights."
        }
      ]
    },
    {
      "id": "2c",
      "stage": 3,
      "stepId": "3.3",
      "stepIds": [
        "3.3"
      ],
      "title": "Sharded across clusters in FP8",
      "engine": "diagram",
      "beat": "2c",
      "src": "shared/narration/audio/deep/2c.mp3",
      "dur": 12.56,
      "cues": [
        {
          "t": 0,
          "s": "No single chip can hold the model."
        },
        {
          "t": 2.924,
          "s": "Layers, experts and data are split across a cluster of accelerators working in lockstep, with the math done in low precision to save memory."
        }
      ]
    },
    {
      "id": "2d",
      "stage": 3,
      "stepId": "3.4",
      "stepIds": [
        "3.4"
      ],
      "title": "Stretch the context to 1M",
      "engine": "diagram",
      "beat": "2d",
      "src": "shared/narration/audio/deep/2d.mp3",
      "dur": 18.32,
      "cues": [
        {
          "t": 0,
          "s": "Context extension can be applied to a pretrained model through progressively longer training stages."
        },
        {
          "t": 6.395,
          "s": "In the representative config, position rescaling extends addressable positions from sixty-five thousand, five hundred and thirty-six to one million, forty-eight thousand, five hundred and seventy-six.",
          "d": "In the representative config, position rescaling extends addressable positions from 65,536 to 1,048,576."
        }
      ]
    },
    {
      "id": "p3",
      "stage": 4,
      "stepId": "4.1",
      "stepIds": [
        "4.1"
      ],
      "title": "Part 3 · Tune, test and ship",
      "engine": "spatial",
      "beat": "p3",
      "src": "shared/narration/audio/deep/p3.mp3",
      "dur": 14.08,
      "cues": [
        {
          "t": 0,
          "s": "Part three: tune it, test it, ship it."
        },
        {
          "t": 4.377,
          "s": "Post-training teaches the model to follow instructions, reason, and decline harm."
        },
        {
          "t": 9.854,
          "s": "Then evaluations decide whether it leaves the training floor."
        }
      ]
    },
    {
      "id": "3a",
      "stage": 4,
      "stepId": "4.1",
      "stepIds": [
        "4.1"
      ],
      "title": "Imitate (SFT)",
      "engine": "diagram",
      "beat": "3a",
      "src": "shared/narration/audio/deep/3a.mp3",
      "dur": 9.84,
      "cues": [
        {
          "t": 0,
          "s": "First, imitation."
        },
        {
          "t": 1.421,
          "s": "Supervised fine-tuning shows the model worked examples of good replies, as the tower rolls forward along the line."
        }
      ]
    },
    {
      "id": "3b",
      "stage": 4,
      "stepId": "4.2",
      "stepIds": [
        "4.2"
      ],
      "title": "Try, grade, reinforce (GRPO)",
      "engine": "diagram",
      "beat": "3b",
      "src": "shared/narration/audio/deep/3b.mp3",
      "dur": 15.6,
      "cues": [
        {
          "t": 0,
          "s": "Then, many tries."
        },
        {
          "t": 1.7,
          "s": "For a problem with a checkable answer, the model makes a group of attempts and a verifier grades them."
        },
        {
          "t": 9.8,
          "s": "Better-than-average attempts, the solid arcs, are reinforced."
        },
        {
          "t": 13.28,
          "s": "The dashed ones are discouraged."
        }
      ]
    },
    {
      "id": "3d",
      "stage": 4,
      "stepId": "4.2",
      "stepIds": [
        "4.2"
      ],
      "title": "Verified reasoning rewards",
      "engine": "diagram",
      "beat": "3d",
      "src": "shared/narration/audio/deep/3d.mp3",
      "dur": 12.32,
      "cues": [
        {
          "t": 0,
          "s": "Reinforcement can train reasoning when answers can be verified."
        },
        {
          "t": 4.463,
          "s": "Verified reasoning can earn reward during post-training, though any frontier provider's exact training recipe stays private."
        }
      ]
    },
    {
      "id": "3c",
      "stage": 4,
      "stepId": "4.3",
      "stepIds": [
        "4.3",
        "4.4"
      ],
      "stepCues": {
        "4.4": 1
      },
      "title": "Principles & staying near the anchor",
      "engine": "diagram",
      "beat": "3c",
      "src": "shared/narration/audio/deep/3c.mp3",
      "dur": 15.68,
      "cues": [
        {
          "t": 0,
          "s": "For behavior no test can check, model judgments guided by written principles can train a preference model."
        },
        {
          "t": 7.521,
          "s": "RLHF-style training often adds a KL penalty that can keep the tuned model close to a frozen reference copy."
        }
      ]
    },
    {
      "id": "3e",
      "stage": 5,
      "stepId": "5.1",
      "stepIds": [
        "5.1",
        "5.2"
      ],
      "stepCues": {
        "5.2": 2
      },
      "title": "Evaluate, red-team & set safeguards",
      "engine": "diagram",
      "beat": "3e",
      "src": "shared/narration/audio/deep/3e.mp3",
      "dur": 12.64,
      "cues": [
        {
          "t": 0,
          "s": "Before release, the model is tested for dangerous capabilities and for alignment."
        },
        {
          "t": 4.948,
          "s": "Each lamp on the gate is one family of evaluations."
        },
        {
          "t": 8.981,
          "s": "The lab's safety policy ties deployment to the results."
        }
      ]
    },
    {
      "id": "3f",
      "stage": 5,
      "stepId": "5.3",
      "stepIds": [
        "5.3"
      ],
      "title": "Freeze weights & deploy",
      "engine": "diagram",
      "beat": "3f",
      "src": "shared/narration/audio/deep/3f.mp3",
      "dur": 10.4,
      "cues": [
        {
          "t": 0,
          "s": "The tower that passes is the tower that serves."
        },
        {
          "t": 3.304,
          "s": "Its weights are copied to the serving floor and frozen."
        },
        {
          "t": 6.945,
          "s": "Nothing in it changes, however many requests it answers."
        }
      ]
    },
    {
      "id": "3f-classifiers",
      "stage": 5,
      "stepId": "5.3",
      "stepIds": [
        "5.3"
      ],
      "title": "Ship with safety classifiers",
      "engine": "diagram",
      "beat": "3f",
      "src": "shared/narration/audio/deep/3f-classifiers.mp3",
      "dur": 12.48,
      "cues": [
        {
          "t": 0,
          "s": "Deployed models also run with safety classifiers beside those frozen weights."
        },
        {
          "t": 4.456,
          "s": "On a modern frontier API, a classifier can end a reply with a refusal stop reason and a safety category."
        }
      ]
    },
    {
      "id": "p4",
      "stage": 6,
      "stepId": "6.1",
      "stepIds": [
        "6.1"
      ],
      "title": "Part 4 · Your request arrives",
      "engine": "spatial",
      "beat": "p4",
      "src": "shared/narration/audio/deep/p4.mp3",
      "dur": 12.88,
      "cues": [
        {
          "t": 0,
          "s": "Part four: your request arrives."
        },
        {
          "t": 2.385,
          "s": "Now it's milliseconds, not months."
        },
        {
          "t": 4.77,
          "s": "A new copy of Paris enters inside your prompt, and rides the return track from your app to the intake."
        }
      ]
    },
    {
      "id": "4a",
      "stage": 6,
      "stepId": "6.1",
      "stepIds": [
        "6.1"
      ],
      "title": "One stateless API call",
      "engine": "diagram",
      "beat": "4a",
      "src": "shared/narration/audio/deep/4a.mp3",
      "dur": 15.52,
      "cues": [
        {
          "t": 0,
          "s": "You ask: what's the weather in Paris right now?"
        },
        {
          "t": 3.37,
          "s": "Your app sends the conversation, the tools it offers, and a system prompt to a stateless Messages API."
        },
        {
          "t": 9.848,
          "s": "Because the app supplies the context on each call, every request carries what the model needs."
        }
      ]
    },
    {
      "id": "4b",
      "stage": 6,
      "stepId": "6.2",
      "stepIds": [
        "6.2",
        "6.3"
      ],
      "stepCues": {
        "6.3": 1
      },
      "title": "Rendered in order & tokenized",
      "engine": "diagram",
      "beat": "4b",
      "src": "shared/narration/audio/deep/4b.mp3",
      "dur": 18.48,
      "cues": [
        {
          "t": 0,
          "s": "At the intake, everything is rendered into one sequence with the chat template, screened by input safety classifiers, and tokenized with the same vocabulary as training."
        },
        {
          "t": 10.748,
          "s": "Paris keeps the ID it had in training. The ID on screen is DeepSeek's; Claude's own tokenizer isn't published."
        }
      ]
    },
    {
      "id": "4c",
      "stage": 6,
      "stepId": "6.4",
      "stepIds": [
        "6.4"
      ],
      "title": "Check the prefix cache",
      "engine": "diagram",
      "beat": "4c",
      "src": "shared/narration/audio/deep/4c.mp3",
      "dur": 14.32,
      "cues": [
        {
          "t": 0,
          "s": "With prompt caching enabled, an eligible unchanged live prefix may be reused at a cache boundary."
        },
        {
          "t": 6.285,
          "s": "The doubled track shows the prefix eligible for reuse."
        },
        {
          "t": 9.856,
          "s": "On a cache hit, only the rest has to be computed."
        }
      ]
    },
    {
      "id": "p5",
      "stage": 7,
      "stepId": "7.1",
      "stepIds": [
        "7.1"
      ],
      "title": "Part 5 · Inside one forward pass",
      "engine": "spatial",
      "beat": "p5",
      "src": "shared/narration/audio/deep/p5.mp3",
      "dur": 9.68,
      "cues": [
        {
          "t": 0,
          "s": "Part five: inside one forward pass."
        },
        {
          "t": 2.888,
          "s": "The same tower, weights frozen."
        },
        {
          "t": 5.378,
          "s": "Here's what happens to one token on its way up."
        }
      ]
    },
    {
      "id": "5a",
      "stage": 7,
      "stepId": "7.1",
      "stepIds": [
        "7.1"
      ],
      "title": "Look up a 7,168-dim vector",
      "engine": "diagram",
      "beat": "5a",
      "src": "shared/narration/audio/deep/5a.mp3",
      "dur": 13.76,
      "cues": [
        {
          "t": 0,
          "s": "At the base, the token ID picks one row of the embedding table."
        },
        {
          "t": 4.646,
          "s": "It's a lookup, not a calculation."
        },
        {
          "t": 7.01,
          "s": "Out comes a vector of seven thousand, one hundred and sixty-eight numbers, and that vector rides up the tower.",
          "d": "Out comes a vector of 7,168 numbers, and that vector rides up the tower."
        }
      ]
    },
    {
      "id": "5c",
      "stage": 7,
      "stepId": "7.2",
      "stepIds": [
        "7.2"
      ],
      "title": "Causal attention looks back",
      "engine": "diagram",
      "beat": "5c",
      "src": "shared/narration/audio/deep/5c.mp3",
      "dur": 12.64,
      "cues": [
        {
          "t": 0,
          "s": "In every layer, attention looks back."
        },
        {
          "t": 2.672,
          "s": "Paris forms a query and scores it against the earlier tokens."
        },
        {
          "t": 7.02,
          "s": "Thicker arcs mean more weight, and the causal mask hides everything that comes after."
        }
      ]
    },
    {
      "id": "5d",
      "stage": 7,
      "stepId": "7.2",
      "stepIds": [
        "7.2"
      ],
      "title": "Hybrid CSA + HCA compression",
      "engine": "diagram",
      "beat": "5d",
      "src": "shared/narration/audio/deep/5d.mp3",
      "dur": 17.92,
      "cues": [
        {
          "t": 0,
          "s": "At a million tokens, scoring every key is too slow."
        },
        {
          "t": 4.587,
          "s": "So compressed sparse attention uses a small indexer to select compressed blocks, heavily compressed layers read tighter summaries, and both keep a recent window of one hundred and twenty-eight tokens exact.",
          "d": "So compressed sparse attention uses a small indexer to select compressed blocks, heavily compressed layers read tighter summaries, and both keep a recent window of 128 tokens exact."
        }
      ]
    },
    {
      "id": "5e",
      "stage": 7,
      "stepId": "7.3",
      "stepIds": [
        "7.3"
      ],
      "title": "Route to 6 of 384 experts",
      "engine": "diagram",
      "beat": "5e",
      "src": "shared/narration/audio/deep/5e.mp3",
      "dur": 17.92,
      "cues": [
        {
          "t": 0,
          "s": "The other half of each layer is a mixture of experts."
        },
        {
          "t": 4.419,
          "s": "A router sends Paris to six of three hundred and eighty-four experts, while one shared expert always runs.",
          "d": "A router sends Paris to 6 of 384 experts, while one shared expert always runs."
        },
        {
          "t": 11.628,
          "s": "That's why only forty-nine billion of one point six trillion parameters work on any one token.",
          "d": "That's why only 49B of 1.6T parameters work on any one token."
        }
      ]
    },
    {
      "id": "5b",
      "stage": 7,
      "stepId": "7.4",
      "stepIds": [
        "7.4"
      ],
      "title": "Residual stream & mHC merge",
      "engine": "diagram",
      "beat": "5b",
      "src": "shared/narration/audio/deep/5b.mp3",
      "dur": 9.6,
      "cues": [
        {
          "t": 0,
          "s": "The vector travels the residual stream, the steel rod."
        },
        {
          "t": 3.651,
          "s": "Each layer reads a copy, computes something, and adds its result back to the stream."
        }
      ]
    },
    {
      "id": "5f",
      "stage": 7,
      "stepId": "7.4",
      "stepIds": [
        "7.4"
      ],
      "title": "Add back, sixty-one distinct layers",
      "engine": "diagram",
      "beat": "5f",
      "src": "shared/narration/audio/deep/5f.mp3",
      "dur": 11.76,
      "cues": [
        {
          "t": 0,
          "s": "The block repeats sixty-one times, each layer with its own weights.",
          "d": "The block repeats 61 times, each layer with its own weights."
        },
        {
          "t": 4.268,
          "s": "A stack, not a loop."
        },
        {
          "t": 6.446,
          "s": "By the top, the vector carries what the model needs to predict what follows."
        }
      ]
    },
    {
      "id": "5g",
      "stage": 7,
      "stepId": "7.5",
      "stepIds": [
        "7.5"
      ],
      "title": "Score the vocabulary & MTP head",
      "engine": "diagram",
      "beat": "5g",
      "src": "shared/narration/audio/deep/5g.mp3",
      "dur": 12.64,
      "cues": [
        {
          "t": 0,
          "s": "At the top, the LM head turns the vector into one score for every entry in the vocabulary."
        },
        {
          "t": 6.32,
          "s": "A small extra head behind it drafts the token after next, which serving can use to go faster."
        }
      ]
    },
    {
      "id": "p6",
      "stage": 8,
      "stepId": "8.1",
      "stepIds": [
        "8.1"
      ],
      "title": "Part 6 · Prefill, think, decode",
      "engine": "spatial",
      "beat": "p6",
      "src": "shared/narration/audio/deep/p6.mp3",
      "dur": 13.28,
      "cues": [
        {
          "t": 0,
          "s": "Part six: prefill, think, decode, stream."
        },
        {
          "t": 3.558,
          "s": "The prompt goes up in one pass."
        },
        {
          "t": 6.785,
          "s": "Then the model thinks, writes one token at a time, and streams the result."
        }
      ]
    },
    {
      "id": "6a",
      "stage": 8,
      "stepId": "8.1",
      "stepIds": [
        "8.1",
        "8.2"
      ],
      "title": "Parallel prefill fills the KV cache",
      "engine": "diagram",
      "beat": "6a",
      "src": "shared/narration/audio/deep/6a.mp3",
      "dur": 16.32,
      "cues": [
        {
          "t": 0,
          "s": "Prefill processes prompt positions in parallel, often in chunks, while layers remain sequential, building attention state in the K V cache, the yellow rack.",
          "d": "Prefill processes prompt positions in parallel, often in chunks, while layers remain sequential, building attention state in the KV cache, the yellow rack."
        },
        {
          "t": 9.799,
          "s": "Prompt length, caching, and serving load all affect how long you wait for the first token."
        }
      ]
    },
    {
      "id": "4d",
      "stage": 8,
      "stepId": "8.3",
      "stepIds": [
        "8.3"
      ],
      "title": "Continuous batching on the floor",
      "engine": "diagram",
      "beat": "4d",
      "src": "shared/narration/audio/deep/4d.mp3",
      "dur": 13.44,
      "cues": [
        {
          "t": 0,
          "s": "You're not alone on the serving floor."
        },
        {
          "t": 2.953,
          "s": "In this common serving design, a scheduler re-forms batches at each iteration and admits new requests as memory and compute allow, even while others are mid-reply."
        }
      ]
    },
    {
      "id": "6b",
      "stage": 9,
      "stepId": "9.1",
      "stepIds": [
        "9.1",
        "9.2"
      ],
      "stepCues": {
        "9.2": 2
      },
      "title": "Adaptive thinking & summaries",
      "engine": "diagram",
      "beat": "6b",
      "src": "shared/narration/audio/deep/6b.mp3",
      "dur": 19.12,
      "cues": [
        {
          "t": 0,
          "s": "A modern frontier model can keep adaptive thinking enabled, deciding whether and how much to reason on each turn."
        },
        {
          "t": 7.34,
          "s": "Reasoning tokens use the same decode loop, one at a time."
        },
        {
          "t": 11.78,
          "s": "Raw reasoning is not returned as readable text, which is why the hollow tiles stop short of your app."
        }
      ]
    },
    {
      "id": "6b-tool",
      "stage": 9,
      "stepId": "9.3",
      "stepIds": [
        "9.3"
      ],
      "title": "Reasoning picks the tool",
      "engine": "diagram",
      "beat": "6b",
      "src": "shared/narration/audio/deep/6b-tool.mp3",
      "dur": 11.12,
      "cues": [
        {
          "t": 0,
          "s": "Here, reasoning works out that the model can't know today's live weather and should call get weather."
        },
        {
          "t": 6.654,
          "s": "Every reasoning step attends over the K V cache, Paris included.",
          "d": "Every reasoning step attends over the KV cache, Paris included."
        }
      ]
    },
    {
      "id": "6c",
      "stage": 10,
      "stepId": "10.1",
      "stepIds": [
        "10.1"
      ],
      "title": "Memory-bound decode loop",
      "engine": "diagram",
      "beat": "6c",
      "src": "shared/narration/audio/deep/6c.mp3",
      "dur": 17.12,
      "cues": [
        {
          "t": 0,
          "s": "Then decoding: one token per step."
        },
        {
          "t": 2.973,
          "s": "Each new token needs its own forward pass, reading active weights and the cached history selected by attention."
        },
        {
          "t": 10.867,
          "s": "The cache gains compressed state as generation continues, so earlier computation is not repeated."
        }
      ]
    },
    {
      "id": "6c-draft",
      "stage": 10,
      "stepId": "10.3",
      "stepIds": [
        "10.3"
      ],
      "title": "Draft with MTP, then verify",
      "engine": "diagram",
      "beat": "6c",
      "src": "shared/narration/audio/deep/6c-draft.mp3",
      "dur": 13.6,
      "cues": [
        {
          "t": 0,
          "s": "To speed up decoding, a cheap draft can propose the next token or two, and the next pass of the big model verifies them in parallel."
        },
        {
          "t": 9.2,
          "s": "In the representative design, that draft comes from the multi-token prediction head."
        }
      ]
    },
    {
      "id": "6d",
      "stage": 10,
      "stepId": "10.2",
      "stepIds": [
        "10.2",
        "10.4"
      ],
      "stepCues": {
        "10.4": 1
      },
      "title": "Sample & “Paris”, again",
      "engine": "diagram",
      "beat": "6d",
      "src": "shared/narration/audio/deep/6d.mp3",
      "dur": 15.04,
      "cues": [
        {
          "t": 0,
          "s": "The sampler turns probabilities into one choice."
        },
        {
          "t": 2.697,
          "s": "Here the model writes a tool call, drawing the city name from Paris in your prompt — even though Paris inside the JSON quote has no leading space and gets its own token ID."
        }
      ]
    },
    {
      "id": "6e",
      "stage": 11,
      "stepId": "11.1",
      "stepIds": [
        "11.1",
        "11.2",
        "11.3"
      ],
      "stepCues": {
        "11.3": 1
      },
      "title": "Detokenize, stream SSE & stop reason",
      "engine": "diagram",
      "beat": "6e",
      "src": "shared/narration/audio/deep/6e.mp3",
      "dur": 14.96,
      "cues": [
        {
          "t": 0,
          "s": "Tokens can be decoded and streamed as server-sent events; output classifiers are a separate safeguard whose ordering is not set by the stream contract."
        },
        {
          "t": 9.102,
          "s": "This reply stops because the model wants a tool, and the stop reason says so."
        }
      ]
    },
    {
      "id": "p7",
      "stage": 12,
      "stepId": "12.1",
      "stepIds": [
        "12.1"
      ],
      "title": "Part 7 · Loop with tools",
      "engine": "spatial",
      "beat": "p7",
      "src": "shared/narration/audio/deep/p7.mp3",
      "dur": 12.88,
      "cues": [
        {
          "t": 0,
          "s": "Part seven: loop with tools."
        },
        {
          "t": 2.347,
          "s": "The reply was a tool call."
        },
        {
          "t": 4.9,
          "s": "Your app runs it and sends the updated conversation back, where an eligible cache hit can reduce repeated prefill work."
        }
      ]
    },
    {
      "id": "7a",
      "stage": 12,
      "stepId": "12.1",
      "stepIds": [
        "12.1"
      ],
      "title": "Your code runs the tool",
      "engine": "diagram",
      "beat": "7a",
      "src": "shared/narration/audio/deep/7a.mp3",
      "dur": 10.24,
      "cues": [
        {
          "t": 0,
          "s": "The model can't call your weather service."
        },
        {
          "t": 2.822,
          "s": "Your code does, at the tool bench, and keeps the result."
        },
        {
          "t": 7.418,
          "s": "Treat every tool result as untrusted input."
        }
      ]
    },
    {
      "id": "7b",
      "stage": 12,
      "stepId": "12.2",
      "stepIds": [
        "12.2"
      ],
      "title": "Send the full conversation back",
      "engine": "diagram",
      "beat": "7b",
      "src": "shared/narration/audio/deep/7b.mp3",
      "dur": 12.96,
      "cues": [
        {
          "t": 0,
          "s": "Because this Messages API keeps no state, your app sends the conversation again: your prompt, the complete assistant response unchanged including thinking signatures, and the tool result, the green tile."
        }
      ]
    },
    {
      "id": "7c",
      "stage": 12,
      "stepId": "12.2",
      "stepIds": [
        "12.2"
      ],
      "title": "Warm prefix cache hit",
      "engine": "diagram",
      "beat": "7c",
      "src": "shared/narration/audio/deep/7c.mp3",
      "dur": 13.6,
      "cues": [
        {
          "t": 0,
          "s": "With caching enabled and an eligible live prefix, the unchanged request prefix may be reused."
        },
        {
          "t": 5.77,
          "s": "On a cache hit, the old Paris doesn't go up the tower again."
        },
        {
          "t": 10.83,
          "s": "Then only the new part is computed."
        }
      ]
    },
    {
      "id": "7d",
      "stage": 12,
      "stepId": "12.3",
      "stepIds": [
        "12.3"
      ],
      "title": "Stream the final answer",
      "engine": "diagram",
      "beat": "7d",
      "src": "shared/narration/audio/deep/7d.mp3",
      "dur": 11.68,
      "cues": [
        {
          "t": 0,
          "s": "With the weather in context, the model writes the answer: it's eighteen degrees and clear in Paris."
        },
        {
          "t": 6.433,
          "s": "The loop ends when a reply stops with end turn, instead of tool use."
        }
      ]
    },
    {
      "id": "7e",
      "stage": 12,
      "stepId": "12.4",
      "stepIds": [
        "12.4"
      ],
      "title": "Long sessions & compaction",
      "engine": "diagram",
      "beat": "7e",
      "src": "shared/narration/audio/deep/7e.mp3",
      "dur": 10.8,
      "cues": [
        {
          "t": 0,
          "s": "Agents can loop for hours."
        },
        {
          "t": 2.501,
          "s": "With compaction enabled, nearing a configurable threshold summarizes earlier turns into one block so the run can continue."
        }
      ]
    },
    {
      "id": "f1",
      "stage": 12,
      "stepId": "12.4",
      "stepIds": [
        "12.4"
      ],
      "title": "Once more, end to end",
      "engine": "spatial",
      "beat": "f1",
      "src": "shared/narration/audio/deep/f1.mp3",
      "dur": 15.52,
      "cues": [
        {
          "t": 0,
          "s": "Now, once more, end to end."
        },
        {
          "t": 2.537,
          "s": "One token, from a web page in the corpus, up the tower in training, through the release gate, then back inside your request, through the forward pass, decode, the tool loop, and onto your screen."
        }
      ]
    },
    {
      "id": "ledger",
      "stage": 12,
      "stepId": "12.4",
      "stepIds": [
        "12.4"
      ],
      "title": "What is published and what is drawn",
      "engine": "spatial",
      "beat": "f1",
      "lead": true,
      "src": "shared/narration/audio/deep/ledger.mp3",
      "dur": 23.12,
      "cues": [
        {
          "t": 0,
          "s": "What's published, and what's drawn."
        },
        {
          "t": 2.265,
          "s": "Frontier providers publish how their APIs behave, not every detail of how their models are built."
        },
        {
          "t": 8.516,
          "s": "Where the drawing needs internals, it uses DeepSeek V4 Pro, and says so beside every number."
        },
        {
          "t": 14.93,
          "s": "One token in a web page became a few weight updates."
        },
        {
          "t": 19.206,
          "s": "A new copy of it came back as an answer."
        }
      ]
    }
  ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = manifest;
  if (root) (root.OneTokenNarration = root.OneTokenNarration || {})["deep"] = manifest;
})(typeof window === 'undefined' ? null : window);
