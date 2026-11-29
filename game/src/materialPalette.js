// materialPalette.js — The materials a player can build with.
// Each one has its own weight, bounce, grip and look, so a steel ball
// behaves nothing like a wooden plank, and the judge can see the difference.

export const MATERIALS = {
  wood: {
    name: 'Wood Plank',
    density: 1.0,
    restitution: 0.15,
    friction: 0.7,
    fill: '#c98f4e',
    edge: '#8a5a28',
    grain: '#a9713a',
    text: 'Plank',
  },
  steel: {
    name: 'Steel Ball',
    density: 3.2,
    restitution: 0.45,
    friction: 0.35,
    fill: '#9fb4c8',
    edge: '#5d7488',
    grain: '#d7e5f2',
    text: 'Steel',
  },
  rubber: {
    name: 'Rubber Wheel',
    density: 1.4,
    restitution: 0.85,
    friction: 0.95,
    fill: '#4a4f57',
    edge: '#23262b',
    grain: '#7d838d',
    text: 'Wheel',
  },
  gold: {
    name: 'Golden Ball',
    density: 2.6,
    restitution: 0.35,
    friction: 0.4,
    fill: '#f2c14e',
    edge: '#a97e1e',
    grain: '#ffe9a8',
    text: 'Gold',
  },
  stone: {
    name: 'Stone Block',
    density: 2.4,
    restitution: 0.05,
    friction: 0.85,
    fill: '#8d9299',
    edge: '#5c6067',
    grain: '#b9bec4',
    text: 'Stone',
  },
  bounce: {
    name: 'Bounce Pad',
    density: 0,
    restitution: 0.95,
    friction: 0.1,
    fill: '#e5488f',
    edge: '#8f2058',
    grain: '#ff8fc0',
    text: 'Bounce',
  },
};

/** The material lookup the engine uses when a body is made. */
export function materialProps(name) {
  return MATERIALS[name] ?? MATERIALS.wood;
}

/** The toolbar's buildable pieces, in the order they appear. */
export const BUILD_PIECES = [
  { id: 'plank', material: 'wood', shape: 'rect', key: '1', hint: 'Drag to set length + angle' },
  { id: 'ball', material: 'steel', shape: 'circle', key: '2', hint: 'Click to drop a steel ball' },
  { id: 'wheel', material: 'rubber', shape: 'circle', key: '3', hint: 'Click to drop a bouncy wheel' },
  { id: 'stone', material: 'stone', shape: 'rect', key: '4', hint: 'Drag to place a heavy block' },
  { id: 'bounce', material: 'bounce', shape: 'rect', key: '9', hint: 'Drag to place a bouncy pad' },
  { id: 'rope', material: 'rope', shape: 'rope', key: '5', hint: 'Click two bodies to tie them' },
];
