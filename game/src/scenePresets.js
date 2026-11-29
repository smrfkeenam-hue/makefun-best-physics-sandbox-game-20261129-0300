// scenePresets.js — The worlds the game opens with, and the staged
// scenes the screenshots are taken from (?demo=bridge|tower|cart|ropes).
// Each preset builds a real, playable construction out of the same pieces
// the player places — nothing here is drawn, it is all simulated.

import { createBody, addBody } from './physicsEngine.js';
import { createRopeJoint } from './ropeConstraints.js';
import { materialProps } from './materialPalette.js';

function plank(world, x, y, w, angle = 0, material = 'wood', isStatic = false) {
  const m = materialProps(material);
  return addBody(world, createBody('rect', x, y, {
    w, h: 18, angle, material, density: m.density,
    restitution: m.restitution, friction: m.friction, color: m.fill,
    isStatic,
  }));
}

function ball(world, x, y, r, material = 'steel') {
  const m = materialProps(material);
  return addBody(world, createBody('circle', x, y, {
    r, material, density: m.density,
    restitution: m.restitution, friction: m.friction, color: m.fill,
  }));
}

function stoneBlock(world, x, y, w, h) {
  const m = materialProps('stone');
  return addBody(world, createBody('rect', x, y, {
    w, h, angle: 0, material: 'stone', density: m.density,
    restitution: m.restitution, friction: m.friction, color: m.fill,
  }));
}

/** Two stone cliffs with a canyon between them; a plank bridge spans it. */
function buildBridgeScene(world, tracker) {
  // Cliffs: static stone ledges on both sides. The gap is 340px — narrow
  // enough that a five-plank chain spans it without a deep, rope-snapping
  // sag. (A 440px gap sagged until its ropes snapped.)
  addBody(world, createBody('rect', 235, 700, { w: 470, h: 220, angle: 0, isStatic: true, material: 'stone', color: '#6d7278' }));
  addBody(world, createBody('rect', 1045, 700, { w: 470, h: 220, angle: 0, isStatic: true, material: 'stone', color: '#6d7278' }));
  // A stone pier rises from the canyon floor under the middle of the
  // bridge. Ropes constrain positions, not angles, so a free-hanging
  // plank chain cannot resist the ball's weight on one end — the pier
  // carries the middle and the bridge stays level.
  addBody(world, createBody('rect', 640, 695, { w: 70, h: 210, angle: 0, isStatic: true, material: 'stone', color: '#6d7278' }));
  const planks = [];
  for (let i = 0; i < 5; i++) {
    const x = 490 + i * 80;
    const isEnd = i === 0 || i === 4;
    planks.push(plank(world, x, 581, 78, 0, 'wood', isEnd));
  }
  // Two ropes between each pair of planks — top edge and bottom edge —
  // so neighbours cannot hinge and fold the bridge.
  for (let i = 0; i < planks.length - 1; i++) {
    const a = planks[i];
    const b = planks[i + 1];
    world.joints.push(createRopeJoint(a, { x: 36, y: -9 }, b, { x: -36, y: -9 }, { maxStretch: 6 }));
    world.joints.push(createRopeJoint(a, { x: 36, y: 9 }, b, { x: -36, y: 9 }, { maxStretch: 6 }));
  }
  // Safety ropes from the cliffs to the outer planks, with slack so the
  // bridge can settle without snapping them.
  world.joints.push(createRopeJoint(null, { x: 470, y: 560 }, planks[0], { x: -36, y: -9 }, { restLength: 55, maxStretch: 3 }));
  world.joints.push(createRopeJoint(null, { x: 810, y: 560 }, planks[4], { x: 36, y: -9 }, { restLength: 55, maxStretch: 3 }));
  // The golden ball waits on the left cliff, ready to roll.
  const gold = ball(world, 300, 540, 18, 'gold');
  gold.label = 'gold';
  // A steel ball already rolling across the bridge, starting at rest on
  // the second plank so its landing does not shock the bridge. It needs
  // enough speed to climb the bridge's slight crown and reach the basket.
  const rolling = ball(world, 570, 556, 16, 'steel');
  rolling.vx = 220;
  // A second steel ball right behind it, so two balls are in motion.
  // It starts on the left cliff, well behind the gold ball, and reaches
  // the bridge only after the first ball has rolled on to planks 3-4 —
  // the load never doubles up on one plank, which is what snapped the
  // ropes when both balls crossed plank 2 together.
  const trailing = ball(world, 380, 540, 16, 'steel');
  trailing.vx = 170;
  // A leaning plank tower on the left cliff, built by the player and
  // starting to topple: alternating rows tilted a little, so at the
  // frozen moment it reads mid-collapse, with a gold jewel on top.
  const towerX = 150;
  for (let row = 0; row < 4; row++) {
    const y = 560 - row * 34;
    const count = row % 2 === 0 ? 3 : 2;
    const tilt = (row % 2 === 0 ? 1 : -1) * 0.07;
    for (let i = 0; i < count; i++) {
      const x = towerX + (i - (count - 1) / 2) * 78;
      plank(world, x, y, 76, tilt);
    }
  }
  ball(world, towerX, 560 - 4 * 34 - 14, 15, 'gold');
  // A steel wrecking ball swinging over the canyon on a short rope,
  // anchored high above the bridge: its lowest point is y 370, well
  // above the bridge at y 572, so it can never land on the bridge.
  // At the frozen moment it is mid-swing across the open sky.
  const swinging = ball(world, 430, 300, 26, 'steel');
  swinging.vx = 200;
  world.joints.push(createRopeJoint(null, { x: 640, y: 40 }, swinging, { x: 0, y: 0 }, { restLength: 330 }));
  // A crate pyramid on the right cliff, next to the basket: stone below,
  // wood on top, a gold ball crowning it.
  stoneBlock(world, 1170, 570, 60, 40);
  stoneBlock(world, 1232, 570, 60, 40);
  const pyramidTop = addBody(world, createBody('rect', 1201, 528, {
    w: 60, h: 40, angle: 0, material: 'wood', density: 1,
    restitution: 0.15, friction: 0.7, color: '#c98f4e',
  }));
  pyramidTop.label = 'pyramid-top';
  ball(world, 1201, 493, 14, 'gold');
  // The basket on the right cliff.
  tracker.basket = { x: 1050, y: 560, w: 110, h: 60 };
  tracker.activeId = 'bridge';
  return { planks, gold, rolling, trailing, swinging };
}

/** A tall plank tower with a golden jewel on top, on a stone base. */
function buildTowerScene(world, tracker) {
  stoneBlock(world, 640, 730, 340, 60);
  const rows = 6;
  let top = null;
  for (let row = 0; row < rows; row++) {
    const y = 700 - row * 34;
    const count = row % 2 === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const x = 640 + (i - (count - 1) / 2) * 78;
      const p = plank(world, x, y, 76, 0);
      if (row === rows - 1 && i === Math.floor(count / 2)) top = p;
    }
  }
  // The crown jewel, perched on the top plank.
  const jewel = ball(world, 640, 700 - rows * 34 - 16, 15, 'gold');
  jewel.label = 'jewel';
  tracker.jewel = jewel;
  tracker.jewelStartY = jewel.y;
  tracker.activeId = 'tower';
  // A steel wrecking ball swinging in on a rope, mid-swing.
  const wrecking = ball(world, 380, 420, 26, 'steel');
  wrecking.vx = 260;
  world.joints.push(createRopeJoint(null, { x: 380, y: 120 }, wrecking, { x: 0, y: 0 }, { restLength: 320 }));
  return { top, jewel, wrecking };
}

/** A wheeled cart on a ramp, about to launch off the edge.
 * The cart is ONE body — a sled with wheels drawn on it. An earlier
 * version tied a plank bed to two wheel bodies with ropes; the ropes
 * snapped and the cart fell apart. A single body cannot come apart. */
function buildCartScene(world, tracker) {
  // A ramp the cart rolls down: angle +0.5, so the right end is lower
  // and the cart rolls down to the right. (A negative angle slopes the
  // wrong way and the cart rolled off the back.) The ramp ends high
  // enough that the sled actually flies off it — a low ramp just drops
  // the sled onto the floor with no flight.
  const ramp = plank(world, 400, 500, 300, 0.5, 'wood');
  ramp.isStatic = true;
  ramp.invMass = 0;
  ramp.invInertia = 0;
  // The sled: a wide plank with waxed runners (very low friction, so
  // it slides fast) and wheels drawn on it. It starts near the top of
  // the ramp and launches off the end toward the landing pad.
  const sled = addBody(world, createBody('rect', 330, 445, {
    w: 150, h: 34, angle: 0.5, material: 'wood', density: 1,
    restitution: 0.15, friction: 0.05, color: '#c98f4e',
  }));
  sled.label = 'cart';
  sled.vx = 200;
  // Cargo aboard the sled: two stone crates with a plank lashed across
  // them, placed a few pixels above the deck so they settle onto it in
  // the first frames and ride it down the ramp and into the air.
  const crateA = stoneBlock(world, 289, 397, 40, 36);
  crateA.angle = 0.5;
  const crateB = stoneBlock(world, 338, 424, 40, 36);
  crateB.angle = 0.5;
  const lash = addBody(world, createBody('rect', 301, 388, {
    w: 96, h: 14, angle: 0.5, material: 'wood', density: 1,
    restitution: 0.15, friction: 0.7, color: '#c98f4e',
  }));
  lash.label = 'lash';
  // A steel ball rolling down the ramp right behind the sled.
  const chaser = ball(world, 300, 480, 16, 'steel');
  chaser.vx = 150;
  // The landing pad is a BOUNCE PAD now: the sled lands on it and
  // springs back up at ~95% of its impact speed, mid-bounce at the
  // frozen moment. Magenta, with chevrons, so it reads as a trampoline.
  const pad = addBody(world, createBody('rect', 720, 772, {
    w: 200, h: 16, angle: 0, material: 'bounce', density: 0,
    restitution: 0.95, friction: 0.1, color: '#e5488f', isStatic: true,
  }));
  pad.label = 'bounce-pad';
  // A crate stack past the pad for the bouncing sled to smash into,
  // with a gold ball waiting on top.
  stoneBlock(world, 880, 760, 60, 40);
  stoneBlock(world, 942, 760, 60, 40);
  const stackTop = addBody(world, createBody('rect', 911, 718, {
    w: 60, h: 40, angle: 0, material: 'wood', density: 1,
    restitution: 0.15, friction: 0.7, color: '#c98f4e',
  }));
  stackTop.label = 'stack-top';
  ball(world, 911, 683, 14, 'gold');
  // A gold ball waiting at the end for the sled to bump into.
  ball(world, 820, 730, 18, 'gold');
  tracker.activeId = 'freebuild';
  return { sled, ramp, pad, chaser };
}

/** A crate pyramid about to be smashed by a swinging wrecking ball.
 * The pyramid is blocks resting on the floor — stable by construction —
 * and the ball swings in on a rope. The shot catches the smash mid-flight.
 * (A rope-deck bridge folded like the first bridge did, so this scene
 * uses stacked blocks instead of a hanging chain.) */
function buildSmashScene(world, tracker) {
  // A pyramid of stone blocks: 3 on the floor, 2 on top, 1 crowning it,
  // with a gold ball balanced on the very top.
  const baseY = 770;
  const blockW = 84;
  const blockH = 56;
  for (let i = 0; i < 3; i++) {
    stoneBlock(world, 880 + (i - 1) * (blockW + 4), baseY, blockW, blockH);
  }
  for (let i = 0; i < 2; i++) {
    stoneBlock(world, 880 + (i - 0.5) * (blockW + 4), baseY - blockH - 2, blockW, blockH);
  }
  // The crowning block is WOOD, not stone: it is light enough for the
  // wrecking ball to knock it clean off, where a stone block just sat
  // there and absorbed the hit.
  const topBlock = addBody(world, createBody('rect', 880, baseY - 2 * (blockH + 2), {
    w: blockW, h: blockH, angle: 0, material: 'wood', density: 1,
    restitution: 0.15, friction: 0.7, color: '#c98f4e',
  }));
  topBlock.label = 'crown-block';
  const crown = ball(world, 880, baseY - 3 * (blockH + 2) - 14, 15, 'gold');
  crown.label = 'crown';
  // A steel ball resting on the floor nearby for scale.
  ball(world, 640, 760, 16, 'steel');
  // The wrecking ball: a heavy steel ball on a long rope, hung from
  // directly above the pyramid's top block and released at 55 degrees,
  // so it swings into the top block's flat left face at full speed.
  // (Anchoring above the middle row put the ball's arc too low — it
  // wedged in the step between rows and stopped dead. The top face has
  // open air above it, so nothing can wedge the ball there.)
  const wrecking = ball(world, 372, 386, 30, 'steel');
  world.joints.push(createRopeJoint(null, { x: 880, y: 30 }, wrecking, { x: 0, y: 0 }, { restLength: 620 }));
  tracker.activeId = 'freebuild';
  return { crown, wrecking };
}

export const PRESET_SCENES = {
  bridge: buildBridgeScene,
  tower: buildTowerScene,
  cart: buildCartScene,
  smash: buildSmashScene,
};

/**
 * Clear the world and load a preset. Returns whatever the preset built,
 * for the screenshot tool to inspect.
 */
export function loadPresetScene(world, tracker, name) {
  world.bodies.length = 0;
  world.joints.length = 0;
  tracker.won = false;
  tracker.winTime = 0;
  tracker.elapsed = 0;
  tracker.basket = null;
  tracker.jewel = null;
  const build = PRESET_SCENES[name] ?? PRESET_SCENES.bridge;
  return build(world, tracker);
}
