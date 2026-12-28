// How the page of the game starts: every module is asked for at once, instead of one after the other as each of
// them tells which it needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join, normalize} from 'node:path';
import {PARTS} from '../src/game/way.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** A module and everything it imports, directly or through others. */
function reach(path, found = new Set()) {
  if (found.has(path)) return found;
  found.add(path);
  for (const [, name] of read(path).matchAll(/(?:from|import)\s*['"](\.{1,2}\/[\w./-]+\.js)['"]/g))
    reach(normalize(join(dirname(path), name)), found);
  return found;
}

test('the page asks for every module of the game at once', () => {
  const page = read('index.html');
  const [, start] = page.match(/<script type="module" src="\.\/([^"]+)">/);
  const listed = [...page.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map(([, path]) => path);
  assert.ok(reach(start).size > 20, 'the game has many modules');
  assert.deepEqual([start, ...listed].sort(), [...reach(start)].sort());
});

// The way home comes later. A module of it that is missing in the list is not fetched first: if it gets lost on its way,
// no browser asks for it again, and the way home stays shut until the page is opened anew.
test('the way home asks for exactly the modules that the rest of the game has not asked for', () => {
  const [, start] = read('index.html').match(/<script type="module" src="\.\/([^"]+)">/);
  const there = reach(start);
  assert.ok(!there.has('src/run/run.js'), 'the title does not wait for the way home');
  const later = [...reach('src/run/run.js')].filter((path) => !there.has(path));
  assert.ok(later.length > 5, 'the way home has modules of its own');
  assert.deepEqual([...PARTS].sort(), later.map((path) => `./${path}`).sort());
});
