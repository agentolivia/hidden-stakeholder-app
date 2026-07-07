// Hand-drawn "whiteboard doodle" sprites: each is a small set of SVG stroke
// paths with deliberately imperfect coordinates (uneven curves, offset
// closing points) so they read as marker-drawn rather than vector-perfect.
// No external assets, no per-instance filters (round 3 has 20+ sprites on
// screen at once — a live feTurbulence filter per sprite would be needless
// render cost and, with a shared seed, would look identically jittered
// rather than organic).
'use strict';

const DOODLE_PALETTE = {
  ink: 'var(--ink)',
  inkSoft: 'var(--ink-soft)',
  paper: 'var(--paper)',
  markerBlue: 'var(--marker-blue)',
  markerRed: 'var(--marker-red)',
  markerGreen: 'var(--marker-green)',
  markerAmber: 'var(--marker-amber)',
};

// Each sprite: { viewBox: [x,y,w,h], wobble: <per-instance jitter weight>,
//   defaultAccent?: <token, only for sprites with a remappable 'accent' role>,
//   strokes: [ { d, color, width, cap?, fill?, opacity? } ] }
// `color`/`fill` are either a literal DOODLE_PALETTE token name, or the
// logical role 'accent' (only used by `stakeholder`, the one sprite that
// ever gets recolored per round via paletteOverride).
const SPRITE_DEFS = {
  stakeholder: {
    viewBox: [0, 0, 32, 42],
    wobble: 1,
    defaultAccent: 'markerRed',
    strokes: [
      { d: 'M9,9 C7,3 16,1 21,5 C26,8 24,15 18,16 C12,17 10,15 9,9 Z', color: 'ink', width: 1.6, fill: 'paper' },
      { d: 'M10,17 C7,23 6,32 9,39 C15,42 21,41 26,38 C28,31 26,20 22,16 C18,14 13,14 10,17 Z', color: 'ink', width: 1.7, fill: 'accent' },
      { d: 'M22,19 C28,17 32,12 31,6', color: 'ink', width: 1.5, cap: 'round' },
      { d: 'M11,20 C7,24 6,29 8,33', color: 'ink', width: 1.5, cap: 'round' },
      { d: 'M13,38 C12,41 9,43 6,44', color: 'ink', width: 1.6, cap: 'round' },
      { d: 'M22,38 C24,41 27,42 30,43', color: 'ink', width: 1.6, cap: 'round' },
    ],
  },
  dockworker: {
    viewBox: [0, 0, 32, 42],
    wobble: 0.7,
    strokes: [
      { d: 'M9,10 C7,4 16,2 21,6 C26,9 24,15 18,16 C12,17 10,15 9,10 Z', color: 'ink', width: 1.6, fill: 'paper' },
      { d: 'M5,8 C10,3 21,3 26,8 C24,7 8,7 5,8 Z', color: 'ink', width: 1.4, fill: 'markerAmber' },
      { d: 'M10,17 C7,23 6,32 9,39 C15,42 21,41 26,38 C28,31 26,20 22,16 C18,14 13,14 10,17 Z', color: 'ink', width: 1.7, fill: 'markerBlue' },
      { d: 'M23,19 C29,18 31,13 30,8', color: 'ink', width: 1.5, cap: 'round' },
      { d: 'M10,21 C6,25 5,30 7,34', color: 'ink', width: 1.5, cap: 'round' },
      { d: 'M12,38 C11,41 8,43 5,44', color: 'ink', width: 1.6, cap: 'round' },
      { d: 'M23,38 C25,41 28,42 31,43', color: 'ink', width: 1.6, cap: 'round' },
    ],
  },
  crate: {
    viewBox: [0, 0, 34, 26],
    wobble: 0.6,
    strokes: [
      { d: 'M2,3 L31,1 L33,22 L4,25 Z', color: 'ink', width: 1.8, fill: 'markerAmber' },
      { d: 'M2,3 L4,25', color: 'ink', width: 1.4 },
      { d: 'M31,1 L33,22', color: 'ink', width: 1.4 },
      { d: 'M3,13 L32,11', color: 'ink', width: 1.3 },
      { d: 'M5,4 L30,20', color: 'inkSoft', width: 1.2 },
      { d: 'M30,3 L6,21', color: 'inkSoft', width: 1.2 },
    ],
  },
  seagull: {
    viewBox: [0, 0, 26, 14],
    wobble: 1.2,
    strokes: [
      { d: 'M1,9 C4,3 8,9 13,5 C18,9 22,3 25,9', color: 'ink', width: 1.6, cap: 'round' },
      { d: 'M13,5 L13,8', color: 'markerAmber', width: 1.4, cap: 'round' },
    ],
  },
  buoy: {
    viewBox: [0, 0, 16, 22],
    wobble: 0.5,
    strokes: [
      { d: 'M8,2 C12,2 14,7 13,12 C12,17 4,17 3,12 C2,7 4,2 8,2 Z', color: 'ink', width: 1.6, fill: 'markerRed' },
      { d: 'M2.5,10 L13.5,9.4', color: 'ink', width: 1.3 },
      { d: 'M7,1 C8,0.5 9,0.5 9,1.4 C9,2 8,2.2 7,1.8 Z', color: 'ink', width: 1, fill: 'inkSoft' },
    ],
  },
  porthole: {
    viewBox: [0, 0, 20, 20],
    wobble: 0.5,
    strokes: [
      { d: 'M10,2 C15,2 18,6 18,10 C18,15 14,18 10,18 C5,18 2,14 2,10 C2,5 6,2 10,2 Z', color: 'ink', width: 1.6, fill: 'paper' },
      { d: 'M10,5 C13,5 15,7 15,10 C15,13 13,15 10,15 C7,15 5,13 5,10 C5,7 7,5 10,5 Z', color: 'ink', width: 1, fill: 'markerBlue', opacity: 0.45 },
      { d: 'M3,7 L1,6', color: 'ink', width: 1.2, cap: 'round' },
      { d: 'M17,13 L19,14', color: 'ink', width: 1.2, cap: 'round' },
    ],
  },
  rope: {
    viewBox: [0, 0, 26, 12],
    wobble: 0.4,
    strokes: [
      { d: 'M1,6 C5,1 9,11 13,6 C17,1 21,11 25,6', color: 'ink', width: 1.5, cap: 'round' },
      { d: 'M1,7 C5,2.5 9,10.5 13,6.5 C17,2.5 21,10.5 25,6.8', color: 'inkSoft', width: 0.9, cap: 'round', opacity: 0.6 },
    ],
  },
  tugboat: {
    viewBox: [0, 0, 60, 38],
    wobble: 0.3,
    defaultAccent: 'markerBlue',
    strokes: [
      { d: 'M22,3 C24,2 30,2 32,3 L32,13 L22,13 Z', color: 'ink', width: 1.6, fill: 'paper' },
      { d: 'M25,7 L29,7 L29,10 L25,10 Z', color: 'ink', width: 1, fill: 'markerBlue' },
      { d: 'M6,14 C6,12 50,11 54,14 L58,24 C50,28 10,29 2,24 Z', color: 'ink', width: 2, fill: 'accent' },
      { d: 'M2,24 L58,24', color: 'ink', width: 1.8 },
      { d: 'M0,29 C8,26 14,32 22,29 C30,26 36,32 44,29 C52,26 58,32 60,29', color: 'markerBlue', width: 1.4, cap: 'round' },
    ],
  },
};

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Render a sprite as an <svg> whose paths are hand-authored doodle strokes.
 * Returns { el, width, height } in virtual scene px (before scene scaling).
 */
function renderDoodleArt(spriteId, opts = {}) {
  const def = SPRITE_DEFS[spriteId];
  if (!def) throw new Error(`Unknown sprite: ${spriteId}`);
  const scale = opts.scale || 1;
  const [vx, vy, vw, vh] = def.viewBox;
  const width = vw * scale;
  const height = vh * scale;

  const roleMap = Object.assign({ accent: def.defaultAccent || 'markerBlue' }, opts.paletteOverride || {});
  const resolve = (key) => {
    const token = roleMap[key] || key;
    return DOODLE_PALETTE[token] || token;
  };

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.classList.add('doodle-art');

  const rot = (Math.random() * 6 - 3) * (def.wobble ?? 1);
  svg.style.transform = `rotate(${rot.toFixed(2)}deg)`;

  def.strokes.forEach((s) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', s.d);
    path.style.stroke = resolve(s.color);
    path.style.strokeWidth = s.width || 1.5;
    path.style.strokeLinecap = s.cap || 'round';
    path.style.strokeLinejoin = 'round';
    path.style.fill = s.fill ? resolve(s.fill) : 'none';
    if (s.opacity != null) path.style.opacity = s.opacity;
    svg.appendChild(path);
  });

  return { el: svg, width, height };
}
