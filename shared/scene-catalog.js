/* Scenes that exist in the 3D engines but that no path or page plays. scenes/index.html plays them and the Appendix
   links to each one. tools/scene-catalog.test.cjs fails if an engine scene is neither played by a page nor listed here.
   Classic UMD script: works over HTTP, file://, and node --test. */
(function (root) {
  'use strict';

  // [scene id in the engine, title, lesson step the Deep link opens, plain-language caption]
  const hall = (rows) => rows.map(([beat, title, step, caption]) => ({
    id: 'hall-' + beat, title, step, caption, state: { engine: 'spatial', spatialBeat: beat }
  }));
  const diagram = (rows) => rows.map(([step, title, caption]) => ({
    id: 'diagram-' + step, title, step, caption, state: { engine: 'diagram', stepId: step }
  }));
  const variant = (id, title, step, settings, caption) => ({
    id: 'variant-' + id, title, step, caption, state: { engine: 'diagram', stepId: step, settings }
  });

  const GROUPS = [
    {
      id: 'hall', title: '3D hall',
      note: 'The whole journey as one building. The paths use it only for part openings and the finale.',
      parts: [
        { title: 'The whole hall', scenes: hall([
          ['hero', 'Overview from above', null, 'A bird’s-eye view of the entire hall, from raw training data on the left to streamed replies on the right.'],
          ['ledger', 'Overview, end of the line', null, 'A closing look back down the full hall once a finished answer has left the output line.']
        ]) },
        { title: 'Make the data', scenes: hall([
          ['1a', 'Pool the sources', '1.1', 'Web pages, books, and code stream into one shared intake pool before training begins.'],
          ['1b', 'Remove duplicates', '1.2', 'Repeated documents are caught and dropped so the model does not memorize copies.'],
          ['1b-filter', 'Filter and mix', '1.3', 'Low-quality text is filtered out and the remaining sources are blended into balanced proportions.'],
          ['1c-vocab', 'A fixed vocabulary', '2.2', 'Frequent text pieces are locked into a fixed lookup table of token IDs.'],
          ['1d', 'Images take another road', '2.3', 'Images are split into visual patches and encoded separately before joining the same token stream.']
        ]) },
        { title: 'Pretrain', scenes: hall([
          ['2a-loss', 'Score the guess', '3.2', 'Each predicted next token is compared against the real one to measure how far off the guess was.'],
          ['2b-update', 'Update the weights', '3.3', 'Error signals flow backward to nudge billions of weights in the direction of better guesses.'],
          ['2d', 'Stretch the context', '3.4', 'Longer documents are fed through the tower so the model learns to track distant clues.']
        ]) },
        { title: 'Tune, test and ship', scenes: hall([
          ['3a', 'Imitate', '4.1', 'Curated question-and-answer examples teach the pretrained model to follow instructions helpfully.'],
          ['3b', 'Try, grade, reinforce', '4.2', 'The model generates candidate replies, gets scored on quality, and reinforces the stronger paths.'],
          ['3d', 'Verified reasoning rewards', '4.2', 'Math and code answers are checked automatically so reliable step-by-step reasoning earns rewards.'],
          ['3c', 'Principles and the anchor', '4.3', 'Written principles guide behavior while a reference copy keeps the model from drifting too far.'],
          ['3c-cons', 'Principles as feedback', '4.3', 'Responses are critiqued and revised against explicit behavioral principles.'],
          ['3c-ref', 'Stay near the anchor', '4.4', 'A KL-divergence tether penalizes updates that stray too far from the earlier reference model.'],
          ['3e', 'Evaluate', '5.1', 'Held-out benchmarks measure accuracy, reasoning, and reliability before release.'],
          ['3e-safeguards', 'Red-team, then set safeguards', '5.2', 'Adversarial probes find failure modes so safety filters and refusal boundaries can be tightened.'],
          ['3f', 'Ship the weights', '5.3', 'The frozen weights are packaged and deployed to serving clusters for live requests.']
        ]) },
        { title: 'Your request arrives', scenes: hall([
          ['4a', 'One call', '6.1', 'Your prompt travels over the network as a single API request into the serving hall.'],
          ['4b', 'The whole intake', '6.2', 'System instructions, conversation history, tool definitions, and your message are assembled together.'],
          ['4b-template', 'Rendered in a fixed order', '6.2', 'Every message is wrapped in the chat template’s exact role markers so the model knows who spoke.'],
          ['4b-tokenizer', 'The same tokenizer', '6.3', 'The prompt is cut into token IDs using the exact vocabulary frozen during training.'],
          ['4c', 'Check the prefix cache', '6.4', 'The server checks whether the opening tokens match a warm prefix already stored in memory.'],
          ['4d', 'Batched with strangers', '8.3', 'Your tokens are packed alongside other users’ requests so the GPUs stay busy in parallel.']
        ]) },
        { title: 'Inside the model', scenes: hall([
          ['5a', 'Look up a vector', '7.1', 'Each token ID fetches its starting coordinate vector from the embedding table.'],
          ['5b', 'The residual stream', '7.4', 'The token’s vector travels upward along a shared highway that every layer reads from and adds to.'],
          ['5f', 'Up through every layer', '7.4', 'Attention and feed-forward blocks repeat stack after stack, refining the token’s meaning at each floor.'],
          ['5g', 'Score the vocabulary', '7.5', 'The final vector is projected across the entire vocabulary to assign a score to every possible next token.']
        ]) },
        { title: 'Prefill, think, decode', scenes: hall([
          ['6a', 'Prefill in parallel', '8.1', 'All prompt tokens pass through the model layers together in one parallel sweep.'],
          ['6a-kv', 'Fill the KV cache', '8.2', 'Prefill stores each prompt token’s key and value vectors so decode never has to recompute them.'],
          ['6b', 'Think first', '9.1', 'Before writing the visible reply, the model generates private reasoning tokens to plan its answer.'],
          ['6b-summary', 'Readable reasoning is summarized', '9.2', 'Raw internal thinking tokens are condensed into a short readable summary for the user.'],
          ['6b-tool', 'Reasoning picks the tool', '9.3', 'During thinking, the model decides it needs outside data and prepares a structured tool call.'],
          ['6c', 'The decode loop', '10.1', 'One new token is sampled at a time and fed back in to generate the next token.'],
          ['6c-draft', 'Draft, then verify', '10.3', 'A fast drafter proposes several upcoming tokens at once and the main model verifies them in parallel.'],
          ['6d-tool', '“Paris”, again', '10.4', 'The sampler emits a tool request carrying “Paris” so the client can look up live weather data.'],
          ['6e', 'The whole output line', '11.1', 'Finished token IDs move down the output line to be turned back into readable text and sent out.'],
          ['6e-detok', 'Detokenize', '11.1', 'Numeric token IDs are translated back into text pieces and spaces.'],
          ['6e-stream', 'Stream', '11.2', 'Decoded text chunks stream to your screen as soon as they are ready instead of waiting for the end.'],
          ['6e-stop', 'Stop, with a reason', '11.3', 'Generation halts on a stop token, tool call, or token limit and reports why it stopped.']
        ]) },
        { title: 'Loop with tools', scenes: hall([
          ['7b', 'A new request', '12.2', 'Your app runs the tool and sends a fresh request containing the conversation plus the tool result.'],
          ['7c', 'A warm prefix', '12.2', 'Because the earlier conversation is already cached, only the newly appended tool result needs prefill.'],
          ['7d', 'The answer', '12.3', 'Grounded by the tool result, the model decodes and streams the final answer back to you.'],
          ['7e', 'Long sessions', '12.4', 'As a multi-turn session grows, cached context accumulates until compaction or window limits kick in.']
        ]) }
      ]
    },
    {
      id: 'diagram', title: 'Diagrams',
      note: 'Deep now shows these five steps with newer 3D models. These are the earlier versions.',
      parts: [
        { title: 'Inside the model', scenes: diagram([
          ['7.1', 'Look up a vector', 'Earlier 3D diagram showing a token ID indexing into the embedding matrix to retrieve its vector.'],
          ['7.2', 'Attend, sparsely', 'Earlier 3D diagram illustrating how sparse attention selects a small set of relevant past tokens.'],
          ['7.3', 'Route to a few experts', 'Earlier 3D diagram showing the router sending a token to a handful of active experts out of hundreds.'],
          ['7.4', 'Add back, layer by layer', 'Earlier 3D diagram tracing how each block’s update is added back into the residual stream.'],
          ['7.5', 'Score the vocabulary', 'Earlier 3D diagram showing the final hidden state scoring every token in the vocabulary for sampling.']
        ]) }
      ]
    },
    {
      id: 'variant', title: 'What-if versions',
      note: 'The same diagrams with one setting changed. No page has a control for these.',
      parts: [
        { title: 'Prefix cache misses', scenes: [
          variant('cache-miss', 'First request, nothing cached', '6.4', { cache: 'miss' }, 'Shows what happens on a cold start when the prefix cache is empty and every prompt token must be prefilled.'),
          variant('cache-miss-loop', 'Tool loop, nothing cached', '12.2', { cache: 'miss' }, 'Shows a tool-loop turn when the prefix cache misses, forcing the full conversation to be prefilled again.')
        ] },
        { title: 'Attention', scenes: [
          variant('dense-kv', 'Every earlier token kept', '7.2', { kv: 'dense' }, 'Compares dense attention keeping every earlier token’s KV entry instead of selecting a sparse subset.')
        ] },
        { title: 'Thinking effort', scenes: [
          variant('effort-low', 'Low effort', '9.1', { effort: 'low' }, 'Runs the thinking stage with a short reasoning budget that reaches an answer quickly.'),
          variant('effort-medium', 'Medium effort', '9.1', { effort: 'medium' }, 'Runs the thinking stage with a moderate reasoning budget for multi-step problems.'),
          variant('effort-xhigh', 'Extra-high effort', '9.1', { effort: 'xhigh' }, 'Runs the thinking stage with an extended reasoning budget to explore harder branches.'),
          variant('effort-max', 'Maximum effort', '9.1', { effort: 'max' }, 'Runs the thinking stage at the maximum reasoning budget before committing to the final reply.')
        ] }
      ]
    }
  ];

  const scenes = GROUPS.flatMap((group) => group.parts.flatMap((part) => part.scenes.map((scene) => ({ ...scene, group, part }))));
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));

  const api = Object.freeze({ GROUPS, scenes, find: (id) => byId.get(String(id || '')) || null });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SceneCatalog = api;
})(typeof window === 'undefined' ? null : window);
