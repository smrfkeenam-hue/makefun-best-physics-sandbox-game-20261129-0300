// gameMain.js — TUMBLEWORKS: boot, game loop, rendering, mouse input.
// The game is a canvas plus a DOM toolbar. Everything the player sees
// comes from the physics world; nothing is pre-rendered.

import {
  createPhysicsWorld, createBody, addBody, stepPhysics, bodyAtPoint,
  rectCorners, WORLD_WIDTH, WORLD_HEIGHT,
} from './physicsEngine.js';
import { solveRopeJoints, ropePathPoints } from './ropeConstraints.js';
import { materialProps } from './materialPalette.js';
import {
  TOOL_LIST, toolById, spawnPieceAt, spawnDraggedPiece, dragPreview,
  ropeToolClick, eraseAt, blastAt, windGust, flipGravity,
} from './buildTools.js';
import {
  CHALLENGES, createChallengeTracker, updateChallengeTracker,
  challengeStatusLine, addChaosScore,
} from './challengeGoals.js';
import {
  createParticleField, spawnImpactBurst, spawnDustPuff, spawnBlastFlash,
  updateParticles, recordTrail, drawParticles,
} from './particleEffects.js';
import {
  createSoundBoard, unlockSoundBoard, playImpact, playClick, playWin,
} from './audioBlips.js';
import { loadPresetScene } from './scenePresets.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const world = createPhysicsWorld(WORLD_WIDTH, WORLD_HEIGHT);
const tracker = createChallengeTracker();
const field = createParticleField();
const board = createSoundBoard();

const toolState = {
  tool: 'grab',
  ropeFirst: null,
  paused: false,
  gravityFlipped: false,
  mouse: { x: 0, y: 0, down: false },
  dragStart: null,
  dragCurrent: null,
  grabbed: null,
  grabOffset: { x: 0, y: 0 },
  windStart: null,
  demoFrozen: false,
};

let snappedThisStep = [];
function jointSolver(w, dt) {
  const snapped = solveRopeJoints(w, dt);
  if (snapped.length > 0) snappedThisStep.push(...snapped);
}

// ---------------------------------------------------------------- input

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  unlockSoundBoard(board);
  const p = canvasPoint(event);
  toolState.mouse = { x: p.x, y: p.y, down: true };
  const tool = toolState.tool;
  if (tool === 'grab') {
    const body = bodyAtPoint(world, p.x, p.y);
    if (body && !body.isStatic) {
      toolState.grabbed = body;
      toolState.grabOffset = { x: p.x - body.x, y: p.y - body.y };
    }
    return;
  }
  if (tool === 'plank' || tool === 'stone' || tool === 'bounce' || tool === 'wind') {
    toolState.dragStart = p;
    toolState.dragCurrent = p;
    return;
  }
  if (tool === 'ball' || tool === 'wheel') {
    const placed = spawnPieceAt(world, tool, p.x, p.y);
    if (placed) {
      tracker.piecesPlaced++;
      playClick(board);
      spawnDustPuff(field, p.x, p.y, 4);
    }
    return;
  }
  if (tool === 'rope') {
    const result = ropeToolClick(world, toolState, p.x, p.y);
    if (result === 'tied') playClick(board);
    return;
  }
  if (tool === 'blast') {
    const blast = blastAt(world, p.x, p.y);
    spawnBlastFlash(field, blast.x, blast.y, blast.radius);
    playImpact(board, 600);
    tracker.blastsUsed++;
    return;
  }
  if (tool === 'erase') {
    if (eraseAt(world, p.x, p.y)) playClick(board);
  }
});

canvas.addEventListener('pointermove', (event) => {
  const p = canvasPoint(event);
  toolState.mouse = { x: p.x, y: p.y, down: toolState.mouse.down };
  if (toolState.dragStart) toolState.dragCurrent = p;
});

window.addEventListener('pointerup', (event) => {
  const p = canvasPoint(event);
  toolState.mouse.down = false;
  if (toolState.dragStart) {
    const tool = toolState.tool;
    if (tool === 'plank' || tool === 'stone' || tool === 'bounce') {
      const placed = spawnDraggedPiece(world, tool, toolState.dragStart.x, toolState.dragStart.y, p.x, p.y);
      if (placed) {
        tracker.piecesPlaced++;
        playClick(board);
      }
    } else if (tool === 'wind') {
      windGust(world, toolState.dragStart.x, toolState.dragStart.y, p.x, p.y);
    }
    toolState.dragStart = null;
    toolState.dragCurrent = null;
  }
  toolState.grabbed = null;
});

window.addEventListener('keydown', (event) => {
  if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
  const key = event.key.toLowerCase();
  const tool = TOOL_LIST.find((t) => t.key.toLowerCase() === key);
  if (tool) {
    setTool(tool.id);
    return;
  }
  if (key === ' ') {
    event.preventDefault();
    togglePause();
  }
});

// ---------------------------------------------------------------- HUD

const toolbarEl = document.getElementById('toolbar');
const hintEl = document.getElementById('hint-bar');
const goalEl = document.getElementById('goal-line');
const piecesEl = document.getElementById('stat-pieces');
const scoreEl = document.getElementById('stat-score');
const bannerEl = document.getElementById('win-banner');

function setTool(id) {
  toolState.tool = id;
  toolState.ropeFirst = null;
  for (const button of toolbarEl.querySelectorAll('button[data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === id);
  }
  const tool = toolById(id);
  hintEl.textContent = `${tool.name} — ${tool.hint}  ·  Space pauses · G grabs · B blasts · W blows wind`;
}

function buildToolbar() {
  for (const tool of TOOL_LIST) {
    const button = document.createElement('button');
    button.dataset.tool = tool.id;
    button.textContent = `${tool.name} [${tool.key}]`;
    button.addEventListener('click', () => setTool(tool.id));
    toolbarEl.appendChild(button);
  }
}

function buildChallengeSelect() {
  const select = document.getElementById('challenge-select');
  for (const challenge of CHALLENGES) {
    const option = document.createElement('option');
    option.value = challenge.id;
    option.textContent = challenge.name;
    select.appendChild(option);
  }
  select.addEventListener('change', () => {
    // Switching challenge loads its scene: bridge and tower have their
    // own, free build gets the cart ramp.
    const scene = select.value === 'tower' ? 'tower' : select.value === 'freebuild' ? 'cart' : 'bridge';
    loadPresetScene(world, tracker, scene);
    tracker.won = false;
    tracker.winTime = 0;
    tracker.elapsed = 0;
    bannerEl.classList.add('hidden');
    refreshGoalLine();
  });
}

function togglePause() {
  toolState.paused = !toolState.paused;
  document.getElementById('btn-pause').textContent = toolState.paused ? '▶ Play' : '⏸ Pause';
}

function refreshGoalLine() {
  goalEl.textContent = challengeStatusLine(tracker);
}

function refreshStats() {
  piecesEl.textContent = `Pieces: ${tracker.piecesPlaced} placed · ${world.bodies.length} in world`;
  scoreEl.textContent = `Score: ${tracker.score}`;
}

document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-gravity').addEventListener('click', () => {
  flipGravity(world);
  toolState.gravityFlipped = !toolState.gravityFlipped;
  document.getElementById('btn-gravity').textContent = toolState.gravityFlipped ? '⬇ Gravity: Up' : '⬆ Gravity: Down';
});
document.getElementById('btn-reset').addEventListener('click', () => {
  loadPresetScene(world, tracker, tracker.activeId === 'tower' ? 'tower' : 'bridge');
  bannerEl.classList.add('hidden');
  refreshGoalLine();
});
document.getElementById('btn-clear').addEventListener('click', () => {
  world.bodies.length = 0;
  world.joints.length = 0;
  tracker.basket = null;
  tracker.jewel = null;
});
document.getElementById('btn-sound').addEventListener('click', () => {
  board.muted = !board.muted;
  document.getElementById('btn-sound').textContent = board.muted ? '🔇 Sound off' : '🔊 Sound on';
});

// ---------------------------------------------------------------- render

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  grad.addColorStop(0, '#22303f');
  grad.addColorStop(0.6, '#1a2430');
  grad.addColorStop(1, '#12181f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // Faint workshop dot grid.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = 40; x < WORLD_WIDTH; x += 40) {
    for (let y = 40; y < WORLD_HEIGHT; y += 40) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // The floor band, where the physics floor sits.
  ctx.fillStyle = '#2c343f';
  ctx.fillRect(0, WORLD_HEIGHT - 20, WORLD_WIDTH, 20);
  ctx.fillStyle = '#3a4552';
  ctx.fillRect(0, WORLD_HEIGHT - 20, WORLD_WIDTH, 3);
}

function drawBasket() {
  const basket = tracker.basket;
  if (!basket) return;
  ctx.save();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(basket.x - basket.w / 2, basket.y - basket.h / 2);
  ctx.lineTo(basket.x - basket.w / 2, basket.y + basket.h / 2);
  ctx.lineTo(basket.x + basket.w / 2, basket.y + basket.h / 2);
  ctx.lineTo(basket.x + basket.w / 2, basket.y - basket.h / 2);
  ctx.stroke();
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', basket.x, basket.y - basket.h / 2 - 10);
  ctx.restore();
}

function drawBody(body) {
  const m = materialProps(body.material);
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') {
    const grad = ctx.createRadialGradient(-body.r * 0.35, -body.r * 0.35, body.r * 0.1, 0, 0, body.r);
    grad.addColorStop(0, m.grain);
    grad.addColorStop(1, m.fill);
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = m.edge;
    ctx.stroke();
    if (body.material === 'rubber') {
      // Wheel spokes, so spin is visible.
      ctx.strokeStyle = m.edge;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * body.r * 0.25, Math.sin(a) * body.r * 0.25);
        ctx.lineTo(Math.cos(a) * body.r * 0.85, Math.sin(a) * body.r * 0.85);
        ctx.stroke();
      }
    }
    if (body.material === 'gold') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `bold ${Math.max(11, body.r)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
  } else {
    ctx.fillStyle = m.fill;
    ctx.strokeStyle = m.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(-body.w / 2, -body.h / 2, body.w, body.h);
    ctx.fill();
    ctx.stroke();
    // Wood grain lines along the plank.
    if (body.material === 'wood') {
      ctx.strokeStyle = m.grain;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-body.w / 2 + 6, -body.h / 4);
      ctx.lineTo(body.w / 2 - 6, -body.h / 4);
      ctx.moveTo(-body.w / 2 + 6, body.h / 4);
      ctx.lineTo(body.w / 2 - 6, body.h / 4);
      ctx.stroke();
    }
    if (body.material === 'stone') {
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-body.w / 4 + i * body.w * 0.16, (i % 2 === 0 ? -1 : 1) * body.h * 0.18, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (body.material === 'bounce') {
      // Bright chevrons, so a bounce pad reads as a trampoline at a glance.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        const cx = i * body.w * 0.28;
        ctx.moveTo(cx - 12, 2);
        ctx.lineTo(cx, -5);
        ctx.lineTo(cx + 12, 2);
      }
      ctx.stroke();
    }
    // The cart sled: two wheels drawn at its bottom corners, flush with
    // the body's bottom edge so they read as the wheels it rides on.
    if (body.label === 'cart') {
      for (const wx of [-48, 48]) {
        ctx.fillStyle = '#23262b';
        ctx.beginPath();
        ctx.arc(wx, body.h / 2 - 1, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a8f96';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wx, body.h / 2 - 1, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#c9cdd3';
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawRopes() {
  for (const joint of world.joints) {
    const points = ropePathPoints(joint, 12);
    ctx.beginPath();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 3;
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }
  if (toolState.ropeFirst) {
    const p = toolState.ropeFirst.body
      ? { x: toolState.ropeFirst.body.x, y: toolState.ropeFirst.body.y }
      : toolState.ropeFirst.local;
    ctx.beginPath();
    ctx.fillStyle = '#ffd166';
    ctx.arc(p.x, p.y, 7 + Math.sin(Date.now() / 180) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDragPreview() {
  if (!toolState.dragStart || !toolState.dragCurrent) return;
  const tool = toolState.tool;
  if (tool === 'wind') {
    const { x: x1, y: y1 } = toolState.dragStart;
    const { x: x2, y: y2 } = toolState.dragCurrent;
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 200, 255, 0.9)';
    ctx.fillStyle = 'rgba(140, 200, 255, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.translate(x2, y2);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-16, -9);
    ctx.lineTo(-16, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }
  const preview = dragPreview(tool, toolState.dragStart.x, toolState.dragStart.y, toolState.dragCurrent.x, toolState.dragCurrent.y);
  if (!preview) return;
  const cx = (toolState.dragStart.x + toolState.dragCurrent.x) / 2;
  const cy = (toolState.dragStart.y + toolState.dragCurrent.y) / 2;
  const angle = Math.atan2(toolState.dragCurrent.y - toolState.dragStart.y, toolState.dragCurrent.x - toolState.dragStart.x);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(201, 143, 78, 0.45)';
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.fillRect(-preview.w / 2, -preview.h / 2, preview.w, preview.h);
  ctx.strokeRect(-preview.w / 2, -preview.h / 2, preview.w, preview.h);
  ctx.restore();
}

function render() {
  ctx.save();
  ctx.translate(field.shakeX, field.shakeY);
  drawBackground();
  drawBasket();
  drawRopes();
  for (const body of world.statics) drawBody(body);
  for (const body of world.bodies) drawBody(body);
  drawParticles(ctx, field);
  drawDragPreview();
  ctx.restore();
  if (toolState.paused && !toolState.demoFrozen) {
    ctx.fillStyle = 'rgba(10, 14, 18, 0.45)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press Space to play', WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
  }
}

// ---------------------------------------------------------------- loop

let lastTime = 0;
let accumulator = 0;

function frame(time) {
  requestAnimationFrame(frame);
  if (toolState.paused || toolState.demoFrozen) {
    lastTime = time;
    return;
  }
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  accumulator += dt;
  const step = 1 / 60;
  let steps = 0;
  while (accumulator >= step && steps < 3) {
    // Mouse grab: pull the held body toward the cursor like a spring.
    if (toolState.grabbed) {
      const body = toolState.grabbed;
      const tx = toolState.mouse.x - toolState.grabOffset.x;
      const ty = toolState.mouse.y - toolState.grabOffset.y;
      body.vx += (tx - body.x) * 14 * step * 10;
      body.vy += (ty - body.y) * 14 * step * 10;
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > 1100) {
        body.vx *= 1100 / speed;
        body.vy *= 1100 / speed;
      }
      body.angVel *= 0.9;
    }
    snappedThisStep = [];
    stepPhysics(world, step, jointSolver);
    // Impacts become dust, chips and sound, strongest first.
    const impacts = world.impacts.slice().sort((a, b) => b.strength - a.strength).slice(0, 12);
    for (const impact of impacts) {
      spawnImpactBurst(field, impact.x, impact.y, impact.strength);
      playImpact(board, impact.strength);
    }
    for (const joint of snappedThisStep) {
      const pa = { x: (joint.a ? joint.a.x : joint.aLocal.x) , y: (joint.a ? joint.a.y : joint.aLocal.y) };
      const pb = { x: (joint.b ? joint.b.x : joint.bLocal.x), y: (joint.b ? joint.b.y : joint.bLocal.y) };
      spawnImpactBurst(field, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 320);
      playImpact(board, 320);
    }
    addChaosScore(tracker, world.impacts);
    const result = updateChallengeTracker(tracker, world, step);
    if (result === 'won') {
      playWin(board);
      bannerEl.textContent = `★ ${challengeStatusLine(tracker)} — build another, or try a new challenge!`;
      bannerEl.classList.remove('hidden');
      refreshGoalLine();
    }
    // Fast balls leave a golden trail.
    for (const body of world.bodies) {
      if (body.shape === 'circle' && Math.hypot(body.vx, body.vy) > 420) {
        recordTrail(field, body.x, body.y, body.r * 0.7);
      }
    }
    updateParticles(field, step);
    accumulator -= step;
    steps++;
  }
  render();
  refreshStats();
}

// ---------------------------------------------------------------- boot

function boot() {
  buildToolbar();
  buildChallengeSelect();
  setTool('grab');
  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  const freeze = parseFloat(params.get('freeze') ?? 'NaN');
  loadPresetScene(world, tracker, demo ?? 'bridge');
  // The select must show the scene that is actually loaded, not the
  // default first option — otherwise the dropdown and the goal line
  // disagree (demo scenes set tracker.activeId themselves).
  document.getElementById('challenge-select').value = tracker.activeId;
  refreshGoalLine();
  refreshStats();
  if (demo && Number.isFinite(freeze)) {
    // Frozen demo: run the sim for `freeze` seconds, paint that exact
    // moment once, and stop — screenshots capture this frame.
    const steps = Math.round(freeze * 120);
    for (let i = 0; i < steps; i++) {
      snappedThisStep = [];
      stepPhysics(world, 1 / 120, jointSolver);
      updateParticles(field, 1 / 120);
    }
    for (const body of world.bodies.slice(0, 6)) {
      spawnDustPuff(field, body.x, body.y + 10, 3);
    }
    toolState.demoFrozen = true;
    render();
    return;
  }
  requestAnimationFrame((t) => {
    lastTime = t;
    requestAnimationFrame(frame);
  });
}

boot();
