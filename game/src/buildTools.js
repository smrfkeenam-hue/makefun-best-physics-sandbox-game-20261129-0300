// buildTools.js — The toolbar's verbs: place pieces, grab bodies, erase,
// blast things apart, and blow wind. The game loop owns the mouse; this
// file owns what each tool does with it.

import { createBody, addBody, removeBody, bodyAtPoint, applyRadialBlast } from './physicsEngine.js';
import { createRopeJoint, worldPointOf } from './ropeConstraints.js';
import { materialProps } from './materialPalette.js';

export const TOOL_LIST = [
  { id: 'grab', name: 'Grab', key: 'G', hint: 'Drag any piece around' },
  { id: 'plank', name: 'Plank', key: '1', hint: 'Drag to set length + angle' },
  { id: 'ball', name: 'Steel Ball', key: '2', hint: 'Click to drop a ball' },
  { id: 'wheel', name: 'Wheel', key: '3', hint: 'Click to drop a wheel' },
  { id: 'stone', name: 'Stone Block', key: '4', hint: 'Drag to place a block' },
  { id: 'bounce', name: 'Bounce Pad', key: '9', hint: 'Drag to place a bouncy pad' },
  { id: 'rope', name: 'Rope', key: '5', hint: 'Click two bodies to tie them' },
  { id: 'blast', name: 'Blast', key: 'B', hint: 'Click to blow things apart' },
  { id: 'wind', name: 'Wind', key: 'W', hint: 'Drag to blow a gust' },
  { id: 'erase', name: 'Eraser', key: 'E', hint: 'Click a piece to remove it' },
];

export function toolById(id) {
  return TOOL_LIST.find((t) => t.id === id) ?? TOOL_LIST[0];
}

/**
 * Spawn a piece at a point (click tools). Returns the new body, or null
 * when the tool does not spawn on a click.
 */
export function spawnPieceAt(world, toolId, x, y) {
  if (toolId === 'ball') {
    const m = materialProps('steel');
    return addBody(world, createBody('circle', x, y, {
      r: 16, material: 'steel', density: m.density,
      restitution: m.restitution, friction: m.friction, color: m.fill,
    }));
  }
  if (toolId === 'wheel') {
    const m = materialProps('rubber');
    return addBody(world, createBody('circle', x, y, {
      r: 22, material: 'rubber', density: m.density,
      restitution: m.restitution, friction: m.friction, color: m.fill,
    }));
  }
  return null;
}

/**
 * Spawn a dragged piece between two points (plank, stone). The drag's
 * length sets the size and its direction sets the angle.
 */
export function spawnDraggedPiece(world, toolId, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return null;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const angle = Math.atan2(dy, dx);
  if (toolId === 'plank') {
    const m = materialProps('wood');
    const w = Math.min(Math.max(len, 40), 320);
    return addBody(world, createBody('rect', cx, cy, {
      w, h: 18, angle, material: 'wood', density: m.density,
      restitution: m.restitution, friction: m.friction, color: m.fill,
    }));
  }
  if (toolId === 'stone') {
    const m = materialProps('stone');
    const w = Math.min(Math.max(len, 40), 220);
    return addBody(world, createBody('rect', cx, cy, {
      w, h: Math.min(w * 0.7, 90), angle, material: 'stone', density: m.density,
      restitution: m.restitution, friction: m.friction, color: m.fill,
    }));
  }
  if (toolId === 'bounce') {
    // A bounce pad is a fixed trampoline: a static, near-perfectly
    // elastic slab the player drags to size. Anything landing on it
    // springs back up at ~95% of its impact speed.
    const m = materialProps('bounce');
    const w = Math.min(Math.max(len, 40), 260);
    return addBody(world, createBody('rect', cx, cy, {
      w, h: 16, angle, material: 'bounce', density: 0,
      restitution: m.restitution, friction: m.friction, color: m.fill,
      isStatic: true,
    }));
  }
  return null;
}

/** The ghost outline a drag tool shows before the player releases. */
export function dragPreview(toolId, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 12) return null;
  if (toolId === 'plank') return { shape: 'rect', w: Math.min(Math.max(len, 40), 320), h: 18 };
  if (toolId === 'stone') {
    const w = Math.min(Math.max(len, 40), 220);
    return { shape: 'rect', w, h: Math.min(w * 0.7, 90) };
  }
  if (toolId === 'bounce') return { shape: 'rect', w: Math.min(Math.max(len, 40), 260), h: 16 };
  return null;
}

/**
 * The rope tool: two clicks tie two bodies (or a body to a fixed point).
 * Returns 'first' when the first end is picked, 'tied' when the rope is
 * made, or null when the click hit nothing tieable.
 */
export function ropeToolClick(world, state, x, y) {
  const body = bodyAtPoint(world, x, y);
  let local = { x: 0, y: 0 };
  let anchorBody = body;
  if (body) {
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    local = {
      x: (x - body.x) * c - (y - body.y) * s,
      y: (x - body.x) * s + (y - body.y) * c,
    };
  } else {
    // No body: tie to a fixed point in the air (a ceiling anchor).
    anchorBody = null;
    local = { x, y };
  }
  if (!state.ropeFirst) {
    state.ropeFirst = { body: anchorBody, local };
    return 'first';
  }
  const first = state.ropeFirst;
  state.ropeFirst = null;
  // A rope from a point to itself is useless.
  if (first.body === anchorBody && first.local.x === local.x && first.local.y === local.y) return null;
  const joint = createRopeJoint(first.body, first.local, anchorBody, local, {});
  world.joints.push(joint);
  return 'tied';
}

/** Erase the topmost body under the cursor. Returns true when one was removed. */
export function eraseAt(world, x, y) {
  const body = bodyAtPoint(world, x, y);
  if (!body) return false;
  removeBody(world, body);
  return true;
}

/** A blast: shove everything near the click away, with a flash. */
export function blastAt(world, x, y) {
  const moved = applyRadialBlast(world, x, y, 190, 620);
  return { x, y, moved, radius: 190 };
}

/** A wind gust: push every body along the drag direction, stronger up close. */
export function windGust(world, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 20) return 0;
  const ux = dx / len;
  const uy = dy / len;
  const power = Math.min(420, 140 + len * 0.9);
  let pushed = 0;
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    const bx = body.x - x1;
    const by = body.y - y1;
    const along = bx * ux + by * uy;
    const across = Math.abs(bx * -uy + by * ux);
    if (along < -40 || along > 420 || across > 260) continue;
    const falloff = 1 - across / 260;
    body.vx += ux * power * falloff * body.invMass * 0.12;
    body.vy += uy * power * falloff * body.invMass * 0.12;
    pushed++;
  }
  return pushed;
}

/** Flip gravity: the world falls up until flipped back. */
export function flipGravity(world) {
  world.gravity = -world.gravity;
  return world.gravity;
}
