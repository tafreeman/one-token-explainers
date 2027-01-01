/* Shared 26-term glossary for all reading paths (Quick, Story, Deep) and the Sources page.
   Works over HTTP, offline file://, and node --test. */
(function (root) {
  'use strict';
  const glossary = [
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
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = glossary;
  if (root) root.OneTokenGlossary = glossary;
})(typeof window === 'undefined' ? null : window);
