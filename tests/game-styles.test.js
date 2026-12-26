// The two stylesheets of the game have to work in browsers from spring 2022 on: Safari 15.4 and Chrome 98.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** Every rule outside of @keyframes: its selector and its declarations. Pictures inside the text are left out. */
function* rules(path) {
  const text = read(path).replace(/\/\*[^]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, 'none');
  const inside = [];
  let from = 0;
  for (const {0: sign, index} of text.matchAll(/[{};]/g)) {
    if (sign === '{') inside.push(text.slice(from, index).trim());
    if (sign === '}' && !inside.some((head) => head.startsWith('@keyframes')) && !inside.at(-1).startsWith('@media'))
      yield {selector: inside.at(-1), declarations: text.slice(from, index).split(';').map((one) => one.trim()).filter(Boolean)};
    if (sign === '}') inside.pop();
    if (sign !== ';' || !inside.length) from = index + 1;
  }
}

test('nothing stands or points where only newer browsers would put it', () => {
  // "rotate" and "translate" of their own are known from Chrome 104 on. Movements may use them: without them it only moves less.
  const wrong = ['game.css', 'house.css', 'friends.css'].flatMap((path) => [...rules(path)])
    .filter(({selector}) => !/\.(held|picked|aimed)\b/.test(selector))
    .flatMap(({selector, declarations}) => declarations.filter((one) => /^(rotate|translate)\s*:/.test(one)).map((one) => `${selector} { ${one} }`));
  assert.deepEqual(wrong, []);
});
