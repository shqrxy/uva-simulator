// Lightweight project check: validates JS/MJS syntax and required data JSON files.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const dirs = ['src', 'tools'];
const jsFiles = [];
for (const d of dirs) {
  const full = path.join(root, d);
  if (!fs.existsSync(full)) continue;
  for (const f of fs.readdirSync(full)) {
    if (f.endsWith('.js') || f.endsWith('.mjs')) jsFiles.push(path.join(d, f));
  }
}

let failed = 0;
for (const rel of jsFiles.sort()) {
  const abs = path.join(root, rel);
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`SYNTAX ERROR in ${rel}:\n${err.stderr?.toString() || err.message}`);
  }
}

const dataFiles = ['data/manifest.json', 'data/world.json', 'data/terrain.json'];
for (const rel of dataFiles) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) {
    failed++;
    console.error(`MISSING DATA FILE: ${rel}`);
    continue;
  }
  try {
    const raw = fs.readFileSync(abs, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Expected JSON object');
  } catch (err) {
    failed++;
    console.error(`INVALID JSON in ${rel}: ${err.message}`);
  }
}

if (failed) {
  console.error(`\nCheck failed with ${failed} error(s).`);
  process.exit(1);
}
console.log(`OK: ${jsFiles.length} JS/MJS files and ${dataFiles.length} data JSON files validated.`);
