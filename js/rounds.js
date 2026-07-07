// Round definitions, sonar-ping tuning constants, and flavor-text banks.
// Virtual scene canvas is a fixed 360x600 (see css/styles.css --scene-w/-h).
'use strict';

const SCENE_W = 360;
const SCENE_H = 600;
const MAX_DIST = Math.hypot(SCENE_W, SCENE_H); // ~699.7, diagonal of the scene

// Fixed across all rounds so the color/temperature vocabulary never needs
// relearning — difficulty comes from ping budget, found radius, and (round 3)
// the occluder distortion field, not from re-tuning these percentages.
const TIER_THRESHOLDS = { hot: 0.15, warm: 0.3, cool: 0.55 };

const TIER_COLOR = {
  cold: 'var(--marker-blue)',
  cool: 'var(--marker-green)',
  warm: 'var(--marker-amber)',
  hot: 'var(--marker-red)',
  found: 'var(--accent)',
};

const TIER_TEXT = {
  idle: 'Tap the dock to ping.',
  cold: 'COLD. Nothing out there.',
  cool: 'COOL. Keep scanning.',
  warm: 'WARM — getting closer.',
  hot: 'HOT! Right on top of it.',
  found: 'FOUND THEM!',
};

const OCCLUDER_DISTORT_RADIUS = 50;
const DECOY_FLAVOR_RADIUS = 36;
const FOUND_REVEAL_DELAY_MS = 500;
const OUT_OF_PINGS_DELAY_MS = 450;
const PING_COOLDOWN_MS = 180;

// Deterministic PRNG (mulberry32) so each round's decoy layout is stable
// across reloads/replays rather than reshuffling on every render.
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DECOY_SPRITES = ['crate', 'seagull', 'dockworker', 'buoy', 'porthole', 'rope'];

const DECOY_LINE_BANK = [
  'Nope — just a buoy. It bobs. It has no notes.',
  "Just a shipping container marked 'PENDING APPROVAL' since March.",
  'That’s the intern. They already approved it via emoji reaction.',
  'Just a rope, tightly wound — like everyone before launch.',
  'Nope, a porthole. Nobody’s peeking out with "one more thing."',
  'Just a seagull. It has no opinion on the button color. Yet.',
  'Just a dockworker muttering "LGTM" without opening the link.',
  'Nope, just a crate. Its only feedback is creaking.',
  'A buoy drifting by. Blocking? Unclear. Nobody asked.',
  'Just barnacles. Somehow still more responsive than legal.',
];

const FEEDBACK_LINES = [
  'Wait — can we change the logo?',
  'Sorry, just saw this — can we push the date?',
  'Quick nit: everything.',
  'Can we sync before this goes out?',
  'Not blocking, but...',
  'Circling back on my comment from three weeks ago.',
  'Loved the demo! One small thing though.',
  'Did we ever land on the color?',
];

/**
 * Generate decoy sprite placements for a round, avoiding a clear radius
 * around the target so it isn't accidentally buried under another sprite.
 */
function generateDecoys(seed, count, target, minGap) {
  const rand = mulberry32(seed);
  const decoys = [];
  const margin = 24;
  let guard = 0;
  while (decoys.length < count && guard < count * 40) {
    guard++;
    const x = margin + rand() * (SCENE_W - margin * 2);
    const y = 90 + rand() * (SCENE_H - 90 - margin);
    const dx = x - target.x;
    const dy = y - target.y;
    if (Math.sqrt(dx * dx + dy * dy) < minGap) continue;
    const sprite = DECOY_SPRITES[Math.floor(rand() * DECOY_SPRITES.length)];
    decoys.push({ x, y, sprite });
  }
  return decoys;
}

const round1Target = { x: 190, y: 340, sprite: 'stakeholder', foundRadius: 32, scale: 1 };
const round2Target = {
  x: 140,
  y: 420,
  sprite: 'stakeholder',
  foundRadius: 28,
  scale: 0.85,
  filter: 'hue-rotate(190deg) saturate(1.3)', // blends toward the dockworker-blue crowd
};
const round3Target = {
  x: 250,
  y: 260,
  sprite: 'stakeholder',
  foundRadius: 24,
  scale: 0.7,
  filter: 'grayscale(0.75) brightness(0.8) contrast(0.9)', // muted, fog-camouflaged
  behindDecoy: true, // rendered before a crate placed at nearly the same spot, for partial visual occlusion
};

const ROUNDS = [
  {
    id: 1,
    key: 'ecommerce',
    title: 'E-Commerce Launch Day',
    intro: 'Preview link’s been out for two weeks. Everyone signed off. Surely nothing’s hiding in the containers...',
    duration: 20000,
    pings: 6,
    sceneClass: 'scene-bg-day',
    target: round1Target,
    decoys: generateDecoys(1, 10, round1Target, 48),
  },
  {
    id: 2,
    key: 'redesign',
    title: 'App Redesign Ship-It',
    intro: 'Design review "wrapped" Friday. It’s now Monday, 4:58pm.',
    duration: 15000,
    pings: 5,
    sceneClass: 'scene-bg-evening',
    target: round2Target,
    decoys: generateDecoys(2, 16, round2Target, 40),
  },
  {
    id: 3,
    key: 'marketing',
    title: 'Marketing Site Go-Live',
    intro: 'Legal, brand, and "just one more voice" all approved. What could go wrong?',
    duration: 10000,
    pings: 4,
    sceneClass: 'scene-bg-fog',
    target: round3Target,
    decoys: generateDecoys(3, 22, round3Target, 34).concat([
      // an extra crate placed right at the target: visually occludes it AND
      // fuzzes any ping that lands near it (see OCCLUDER_DISTORT_RADIUS)
      { x: round3Target.x + 6, y: round3Target.y + 10, sprite: 'crate', occluder: true },
    ]),
  },
];
