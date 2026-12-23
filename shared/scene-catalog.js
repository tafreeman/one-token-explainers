/* Scenes that exist in the 3D engines but that no path or page plays. scenes/index.html plays them and the Appendix
   links to each one. tools/scene-catalog.test.cjs fails if an engine scene is neither played by a page nor listed here.
   Classic UMD script: works over HTTP, file://, and node --test. */
(function (root) {
  'use strict';

  // [scene id in the engine, title, lesson step the Deep link opens]
  const hall = (rows) => rows.map(([beat, title, step]) => ({
    id: 'hall-' + beat, title, step, state: { engine: 'spatial', spatialBeat: beat }
  }));
  const diagram = (rows) => rows.map(([step, title]) => ({
    id: 'diagram-' + step, title, step, state: { engine: 'diagram', stepId: step }
  }));
  const variant = (id, title, step, settings) => ({ id: 'variant-' + id, title, step, state: { engine: 'diagram', stepId: step, settings } });

  const GROUPS = [
    {
      id: 'hall', title: '3D hall',
      note: 'The whole journey as one building. The paths use it only for part openings and the finale.',
      parts: [
        { title: 'The whole hall', scenes: hall([
          ['hero', 'Overview from above', null],
          ['ledger', 'Overview, end of the line', null]
        ]) },
        { title: 'Make the data', scenes: hall([
          ['1a', 'Pool the sources', '1.1'],
          ['1b', 'Remove duplicates', '1.2'],
          ['1b-filter', 'Filter and mix', '1.3'],
          ['1c-vocab', 'A fixed vocabulary', '2.2'],
          ['1d', 'Images take another road', '2.3']
        ]) },
        { title: 'Pretrain', scenes: hall([
          ['2a-loss', 'Score the guess', '3.2'],
          ['2b-update', 'Update the weights', '3.3'],
          ['2d', 'Stretch the context', '3.4']
        ]) },
        { title: 'Tune, test and ship', scenes: hall([
          ['3a', 'Imitate', '4.1'],
          ['3b', 'Try, grade, reinforce', '4.2'],
          ['3d', 'Verified reasoning rewards', '4.2'],
          ['3c', 'Principles and the anchor', '4.3'],
          ['3c-cons', 'Principles as feedback', '4.3'],
          ['3c-ref', 'Stay near the anchor', '4.4'],
          ['3e', 'Evaluate', '5.1'],
          ['3e-safeguards', 'Red-team, then set safeguards', '5.2'],
          ['3f', 'Ship the weights', '5.3']
        ]) },
        { title: 'Your request arrives', scenes: hall([
          ['4a', 'One call', '6.1'],
          ['4b', 'The whole intake', '6.2'],
          ['4b-template', 'Rendered in a fixed order', '6.2'],
          ['4b-tokenizer', 'The same tokenizer', '6.3'],
          ['4c', 'Check the prefix cache', '6.4'],
          ['4d', 'Batched with strangers', '8.3']
        ]) },
        { title: 'Inside the model', scenes: hall([
          ['5a', 'Look up a vector', '7.1'],
          ['5b', 'The residual stream', '7.4'],
          ['5f', 'Up through every layer', '7.4'],
          ['5g', 'Score the vocabulary', '7.5']
        ]) },
        { title: 'Prefill, think, decode', scenes: hall([
          ['6a', 'Prefill in parallel', '8.1'],
          ['6a-kv', 'Fill the KV cache', '8.2'],
          ['6b', 'Think first', '9.1'],
          ['6b-summary', 'Readable reasoning is summarized', '9.2'],
          ['6b-tool', 'Reasoning picks the tool', '9.3'],
          ['6c', 'The decode loop', '10.1'],
          ['6c-draft', 'Draft, then verify', '10.3'],
          ['6d-tool', '“Paris”, again', '10.4'],
          ['6e', 'The whole output line', '11.1'],
          ['6e-detok', 'Detokenize', '11.1'],
          ['6e-stream', 'Stream', '11.2'],
          ['6e-stop', 'Stop, with a reason', '11.3']
        ]) },
        { title: 'Loop with tools', scenes: hall([
          ['7b', 'A new request', '12.2'],
          ['7c', 'A warm prefix', '12.2'],
          ['7d', 'The answer', '12.3'],
          ['7e', 'Long sessions', '12.4']
        ]) }
      ]
    },
    {
      id: 'diagram', title: 'Diagrams',
      note: 'Deep now shows these five steps with newer 3D models. These are the earlier versions.',
      parts: [
        { title: 'Inside the model', scenes: diagram([
          ['7.1', 'Look up a vector'],
          ['7.2', 'Attend, sparsely'],
          ['7.3', 'Route to a few experts'],
          ['7.4', 'Add back, layer by layer'],
          ['7.5', 'Score the vocabulary']
        ]) }
      ]
    },
    {
      id: 'variant', title: 'What-if versions',
      note: 'The same diagrams with one setting changed. No page has a control for these.',
      parts: [
        { title: 'Prefix cache misses', scenes: [
          variant('cache-miss', 'First request, nothing cached', '6.4', { cache: 'miss' }),
          variant('cache-miss-loop', 'Tool loop, nothing cached', '12.2', { cache: 'miss' })
        ] },
        { title: 'Attention', scenes: [
          variant('dense-kv', 'Every earlier token kept', '7.2', { kv: 'dense' })
        ] },
        { title: 'Thinking effort', scenes: [
          variant('effort-low', 'Low effort', '9.1', { effort: 'low' }),
          variant('effort-medium', 'Medium effort', '9.1', { effort: 'medium' }),
          variant('effort-xhigh', 'Extra-high effort', '9.1', { effort: 'xhigh' }),
          variant('effort-max', 'Maximum effort', '9.1', { effort: 'max' })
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
