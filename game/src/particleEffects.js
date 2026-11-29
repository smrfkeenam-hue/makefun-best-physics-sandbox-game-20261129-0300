// particleEffects.js — The feel: dust on impact, wood chips when a
// plank is hit hard, a shake when something big lands, and glowing
// trails behind fast balls. All of it is drawn on the same canvas.

export function createParticleField() {
  return {
    particles: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    flashes: [],
    trails: [],
  };
}

function addParticle(field, p) {
  if (field.particles.length > 520) field.particles.shift();
  field.particles.push(p);
}

/** A burst of dust and chips at a collision point. */
export function spawnImpactBurst(field, x, y, strength) {
  const n = Math.min(4 + Math.floor(strength / 70), 22);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * Math.min(strength * 0.45, 340);
    addParticle(field, {
      kind: Math.random() < 0.5 ? 'dust' : 'chip',
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 60,
      life: 0.5 + Math.random() * 0.5,
      age: 0,
      size: 2.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 12,
    });
  }
  if (strength > 380) addShake(field, Math.min(16, strength / 55));
}

/** A soft puff of dust, e.g. when a body first lands. */
export function spawnDustPuff(field, x, y, count = 6) {
  for (let i = 0; i < count; i++) {
    addParticle(field, {
      kind: 'dust',
      x: x + (Math.random() - 0.5) * 24,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 90,
      vy: -20 - Math.random() * 50,
      life: 0.6 + Math.random() * 0.4,
      age: 0,
      size: 3 + Math.random() * 5,
      rot: 0,
      spin: 0,
    });
  }
}

/** A blast flash: a ring that grows and fades. */
export function spawnBlastFlash(field, x, y, radius) {
  field.flashes.push({ x, y, radius, age: 0, life: 0.45 });
  addShake(field, 10);
}

/** Screen shake, decaying each frame. */
export function addShake(field, amount) {
  field.shake = Math.min(18, field.shake + amount);
}

export function updateParticles(field, dt) {
  for (const p of field.particles) {
    p.age += dt;
    p.vy += 500 * dt;
    p.vx *= 0.985;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }
  field.particles = field.particles.filter((p) => p.age < p.life);
  for (const f of field.flashes) f.age += dt;
  field.flashes = field.flashes.filter((f) => f.age < f.life);
  field.shake *= Math.pow(0.02, dt);
  if (field.shake < 0.2) field.shake = 0;
  field.shakeX = (Math.random() - 0.5) * field.shake * 2;
  field.shakeY = (Math.random() - 0.5) * field.shake * 2;
  for (const t of field.trails) t.age += dt;
  field.trails = field.trails.filter((t) => t.age < 0.35);
}

/** Remember a fast ball's position so its trail can be drawn. */
export function recordTrail(field, x, y, r) {
  field.trails.push({ x, y, r, age: 0 });
  if (field.trails.length > 120) field.trails.shift();
}

/** Draw every particle, flash and trail onto the canvas context. */
export function drawParticles(ctx, field) {
  for (const t of field.trails) {
    const alpha = Math.max(0, 0.35 * (1 - t.age / 0.35));
    ctx.beginPath();
    ctx.fillStyle = `rgba(242, 193, 78, ${alpha})`;
    ctx.arc(t.x, t.y, t.r * (1 - t.age / 0.35), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of field.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    if (p.kind === 'dust') {
      ctx.beginPath();
      ctx.fillStyle = `rgba(210, 196, 170, ${alpha * 0.55})`;
      ctx.arc(p.x, p.y, p.size * (1 + p.age), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = `rgba(160, 110, 55, ${alpha})`;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  for (const f of field.flashes) {
    const t = f.age / f.life;
    const r = f.radius * (0.3 + t);
    ctx.beginPath();
    ctx.strokeStyle = `rgba(255, 190, 80, ${1 - t})`;
    ctx.lineWidth = 6 * (1 - t) + 1;
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = `rgba(255, 220, 140, ${(1 - t) * 0.5})`;
    ctx.arc(f.x, f.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}
