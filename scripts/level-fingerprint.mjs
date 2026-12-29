// A fingerprint of everything that can change what the level tests (playtest, difficulty, generator) say.
// CI skips them when a run with the same fingerprint has already passed. Run: node scripts/level-fingerprint.mjs [--list]
// The code is found by following the imports, so a new module is counted without being listed here.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const TESTS = ['scripts/playtest.mjs', 'scripts/test-difficulty.mjs', 'scripts/test-generator.mjs'];
const SETUP = ['package.json', '.github/workflows/deploy.yml']; // how the tests are run
const NEVER_PLAYED = ['art.json', 'audio.json', 'cinematics.json', 'credits.json', 'lang.json', 'text.json']; // words, pictures and sound: no bot reads them to decide anything

process.chdir(new URL('..', import.meta.url).pathname);
const files = new Set([...SETUP, ...readdirSync('data').filter(f => f.endsWith('.json') && !NEVER_PLAYED.includes(f)).map(f => 'data/' + f)]);
const follow = file => {
  if (files.has(file)) return; files.add(file);
  for (const [, to] of readFileSync(file, 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.[^'"]+)['"]/g)) follow(posix.join(posix.dirname(file), to));
};
TESTS.forEach(follow);
const all = createHash('sha256');
for (const f of [...files].sort()) all.update(f + '\0').update(readFileSync(f)).update('\0');
console.log(process.argv.includes('--list') ? [...files].sort().join('\n') : all.digest('hex').slice(0, 32));
