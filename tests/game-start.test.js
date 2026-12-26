// How the page of the game starts: every module is asked for at once, instead of one after the other as each of
// them tells which it needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join, normalize} from 'node:path';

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
