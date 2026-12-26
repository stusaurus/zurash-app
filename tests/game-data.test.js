// The files with the stages come over a real line here, one that can lose them.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { download } from "../src/game/data.js";

/** Runs with a server that treats the requests one after the other like this, the last one again and again. */
async function over(line, use) {
  const asked = [];
  const server = createServer(({ url }, answer) => {
    asked.push(url);
    line[Math.min(asked.length, line.length) - 1](answer);
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  // The game asks from its own page, which there is none of here.
  const { fetch } = globalThis;
  globalThis.fetch = (path, options) => fetch(new URL(path, `http://127.0.0.1:${server.address().port}/`), options);
  try { await use(asked); } finally {
    globalThis.fetch = fetch;
    server.closeAllConnections();
    server.close();
  }
}
const lost = () => {};
const arrives = (answer) => answer.end("stages");
const missing = (answer) => answer.writeHead(404).end("no such page");
const breaksOff = (answer) => { answer.writeHead(200, { "content-length": 99 }); answer.write("sta"); };

test("a file is asked for once if it comes", () => over([arrives], async (asked) => {
  assert.equal(await download("campaign.json", [2000, 2000]), "stages");
  assert.deepEqual(asked, ["/data/campaign.json"]);
}));

test("a file that gets lost on its way is asked for again", () => over([lost, arrives], async (asked) => {
  assert.equal(await download("campaign.json", [60, 2000]), "stages");
  assert.equal(asked.length, 2);
}));

test("so is one that stops halfway", () => over([breaksOff, arrives], async (asked) => {
  assert.equal(await download("campaign.json", [60, 2000]), "stages");
  assert.equal(asked.length, 2);
}));

test("nobody waits without end for one that never comes", () => over([lost], async (asked) => {
  await assert.rejects(download("campaign.json", [40, 60]));
  assert.equal(asked.length, 2);
}));

test("a clear no is not asked twice", () => over([missing], async (asked) => {
  await assert.rejects(download("campaign.json", [2000, 2000]), /404/);
  assert.equal(asked.length, 1);
}));
