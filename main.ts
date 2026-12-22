// main.ts — GLOWLINE GP entrypoint for best-kart-racer-game-20261222-1600.
// Copies game/ and screenshots/ into the output directory, refuses anything the
// sealed gate would reject, then writes dossier.json with the kit's buildDossier.
// Node 22.18+ runs this file as it is (types are erased, no build step).
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

// Numbers come straight from kit.json and the competition's gate block.
const LIMITS = {
  indexHtmlMax: 1024 * 1024,
  gameEntriesMax: 993,
  gameBytesMax: 48 * 1024 * 1024,
  pathBytesMax: 1000,
  shotsMin: 3,
  shotsMax: 4,
  shotBytesMax: 256 * 1024,
  dossierBytesMax: 1572864,
};

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const SHOT_NAME = /^[A-Za-z0-9._-]{1,128}$/;

class EntryError extends Error {}

function fail(message: string): never {
  throw new EntryError(message);
}

function outDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR || '/output';
}

// Deterministic walk: every directory's entries are sorted by name so two runs
// copy and count the same tree in the same order.
function walkSorted(root: string, dir: string, acc: string[]): void {
  const names = readdirSync(dir).sort();
  for (const name of names) {
    const full = join(dir, name);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) fail(`symlink refused: ${full}`);
    acc.push(full.slice(root.length + 1));
    if (st.isDirectory()) walkSorted(root, full, acc);
  }
}

function wipeChildren(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function copyTree(srcRoot: string, destRoot: string, relPaths: string[]): void {
  for (const rel of relPaths) {
    const from = join(srcRoot, rel);
    const to = join(destRoot, rel);
    if (lstatSync(from).isDirectory()) {
      mkdirSync(to, { recursive: true });
    } else {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
}

function checkGameTree(gameRoot: string): { files: string[]; entries: number; bytes: number } {
  if (!existsSync(join(gameRoot, 'index.html'))) fail('game/index.html is missing');
  const rel: string[] = [];
  walkSorted(gameRoot, gameRoot, rel);
  let entries = 0;
  let bytes = 0;
  const files: string[] = [];
  for (const p of rel) {
    if (Buffer.byteLength(p, 'utf8') > LIMITS.pathBytesMax) fail(`path too long: ${p}`);
    entries += 1;
    const st = lstatSync(join(gameRoot, p));
    if (st.isFile()) {
      files.push(p);
      bytes += st.size;
    }
  }
  if (entries > LIMITS.gameEntriesMax) fail(`game/ has ${entries} entries, cap ${LIMITS.gameEntriesMax}`);
  if (bytes > LIMITS.gameBytesMax) fail(`game/ is ${bytes} bytes, cap ${LIMITS.gameBytesMax}`);
  const indexBytes = lstatSync(join(gameRoot, 'index.html')).size;
  if (indexBytes > LIMITS.indexHtmlMax) fail(`index.html is ${indexBytes} bytes, cap ${LIMITS.indexHtmlMax}`);
  return { files, entries, bytes };
}

function checkScreenshots(shotsRoot: string): string[] {
  if (!existsSync(shotsRoot)) fail('screenshots/ is missing');
  const names = readdirSync(shotsRoot)
    .filter((n) => !n.startsWith('.'))
    .sort();
  if (names.length < LIMITS.shotsMin || names.length > LIMITS.shotsMax) {
    fail(`screenshots/ has ${names.length} images, needs ${LIMITS.shotsMin}-${LIMITS.shotsMax}`);
  }
  for (const name of names) {
    if (!SHOT_NAME.test(name) || name.startsWith('-')) fail(`bad screenshot name: ${name}`);
    const st = lstatSync(join(shotsRoot, name));
    if (!st.isFile()) fail(`screenshot is not a regular file: ${name}`);
    if (st.size > LIMITS.shotBytesMax) fail(`screenshot ${name} is ${st.size} bytes, cap ${LIMITS.shotBytesMax}`);
  }
  return names;
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function main(): void {
  const out = outDir();
  wipeChildren(out);

  const gameRoot = join(REPO_ROOT, 'game');
  const shotsRoot = join(REPO_ROOT, 'screenshots');

  const game = checkGameTree(gameRoot);
  const shots = checkScreenshots(shotsRoot);

  const gameRel: string[] = [];
  walkSorted(gameRoot, gameRoot, gameRel);
  copyTree(gameRoot, join(out, 'game'), gameRel);
  copyTree(shotsRoot, join(out, 'screenshots'), shots);

  const dossier = buildDossier(out, DOSSIER_CAPS);
  if (dossier.byteLength > LIMITS.dossierBytesMax) {
    fail(`dossier.json is ${dossier.byteLength} bytes, cap ${LIMITS.dossierBytesMax}`);
  }
  writeFileSync(join(out, 'dossier.json'), dossier);

  // Read the dossier back: the gate compares the file on disk byte for byte.
  const written = readFileSync(join(out, 'dossier.json'));
  if (written.byteLength !== dossier.byteLength) fail('dossier.json changed after write');

  // Validation guard: a second buildDossier over the copied tree must produce
  // the exact same bytes the first one wrote, or the whole hand-in is refused.
  const rebuilt = buildDossier(out, DOSSIER_CAPS);
  if (rebuilt.byteLength !== written.byteLength || sha256(rebuilt) !== sha256(written)) {
    fail('dossier.json differs from a fresh buildDossier over the output tree');
  }

  // Validation guard: game/ names must stay unique even when lowercased, so a
  // case-insensitive grader filesystem cannot merge two source files.
  const lowered = new Set<string>();
  for (const rel of game.files) {
    const key = rel.toLowerCase();
    if (lowered.has(key)) fail(`game/ has a case-insensitive name clash: ${rel}`);
    lowered.add(key);
  }

  console.log(
    `glowline: game ${game.files.length} files / ${game.entries} entries / ${game.bytes} bytes; ` +
      `shots ${shots.length}; dossier ${dossier.byteLength} bytes sha256 ${sha256(dossier)}`,
  );
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`glowline entrypoint failed: ${message}`);
  process.exit(1);
}
