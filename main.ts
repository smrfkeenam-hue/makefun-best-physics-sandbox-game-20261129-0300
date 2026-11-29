// TUMBLEWORKS — Gravity Workshop: make.fun entry hand-in.
//
// This program copies the playable game (game/) and its screenshots
// (screenshots/) from this repository into the grader's output
// directory and writes the dossier the judge reads. It runs on Node 22
// with no third-party dependencies and no network access.
//
// Contract it follows:
//   - The output directory comes from MAKEFUN_OUTPUT_DIR (default
//     /output). It is created, never deleted: on the grader it is a
//     mount, and deleting it fails the run.
//   - Every source path is resolved from this file's own directory,
//     never from the working directory: the grader's cwd is not /bot.
//   - The dossier is built from the COPIED files in the output
//     directory, with the same caps the scorer uses, so the dossier
//     the judge reads is byte for byte what the scorer rebuilds.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output directory (and any parents) if it is not there.
// Never remove it: the grader mounts it, and rmSync would fail.
mkdirSync(outDir, { recursive: true });

// Copy the game and its screenshots into the output directory.
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// Build the dossier from the copied files, with the gate's own caps.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
