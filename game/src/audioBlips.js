// audioBlips.js — Sound without sound files: short WebAudio oscillator
// blips whose pitch and volume follow the impact. Muted until the player
// first clicks, as browsers require.

export function createSoundBoard() {
  return {
    ctx: null,
    muted: false,
    enabled: true,
  };
}

/** Unlock audio on the first user gesture. */
export function unlockSoundBoard(board) {
  if (board.ctx) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    board.ctx = new AudioCtx();
  } catch {
    board.ctx = null;
  }
}

/** A short thud for an impact: louder and lower when it hits harder. */
export function playImpact(board, strength) {
  if (!board.ctx || board.muted || !board.enabled) return;
  if (strength < 140) return;
  const ctx = board.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const vol = Math.min(0.25, strength / 2400);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(Math.max(70, 260 - strength * 0.12), t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}

/** A click for placing a piece. */
export function playClick(board) {
  if (!board.ctx || board.muted || !board.enabled) return;
  const ctx = board.ctx;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(620, t);
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.08);
}

/** A little rising arpeggio when a challenge is won. */
export function playWin(board) {
  if (!board.ctx || board.muted || !board.enabled) return;
  const ctx = board.ctx;
  [523, 659, 784, 1046].forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}
