/* Choreography for the narrated reader. A shot uses the clip clock, never a second
   playback loop. Distances are world units for perspective, visible height for
   orthographic. All poses orbit their aim, so flights never chord through a model. */
(function (root) {
  'use strict';
  const rad = Math.PI / 180;
  const mix = (a, b, t) => a + (b - a) * t;
  function ramp(a, b, t) {
    const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  }

  // Aim leads the lens into a detail, then the eye eases to a stop. Express the
  // dolly in log distance for a uniform rate of apparent scale change.
  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const aim = ramp(0, 1, t), eye = ramp(0, 1, t * (.81 + .19 * t));
    return {
      x: mix(a.x, b.x, aim), y: mix(a.y, b.y, aim), z: mix(a.z, b.z, aim),
      distance: Math.exp(mix(Math.log(a.distance), Math.log(b.distance), eye)),
      az: mix(a.az, b.az, eye), elevation: mix(a.elevation, b.elevation, eye)
    };
  }

  // Geographic continuity only within a single set. The reader fades across
  // different sets instead of interpolating unrelated coordinate systems.
  function space(id, three, shot) {
    if (shot === 'stream') return 'monitor';
    if (shot && shot !== 'explore') return 'tower';
    if (three.engine === 'studio') return three.studioBeat;
    if (three.engine === 'spatial' || three.overview) return id;
    return 'station-' + (diagramFor(id)?.[0] ?? three.stepId);
  }

  function createRig() {
    let last, pose, flight;
    function resolve(goal, state, now) {
      const m = state.model;
      const key = [m.shot, m.depth, m.focus, m.expert, m.split, m.layer].join('/');
      const set = m.space || (m.shot === 'stream' ? 'monitor' : 'tower');
      if (!pose || state.reducedMotion || m.reduced || state.snapCamera || set !== last.set || m.dragging) {
        flight = null;
      } else if (last.id !== m.id || last.key !== key || last.yaw !== m.yaw) {
        const join = last.id !== m.id;
        // A chapter change follows the incoming narration time and freezes on
        // Pause. Manual inspections finish even when the narrator is paused.
        const narrated = join && m.continuation && m.playing;
        const duration = join || m.shot !== last.shot ? 1250
          : key === last.key ? 290 : m.split && last.split ? 350 : 820;
        flight = join && !narrated ? null : { from: pose, start: now, duration, narrated };
      }
      last = { set, id: m.id, key, yaw: m.yaw, split: m.split, shot: m.shot };
      if (flight) {
        const dt = flight.narrated ? state.localT * m.duration * 1000 : now - flight.start;
        if (dt >= flight.duration) flight = null;
        else goal = blend(flight.from, goal, dt / flight.duration);
      }
      pose = goal;
      return { pose, moving: !!flight && !flight.narrated };
    }
    return { resolve, reset() { pose = last = flight = null; } };
  }

  // Each inner stop is a real phrase boundary. Map to authored action phases
  // without assuming identical cue counts or durations across Story and Deep.
  function time(m, t, marks) {
    const cues = m.cues;
    if (!cues || !m.duration || !marks || cues.length !== marks.length + 1) return t;
    const seconds = m.duration * t;
    let i = 0;
    while (i < marks.length && seconds >= cues[i + 1].t) i++;
    const start = cues[i].t, end = cues[i + 1]?.t ?? m.duration;
    return mix(marks[i - 1] ?? 0, marks[i] ?? 1, (seconds - start) / Math.max(.001, end - start));
  }

  // [phase, aim X/Y/Z, horizontal and vertical span, azimuth and elevation in degrees].
  function track(keys, t, aspect, perspective = true) {
    function at([, x, y, z, w, h, az, el]) {
      const span = Math.max(h, w / aspect);
      return { x, y, z, distance: perspective ? span / (2 * Math.tan(15 * rad)) : span,
        az: az * rad, elevation: Math.tan(el * rad) };
    }
    let i = 1;
    while (i < keys.length - 1 && t > keys[i][0]) i++;
    const a = keys[i - 1], b = keys[i];
    return blend(at(a), at(b), (t - a[0]) / (b[0] - a[0]));
  }

  function direct(state, camera, aspect, goal, now) {
    const m = state.model;
    const { pose, moving } = state.rig.resolve(goal, state, now);
    const { x, y, z, distance, az, elevation } = pose;
    const ortho = camera.isOrthographicCamera;
    const arm = (ortho ? 170 : distance) / Math.hypot(1, elevation);
    camera.position.set(x + arm * Math.sin(az), y + arm * elevation, z + arm * Math.cos(az));
    camera.up.set(0, 1, 0);
    camera.lookAt(x, y, z);
    if (ortho) {
      camera.right = aspect * distance / 2;
      camera.left = -camera.right;
      camera.top = distance / 2;
      camera.bottom = -camera.top;
      camera.near = 1;
      camera.far = 420;
    } else {
      camera.fov = 30;
      camera.aspect = aspect;
      camera.zoom = 1;
      if (camera.view?.enabled) camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return { moving, pose, frame: { camera: pose, clip: m.id, depth: m.depth, yaw: m.yaw, localT: state.localT } };
  }

  function explore(pose, m) {
    const scale = m.depth === 0 ? 1.38 : m.depth === 2 ? .71 : 1;
    return { ...pose, distance: pose.distance * scale, az: pose.az + m.yaw * rad };
  }

  // Diagram stations animate independently. These windows include the part of
  // the mechanism the clip describes, even when two clips share a lesson ID.
  // Each list is [station, local start, local end, cue phases, camera keys].
  // X is relative to the station group. Null coordinates ride the live token.
  const diagrams = {
    '1a': [0, .06, .35, [.64], [
      [0,-2,3,0,22,14,-32,24], [.37,-8,1.5,0,13,10,-48,49],
      [.64,-8.5,1.5,1.3,8,6,-24,33], [1,-6,2,1,13,8,-14,20]]],
    '1b': [0, .34, .87, [.72], [
      [0,-4,2.6,0,15,11,-53,26], [.35,-1.4,2,0,11,10,-66,14],
      [.72,0,.9,0,9,6,-28,22], [1,5,1,0,11,8,13,37]]],
    '1c': [1, .05, .68, [.36,.73], [
      [0,-5,1,0,14,7,-38,28], [.36,-2.4,1,0,9,6,-12,14],
      [.73,2,2,-2,16,9,8,24], [1,5.3,4.5,-4.6,6,4,-9,5]]],
    '1d': [1, .68, .96, [.25], [
      [0,2,1.6,2,15,10,-28,28], [.21,3,.3,4.4,5.6,5,-5,63], [.55,6,.9,4.4,7,4,12,25], [1,7.2,1,4.4,6,4,25,18]]],
    '2a': [2,.06,.44,[.27,.64],[
      [0,-4,2,0,18,10,-38,24], [.27,0,null,0,10,8,-25,16],
      [.64,0,null,0,10,9,9,10], [1,0,13,0,12,8,32,30]]],
    '2b': [2,.51,.75,[.51,.8],[
      [0,1,12.6,0,11,8,33,21], [.51,2,6,0,10,12,58,9],
      [.8,1,2.1,0,9,6,30,16], [1,0,6.4,0,16,17,12,23]]],
    '2c': [2,.53,.7,[.25],[
      [0,0,6,0,15,18,-23,25], [.35,-2,1,3,11,7,-49,36],
      [.77,0,.8,0,15,14,-21,70], [1,2,1,3.7,10,6,11,37]]],
    '2d': [2,.76,.948,[.42],[
      [0,-3.6,.6,4.6,6,4,-33,20], [.42,null,.5,4.6,8,5,-12,32], [1,.3,.5,4.6,15,6,4,38]]],
    '3a': [3,.04,.24,[.18],[
      [0,-10,1.4,3,9,6,-42,28], [.35,-8,1,1.5,11,6,-11,18], [1,-4,6,0,15,17,27,17]]],
    '3b': [3,.26,.51,[.13,.62,.84],[
      [0,-4,12,0,12,9,24,14], [.38,1,11,0,17,12,-10,27],
      [.62,5,7,0,14,9,-51,31], [.84,6.4,6.7,0,12,8,-70,13], [1,1,9,0,22,15,-41,22]]],
    '3d': [3,.36,.52,[.43],[
      [0,.2,10,0,19,14,-29,17], [.43,6,7,0,14,11,-68,36], [1,6.4,6.5,-3,9,6,-49,14]]],
    '3c': [3,.52,.93,[.54],[
      [0,6,4,-7,12,9,30,32], [.54,-1,7,-3,22,18,-9,24], [1,-7,7,-3,17,16,-40,19]]],
    '3e': [4,.1,.61,[.4,.72],[
      [0,-2,5,0,20,16,-39,20], [.4,0,9.8,0,12,7,-63,30],
      [.72,0,7,0,14,11,-56,10], [1,3.2,4.1,0,18,13,-18,22]]],
    '3f': [4,.58,.94,[.31,.68],[
      [0,0,5,0,15,14,-38,24], [.31,3,2,0,13,9,-20,17],
      [.68,null,1.7,0,8,6,29,12], [1,8,1.6,0,11,8,49,27]]],
    '3f-classifiers': [4,.39,.86,[.36],[
      [0,1,4,0,19,15,31,25], [.36,5,2.2,0,11,7,56,15], [1,6.5,2,0,7,6,72,27]]],
    '4a': [5,.06,.43,[.28,.74],[
      [0,-8.6,2.3,0,11,7,-27,18], [.28,-6.2,2.7,0,13,8,-6,9],
      [.74,-7.1,3.6,0,9,5,20,8], [1,-6,1.6,0,14,8,14,35]]],
    '4b': [5,.29,.73,[.73],[
      [0,-6,1.5,0,13,7,-4,35], [.4,-1,1.4,0,8,6,-25,20],
      [.73,3,1.1,0,12,6,-10,31], [1,7,1,0,10,5,8,16]]],
    '4c': [5,.75,.96,[.41,.7],[
      [0,4,1,0,16,8,-29,20], [.41,2,1,0,9,5,-4,38],
      [.7,5,.7,0,12,6,8,12], [1,8,1,0,9,5,30,27]]],
    // The tower (x −3) and the KV rack (x 4…6.1, 12.9 tall) fill together, so
    // both stay in frame while the layers climb; the close holds the whole rack.
    '6a': [7,.06,.85,[.64],[
      [0,-4,2,0,15,9,-32,25], [.46,.4,6.4,0,13,15,-14,12],
      [.64,0,7,0,17,18,14,17], [1,4.6,6.6,0,10,14.6,28,18]]],
    '4d': [7,.64,.875,[.28],[
      [0,-6,4,0,19,14,-30,23], [.28,-9.5,1,0,10,8,-32,45],
      [.58,-6.7,1,1.9,8,5,-14,19], [.78,-4.6,1,2.4,7,4,-2,9], [1,-2,3,0,17,12,7,23]]],
    '6b': [8,.07,.67,[.48,.78],[
      [0,-2,6,0,18,17,-35,18], [.48,2,3,0,14,11,-14,33],
      [.78,7,.8,0,11,6,1,39], [1,10,1,0,10,5,19,17]]],
    '6b-tool': [8,.64,.92,[.62],[
      [0,6,1,0,19,8,-19,27], [.44,12.2,.8,0,7,5,20,16], [.62,12.7,1,0,6,5,30,24], [1,6,3,0,19,11,37,36]]],
    '6c': [9,.05,.35,[.2,.71],[
      [0,-3,6,0,18,19,-25,25], [.2,-6,12,0,11,10,-40,30],
      [.71,-2,7,0,14,17,-12,12], [1,-.8,null,0,8,8,26,16]]],
    '6c-draft': [9,.52,.75,[.61],[
      [0,4,1,0,13,7,-34,24], [.4,5,1.2,0,8,5,-11,40],
      [.61,2,2,0,15,9,11,24], [1,-2,7,0,19,18,29,19]]],
    '6d': [9,.29,.89,[.3],[
      [0,-6,13.6,0,10,7,-28,22], [.3,-6,14,0,7,5,8,8], [.68,-3,7,0,18,19,28,26], [1,6,1,0,15,6,-8,31]]],
    '7a': [11,.04,.29,[.28,.68],[
      [0,-8,2,0,13,8,-27,18], [.28,-4,1.6,0,10,6,-10,23], [.68,-3,1,0,7,6,22,33], [1,-2,1.5,0,11,6,6,17]]],
    '7b': [11,.23,.49,[],[
      [0,-5,1.4,0,13,8,-32,18], [.55,0,3,0,18,10,-4,24], [1,3.6,3,0,11,9,31,26]]],
    '7c': [11,.37,.63,[.39,.74],[
      [0,0,3,0,16,10,-30,22], [.39,2,1.4,1.2,8,6,-18,39], [.74,3,.9,1,8,5,11,21], [1,5,3,0,10,9,28,17]]],
    '7d': [11,.59,.85,[.55],[
      [0,4,4,0,12,9,-18,21], [.55,8.7,1.5,0,10,6,-7,33], [1,10.8,1,0,9,5,7,13]]],
    '7e': [11,.77,.95,[.22],[
      [0,3,2,-1,16,10,-25,35], [.5,1.6,.6,-2,11,6,2,50], [1,2.8,.6,-2,8,5,26,24]]],
    '22-gate': [5,.06,.66,[.24],[
      [0,-8.6,2,0,12,7,-26,12], [.38,-5.6,2.7,0,15,7,2,18], [1,-.5,1,0,11,6,25,26]]],
    '25-decode': [9,.05,.74,[.32,.73],[
      [0,-6,11,0,12,11,-27,19], [.32,-3,7,0,17,17,-15,16],
      [.59,-.8,null,0,8,8,21,13], [.73,3,3,0,16,10,34,21], [1,5,1,0,11,6,7,34]]],
    '27-toolcall': [10,.51,.92,[.21],[
      [0,1,1,0,13,7,-31,29], [.51,6,1,0,15,7,-17,16], [1,9.3,2,0,10,6,13,9]]],
    '30-prefixcache': [11,.37,.63,[.69],[
      [0,0,2,0,15,9,-28,16], [.4,2,.7,1,7,5,-9,35], [.69,4,1,0,10,6,22,14], [1,5,3,0,11,9,33,25]]]
  };
  // Same physical operation, with the Story voice's own phrase boundaries.
  const aliases = { '23-batching': '4d', '24-prefill': '6a', '29-newrequest': '7b' };
  function diagramFor(id) {
    // Story's tool execution has two phrases, Deep uses three.
    if (id === '28-runtool') {
      const [station, start, end, , keys] = diagrams['7a'];
      return [station, start, end, [.68], keys];
    }
    return diagrams[aliases[id] || id];
  }
  function diagram(state, aspect, token, x0) {
    const m = state.model;
    const [, , , marks, keys] = diagramFor(m.id);
    const phase = time(m, state.localT, marks);
    const frames = keys.map(([at,x,y,z,...lens]) => [at, x == null ? token.x : x + x0, y ?? token.y, z, ...lens]);
    return explore(track(frames, phase, aspect, false), m);
  }

  // In the hall the lamps, machines and token share one coordinate system.
  // Landmarks come directly from scene-spatial's tag/rail definitions.
  function spatial(state, aspect, tag, bead, tower, top) {
    const m = state.model, id = m.id;
    const at = (k, name, w, h, az, el, lift = 0) => {
      const p = tag(name);
      return [k,p.x,p.y + lift,p.z,w,h,az,el];
    };
    let keys, marks, pins;
    switch (id) {
      case 'p1':
        marks = [.18,.74]; pins = [[0,'s1'],[.35,'r2'],[.53,'gate'],[.69,'s2'],[.8,'vision']];
        keys = [[0,-1,2,0,40,20,-24,25], at(.24,'r2',17,12,-38,16,-2),
          at(.55,'gate',21,11,-19,22), at(.74,'blade',12,8,9,12), at(1,'vision',11,8,32,38)];
        break;
      case 'p2':
        marks = [.2,.56]; pins = [[0,'s3'],[.36,'layers'],[.53,'head'],[.79,'cluster']];
        keys = [[0,tower,6,0,28,21,-36,21],[.2,tower,2,0,15,10,-23,11],
          [.56,tower,top-1,0,13,10,25,21],at(.86,'cluster',23,16,85,46,1),[1,tower,5,-3,27,23,112,29]];
        break;
      case 'p3':
        marks = [.33,.7]; pins = [[0,'s4'],[.33,'verifier'],[.64,'s5'],[.75,'evals']];
        keys = [[0,49,6,0,43,24,22,22],at(.3,'s4',23,17,-21,21),
          at(.48,'verifier',19,16,-42,17),at(.74,'s5',21,20,-31,6,-5),at(1,'evals',14,11,-12,18,-1)];
        break;
      case 'p4':
        marks = [.18,.39]; pins = [[0,'s11'],[.23,'screen'],[.47,'backtrack'],[.74,'intake']];
        keys = [[0,95,3,-4,55,25,25,39],at(.23,'screen',17,10,5,14,-2),
          at(.57,'backtrack',28,15,-19,52),at(.83,'intake',13,8,-32,22),at(1,'s6',18,10,2,13)];
        break;
      case 'p5':
        marks = [.31,.58]; pins = [[0,'s7'],[.27,'kv'],[.49,'s7'],[.64,'rod']];
        keys = [[0,tower,6,0,24,21,31,19],at(.31,'kv',14,9,47,25),
          [.58,tower,2.8,1,12,9,12,8],[1,tower,Math.max(3,bead.y),0,13,12,-30,19]];
        break;
      case 'p6':
        marks = [.28,.53]; pins = [[0,'s7'],[.31,'kv'],[.49,'thinking'],[.65,'sampler'],[.83,'s9']];
        keys = [[0,tower,6,0,24,21,-29,23],at(.32,'kv',16,11,-8,21,1),
          at(.53,'thinking',15,10,23,34),at(.71,'sampler',12,8,33,31),at(1,'s9',18,11,-22,17)];
        break;
      case 'p7':
        marks = [.2,.42]; pins = [[0,'s11'],[.29,'bench'],[.62,'backtrack'],[.82,'s6']];
        keys = [at(0,'s11',21,12,19,18,-2),at(.36,'bench',17,11,36,43),
          at(.55,'bench',22,12,-6,60),at(.72,'backtrack',27,14,-27,53),at(1,'intake',15,11,-18,20)];
        break;
      case 'f1':
        // The long rail doubles back. Ride above it instead of turning 180°
        // on every return leg, and widen before entering the tower.
        marks = [.16]; pins = [];
        keys = [[0,-10,3,0,28,17,-31,31],[.27,26,6,0,41,22,-12,24],
          [.39,52,6,0,46,23,-8,29],[.46,86,4,-2,76,31,5,36],
          [.55,84,6,0,45,24,19,17],[.68,99,4,-3,44,23,26,39],
          [.77,88,5,-2,46,25,10,33],[.94,111,2,0,17,10,4,12],[1,111,2,0,17,10,0,10]];
        break;
      case 'ledger':
        marks = [.13,.39,.65,.85]; pins = [[0,'s7'],[.24,'s8'],[.39,'s3'],[.65,'s1'],[.85,'s11']];
        keys = [[0,92,5,0,47,24,-23,27],at(.23,'s8',32,18,16,34),
          [.39,50,6,0,99,52,13,31],[.59,7,4,0,59,29,-24,26],
          [.74,51,4,-2,156,67,-17,34],at(.97,'screen',27,15,1,11,-2),at(1,'screen',27,15,1,11,-2)];
        break;
      default: return null;
    }
    const t = time(m, state.localT, marks);
    return { pose: explore(track(keys, t, aspect), m), pin: pins.filter(([from]) => from <= t).at(-1)?.[1] };
  }
  const marks = {
    '13-embed': [.15,.67], '5a': [.33,.58],
    '14-attention': [.3], '5c': [.23,.64],
    '15-compressed': [.3,.7], '5d': [.3],
    '5b': [.36], '17-router': [.74], '5e': [.28,.7],
    '18-layers': [.55], '5f': [.36,.62],
    '19-vocab': [.72], '5g': [.66], '20-training': [.52,.79], '21-inference': [.48],
    '26-sample': [.51], '6e': [.78]
  };
  const phase = (m, t) => time(m, t, marks[m.id]);
  const api = { createRig, direct, space, ramp, blend, track, explore, time, phase, diagramFor, diagram, spatial };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReaderCamera = api;
})(typeof window === 'undefined' ? null : window);
