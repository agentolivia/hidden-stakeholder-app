// Emoji-based sprites: each is a single native emoji glyph rendered at a
// fixed size, instead of hand-authored art. Emoji are already universally
// recognizable at small scale, which hand-drawn strokes and pixel art both
// struggled with here. Per-round camouflage (difficulty curve) is handled
// by the caller via CSS filters (grayscale/hue-rotate) on the returned
// element, since emoji glyphs can't be recolored per-region like SVG fills.
'use strict';

// Each sprite: { emoji, size: <px box side length at scale 1> }
const EMOJI_SPRITES = {
  stakeholder: { emoji: '\u{1F9D1}‍\u{1F4BC}', size: 34 }, // office worker
  dockworker: { emoji: '\u{1F477}', size: 34 }, // construction worker
  crate: { emoji: '\u{1F4E6}', size: 32 }, // package
  seagull: { emoji: '\u{1F426}', size: 22 }, // bird
  buoy: { emoji: '\u{1F6DF}', size: 26 }, // ring buoy
  porthole: { emoji: '\u{1F440}', size: 24 }, // eyes, peeking through a porthole
  rope: { emoji: '\u{1FA79}', size: 26 }, // knot
  tugboat: { emoji: '\u{1F6A2}', size: 52 }, // ship
};

/**
 * Render a sprite as a single emoji glyph in a fixed-size box.
 * Returns { el, width, height } in virtual scene px (before scene scaling).
 */
function renderSprite(spriteId, opts = {}) {
  const def = EMOJI_SPRITES[spriteId];
  if (!def) throw new Error(`Unknown sprite: ${spriteId}`);
  const scale = opts.scale || 1;
  const size = def.size * scale;

  const el = document.createElement('span');
  el.className = 'sprite-glyph';
  el.textContent = def.emoji;
  el.style.fontSize = `${size}px`;

  const rot = Math.random() * 16 - 8;
  el.style.transform = `rotate(${rot.toFixed(2)}deg)`;

  return { el, width: size, height: size };
}
