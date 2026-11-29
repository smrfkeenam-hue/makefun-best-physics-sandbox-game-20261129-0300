// physicsEngine.js — TUMBLEWORKS' own 2D rigid-body engine.
// Circles and rectangles, gravity, SAT collision, sequential impulses.
// No libraries: every line here was written for this game.

export const GRAVITY_DEFAULT = 1400; // px / s^2
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;

let nextBodyId = 1;

/**
 * A body: position, velocity, angle, spin, mass, and how bouncy / grippy it is.
 * Static bodies (ground, walls, anchors) have infinite mass and never move.
 */
export function createBody(shape, x, y, options = {}) {
  const body = {
    id: nextBodyId++,
    shape, // 'circle' | 'rect'
    x, y,
    vx: 0, vy: 0,
    angle: options.angle ?? 0,
    angVel: 0,
    material: options.material ?? 'wood',
    restitution: options.restitution ?? 0.2,
    friction: options.friction ?? 0.6,
    isStatic: options.isStatic ?? false,
    sleeping: false,
    // circle
    r: options.r ?? 0,
    // rect
    w: options.w ?? 0,
    h: options.h ?? 0,
    // set below
    mass: 0, invMass: 0,
    inertia: 0, invInertia: 0,
    color: options.color ?? '#c98f4e',
    label: options.label ?? '',
  };
  const density = options.density ?? 1;
  if (shape === 'circle') {
    body.mass = Math.PI * body.r * body.r * density * 0.001;
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.mass = body.w * body.h * density * 0.001;
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  if (body.isStatic) {
    body.mass = Infinity;
    body.invMass = 0;
    body.inertia = Infinity;
    body.invInertia = 0;
  } else {
    body.invMass = 1 / body.mass;
    body.invInertia = 1 / body.inertia;
  }
  return body;
}

/** The world: every body, every joint, the floor and the walls. */
export function createPhysicsWorld(width = WORLD_WIDTH, height = WORLD_HEIGHT) {
  const world = {
    width, height,
    gravity: GRAVITY_DEFAULT,
    bodies: [],
    joints: [],
    statics: [],
    impacts: [], // {x, y, strength} filled by the solver each step, read by effects
    stepCount: 0,
  };
  // Floor, ceiling and side walls as static rectangles.
  world.statics.push(createBody('rect', width / 2, height + 20, { w: width + 200, h: 40, isStatic: true, material: 'stone' }));
  world.statics.push(createBody('rect', -20, height / 2, { w: 40, h: height * 2, isStatic: true, material: 'stone' }));
  world.statics.push(createBody('rect', width + 20, height / 2, { w: 40, h: height * 2, isStatic: true, material: 'stone' }));
  world.statics.push(createBody('rect', width / 2, -60, { w: width + 200, h: 40, isStatic: true, material: 'stone' }));
  return world;
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) world.bodies.splice(i, 1);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

/** All bodies, dynamic first then static, for collision tests. */
function allCollidables(world) {
  return world.bodies.concat(world.statics);
}

/** A rect's four corners in world space. */
export function rectCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const pts = [
    [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh],
  ];
  return pts.map(([px, py]) => ({
    x: body.x + px * c - py * s,
    y: body.y + px * s + py * c,
  }));
}

/** Project a set of points on an axis; returns [min, max]. */
function projectPoints(points, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/**
 * One contact between two bodies: the point, the normal (from a to b),
 * and how deep they overlap. Null when they do not touch.
 */
function collideBodies(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'rect') {
    const c = collideCircleRect(a, b, true);
    if (!c) return null;
    // collideCircleRect returns the normal from the rect toward the
    // circle; a is the circle, so the a-to-b normal is the opposite.
    c.nx = -c.nx;
    c.ny = -c.ny;
    return c;
  }
  if (a.shape === 'rect' && b.shape === 'circle') {
    // The rect is `a`, so the rect-to-circle normal is already a-to-b.
    return collideCircleRect(b, a, false);
  }
  return collideRectRect(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const rSum = a.r + b.r;
  if (distSq >= rSum * rSum || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return {
    x: a.x + (dx / dist) * a.r,
    y: a.y + (dy / dist) * a.r,
    nx: dx / dist,
    ny: dy / dist,
    depth: rSum - dist,
  };
}

function collideCircleRect(circle, rect, circleIsA) {
  const c = Math.cos(-rect.angle);
  const s = Math.sin(-rect.angle);
  const lx = (circle.x - rect.x) * c - (circle.y - rect.y) * s;
  const ly = (circle.x - rect.x) * s + (circle.y - rect.y) * c;
  const hw = rect.w / 2;
  const hh = rect.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  let dx = lx - cx;
  let dy = ly - cy;
  const distSq = dx * dx + dy * dy;
  if (distSq >= circle.r * circle.r) return null;
  let nx;
  let ny;
  let depth;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    depth = circle.r - dist;
  } else {
    // Circle centre is inside the rect: push it back out the face it came
    // through, judged by its velocity in the rect's own frame, so a fast
    // ball cannot tunnel through a floor and be shoved out the far side.
    const lvx = circle.vx * c - circle.vy * s;
    const lvy = circle.vx * s + circle.vy * c;
    if (Math.abs(lvy) >= Math.abs(lvx)) {
      if (lvy >= 0) { nx = 0; ny = -1; depth = ly + hh + circle.r; }
      else { nx = 0; ny = 1; depth = hh - ly + circle.r; }
    } else {
      if (lvx >= 0) { nx = -1; ny = 0; depth = lx + hw + circle.r; }
      else { nx = 1; ny = 0; depth = hw - lx + circle.r; }
    }
  }
  // Rotate the normal back to world space.
  const wc = Math.cos(rect.angle);
  const ws = Math.sin(rect.angle);
  const wnx = nx * wc - ny * ws;
  const wny = nx * ws + ny * wc;
  const px = rect.x + (cx * wc - cy * ws);
  const py = rect.y + (cx * ws + cy * wc);
  // Normal must point from a to b: the geometric normal points from the
  // rect toward the circle, so a circle as `a` takes the opposite sign.
  // (An earlier version had this backwards for circle-vs-static pairs,
  // which is why balls fell through the floor: the impulse pushed them in.)
  return { x: px, y: py, nx: wnx, ny: wny, depth };
}

function collideRectRect(a, b) {
  const cornersA = rectCorners(a);
  const cornersB = rectCorners(b);
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = projectPoints(cornersA, axis.x, axis.y);
    const [minB, maxB] = projectPoints(cornersB, axis.x, axis.y);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Face the normal from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact point: the average of the vertices that are actually inside
  // the other rect. (An earlier version averaged the single deepest
  // vertex of each rect, which for a plank on a huge floor picked a floor
  // corner 700px away — the impulse then spun the plank instead of
  // stopping it, and the tower exploded.)
  const contacts = [];
  for (const p of cornersA) if (pointInRect(p.x, p.y, b)) contacts.push(p);
  for (const p of cornersB) if (pointInRect(p.x, p.y, a)) contacts.push(p);
  let cx;
  let cy;
  if (contacts.length > 0) {
    cx = contacts.reduce((s, p) => s + p.x, 0) / contacts.length;
    cy = contacts.reduce((s, p) => s + p.y, 0) / contacts.length;
  } else {
    // Pure edge crossing: fall back to the midpoint between the centres.
    cx = (a.x + b.x) / 2;
    cy = (a.y + b.y) / 2;
  }
  return {
    x: cx,
    y: cy,
    nx, ny,
    depth: minOverlap,
  };
}

/** Whether a world point lies inside a rect body. */
function pointInRect(px, py, body) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const lx = (px - body.x) * c - (py - body.y) * s;
  const ly = (px - body.x) * s + (py - body.y) * c;
  return Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2;
}

/** Velocity of a body at a world point (linear + spin). */
function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return {
    x: body.vx - body.angVel * ry,
    y: body.vy + body.angVel * rx,
  };
}

/** Apply an impulse at a point, changing linear and angular velocity. */
export function applyImpulseAt(body, px, py, jx, jy) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * jy - ry * jx);
}

/** 2D cross product of a lever arm with a direction: r x n. */
function cross2(rx, ry, nx, ny) {
  return rx * ny - ry * nx;
}

/**
 * Resolve one contact with a normal impulse, friction, and a positional
 * push-out. The impulse divides by the effective mass at the contact
 * point — linear mass plus the spin the impulse causes — so a hit at a
 * plank's end spins it instead of exploding it. (An earlier version
 * divided by linear mass alone and gained energy every bounce.)
 */
function resolveContact(world, a, b, contact) {
  const { nx, ny, depth } = contact;
  const rax = contact.x - a.x;
  const ray = contact.y - a.y;
  const rbx = contact.x - b.x;
  const rby = contact.y - b.y;
  const va = velocityAt(a, contact.x, contact.y);
  const vb = velocityAt(b, contact.x, contact.y);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const velAlongNormal = rvx * nx + rvy * ny;
  const rnA = cross2(rax, ray, nx, ny);
  const rnB = cross2(rbx, rby, nx, ny);
  const kN = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (kN === 0) return;
  // Restitution only for real impacts; resting contacts do not bounce.
  // A bounce pad is the one exception: it springs anything back at its
  // own near-perfect restitution, so a pad always bounces what lands on
  // it. Every other pair keeps the v1 rule (the softer of the two).
  const padBounce = a.material === 'bounce' || b.material === 'bounce';
  const restitution = velAlongNormal < -60
    ? (padBounce ? Math.max(a.restitution, b.restitution) : Math.min(a.restitution, b.restitution))
    : 0;
  let jn = 0;
  if (velAlongNormal < 0) {
    jn = -(1 + restitution) * velAlongNormal / kN;
    applyImpulseAt(a, contact.x, contact.y, -jn * nx, -jn * ny);
    applyImpulseAt(b, contact.x, contact.y, jn * nx, jn * ny);
    const impact = Math.abs(velAlongNormal);
    if (impact > 180) {
      world.impacts.push({ x: contact.x, y: contact.y, strength: impact });
    }
  }
  // Friction impulse, capped by the normal impulse just applied.
  const tx = -ny;
  const ty = nx;
  const rnAt = cross2(rax, ray, tx, ty);
  const rnBt = cross2(rbx, rby, tx, ty);
  const kT = a.invMass + b.invMass + a.invInertia * rnAt * rnAt + b.invInertia * rnBt * rnBt;
  if (kT > 0) {
    const va2 = velocityAt(a, contact.x, contact.y);
    const vb2 = velocityAt(b, contact.x, contact.y);
    const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kT;
    const maxFriction = mu * jn;
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    applyImpulseAt(a, contact.x, contact.y, -jt * tx, -jt * ty);
    applyImpulseAt(b, contact.x, contact.y, jt * tx, jt * ty);
  }
  // Positional correction: push the bodies apart so they stop sinking.
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum > 0) {
    const slop = 0.5;
    const correction = Math.max(depth - slop, 0) / invMassSum * 0.6;
    a.x -= nx * correction * a.invMass;
    a.y -= ny * correction * a.invMass;
    b.x += nx * correction * b.invMass;
    b.y += ny * correction * b.invMass;
  }
}

/** A radial blast: everything near (x, y) is shoved away. Returns how many bodies it moved. */
export function applyRadialBlast(world, x, y, radius, power) {
  let moved = 0;
  for (const body of world.bodies) {
    if (body.isStatic) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const force = power * falloff;
    body.vx += (dx / dist) * force;
    body.vy += (dy / dist) * force - force * 0.35;
    body.angVel += (Math.random() - 0.5) * force * 0.02;
    moved++;
  }
  return moved;
}

/** The topmost dynamic body whose shape contains (x, y), or null. */
export function bodyAtPoint(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.shape === 'circle') {
      const dx = x - body.x;
      const dy = y - body.y;
      if (dx * dx + dy * dy <= body.r * body.r) return body;
    } else {
      const c = Math.cos(-body.angle);
      const s = Math.sin(-body.angle);
      const lx = (x - body.x) * c - (y - body.y) * s;
      const ly = (x - body.x) * s + (y - body.y) * c;
      if (Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2) return body;
    }
  }
  return null;
}

/**
 * Advance the world by dt seconds: gravity, integrate, collide, solve joints.
 * Joints are solved by the caller-provided solver (ropeConstraints.js) so the
 * engine itself stays free of joint code.
 */
export function stepPhysics(world, dt, solveJoints) {
  world.impacts.length = 0;
  world.stepCount++;
  const substeps = 2;
  const h = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const body of world.bodies) {
      if (body.isStatic) continue;
      body.vy += world.gravity * h;
      // Gentle air drag so nothing spins forever.
      body.vx *= 0.999;
      body.vy *= 0.9995;
      body.angVel *= 0.995;
      // Speed cap: a body faster than this tunnels through thin floors
      // between substeps, and no contact can catch it fairly.
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > 1500) {
        body.vx *= 1500 / speed;
        body.vy *= 1500 / speed;
      }
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.angVel * h;
    }
    const items = allCollidables(world);
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          if (a.isStatic && b.isStatic) continue;
          // Cheap broad-phase: skip pairs far apart.
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reach = (a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2)
            + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
          if (dx * dx + dy * dy > reach * reach) continue;
          const contact = collideBodies(a, b);
          if (contact) resolveContact(world, a, b, contact);
        }
      }
      if (solveJoints) solveJoints(world, h);
    }
  }
}
