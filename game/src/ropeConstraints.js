// ropeConstraints.js — Distance joints: ropes that hold bodies together,
// sag under load, and snap when pulled too hard. Solved with position
// corrections after the collision passes, like a verlet rope.

/**
 * A rope joint between two anchor points. Each end is either a body plus a
 * local offset, or a fixed world point (body null). restLength is the rope's
 * length at rest; breakForce is the pull that snaps it.
 */
export function createRopeJoint(a, aLocal, b, bLocal, options = {}) {
  const pa = worldPointOf(a, aLocal);
  const pb = worldPointOf(b, bLocal);
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  return {
    kind: 'rope',
    a, aLocal,
    b, bLocal,
    restLength: options.restLength ?? rest,
    breakForce: options.breakForce ?? 900,
    maxStretch: options.maxStretch ?? 1.6,
    broken: false,
    slack: 0,
  };
}

/** A local offset on a body, or a fixed point, in world space. */
export function worldPointOf(body, local) {
  if (!body) return { x: local.x, y: local.y };
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    x: body.x + local.x * c - local.y * s,
    y: body.y + local.x * s + local.y * c,
  };
}

/** Move a body so a local point lands on a world target (used by the solver). */
function moveBodyPointTo(body, local, tx, ty, weight) {
  if (!body || body.invMass === 0) return;
  const p = worldPointOf(body, local);
  body.x += (tx - p.x) * weight;
  body.y += (ty - p.y) * weight;
}

/** Velocity of a body at a local point (spin included), or zero for a fixed point. */
function velocityAtLocal(body, local) {
  if (!body) return { x: 0, y: 0 };
  const p = worldPointOf(body, local);
  const rx = p.x - body.x;
  const ry = p.y - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

/**
 * Solve every rope joint once: pull the ends together when stretched past
 * rest length, never push them apart (a rope cannot push). Returns the
 * joints that snapped this pass.
 */
export function solveRopeJoints(world, _dt) {
  const snapped = [];
  for (const joint of world.joints) {
    if (joint.broken) continue;
    const pa = worldPointOf(joint.a, joint.aLocal);
    const pb = worldPointOf(joint.b, joint.bLocal);
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const stretch = dist / joint.restLength;
    joint.slack = Math.max(0, 1 - stretch);
    // Snap: pulled far past its length.
    if (stretch > joint.maxStretch) {
      joint.broken = true;
      snapped.push(joint);
      continue;
    }
    // Slack rope: nothing to do.
    if (dist <= joint.restLength) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    const correction = (dist - joint.restLength) * 0.5;
    const wa = joint.a && joint.a.invMass > 0 ? 1 : 0;
    const wb = joint.b && joint.b.invMass > 0 ? 1 : 0;
    const total = wa + wb;
    if (total === 0) continue;
    const pull = correction / total;
    if (wa) moveBodyPointTo(joint.a, joint.aLocal, pa.x + nx * pull * wa, pa.y + ny * pull * wa, 1);
    if (wb) moveBodyPointTo(joint.b, joint.bLocal, pb.x - nx * pull * wb, pb.y - ny * pull * wb, 1);
    // Damp the velocity that is stretching the rope, for every end that
    // can move — a fixed anchor counts as a body with zero velocity.
    // Without this a hanging body falls faster every frame while the rope
    // only corrects where it is, and its speed grows without bound.
    const va = velocityAtLocal(joint.a, joint.aLocal);
    const vb = velocityAtLocal(joint.b, joint.bLocal);
    const rvx = vb.x - va.x;
    const rvy = vb.y - va.y;
    const along = rvx * nx + rvy * ny;
    if (along > 0) {
      const invA = joint.a ? joint.a.invMass : 0;
      const invB = joint.b ? joint.b.invMass : 0;
      const invSum = invA + invB;
      if (invSum > 0) {
        const damp = along * 0.5;
        if (joint.a && invA > 0) {
          joint.a.vx += nx * damp * (invA / invSum);
          joint.a.vy += ny * damp * (invA / invSum);
        }
        if (joint.b && invB > 0) {
          joint.b.vx -= nx * damp * (invB / invSum);
          joint.b.vy -= ny * damp * (invB / invSum);
        }
      }
    }
  }
  if (snapped.length > 0) {
    world.joints = world.joints.filter((j) => !j.broken);
  }
  return snapped;
}

/** The rope's visible path: a sagging curve between its two ends. */
export function ropePathPoints(joint, segments = 10) {
  const pa = worldPointOf(joint.a, joint.aLocal);
  const pb = worldPointOf(joint.b, joint.bLocal);
  const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  // Sag grows with slack: a taut rope is straight, a slack one droops.
  const sag = Math.max(0, (joint.restLength - dist)) * 0.35 + dist * 0.02;
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = pa.x + (pb.x - pa.x) * t;
    const y = pa.y + (pb.y - pa.y) * t + Math.sin(t * Math.PI) * sag;
    points.push({ x, y });
  }
  return points;
}
