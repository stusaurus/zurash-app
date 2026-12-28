// Asks the existing CPU for a move in its Worker. Whatever happens to the
// Worker, a legal action comes back, and an answer that arrives late is dropped.
import { choose, seeded } from "../ai.js";
import { turnSeed } from "../cpu-seed.js";
import { actions, clone } from "../engine.js";
import { rivalById } from "./rivals.js";
import { seenPositions } from "./match.js";

const same = (a, b) =>
  a?.dir === b?.dir &&
  (a.wall === null
    ? b.wall === null
    : a.wall.wall === b.wall?.wall && a.wall.to === b.wall?.to);

const legal = (state, action) =>
  Boolean(action) && actions(state).some((candidate) => same(candidate, action));

export function createRivalBrain({
  timeout = 6000,
  spawn = () =>
    new Worker(new URL("../cpu-worker.js", import.meta.url), { type: "module" }),
} = {}) {
  let worker = null;
  let request = 0;
  let settle = null;

  function stopWorker() {
    if (!worker) return;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    worker = null;
  }

  function wake() {
    if (worker) return;
    worker = spawn();
    worker.onmessage = ({ data }) => settle?.(data);
    worker.onerror = worker.onmessageerror = (event) => {
      event?.preventDefault?.();
      stopWorker();
      settle?.({ id: request, error: "worker" });
    };
  }

  const cancel = () => settle?.(null);

  return {
    /** Starts the Worker early so that the first answer is quick. */
    warm() {
      try {
        wake();
      } catch {
        stopWorker();
      }
    },
    /**
     * Resolves with a legal action, or with null when cancelled. Without a Worker the page itself has to
     * think; it does so only after "rest", because nothing on it can move meanwhile.
     */
    think(match, rest = Promise.resolve()) {
      cancel();
      const id = ++request;
      const state = clone(match.base);
      const seen = seenPositions(match);
      const { level } = rivalById(match.rival);
      return new Promise((resolve) => {
        const finish = (action) => {
          clearTimeout(timer);
          settle = null;
          resolve(action);
        };
        // The same choice without the Worker, or a simpler one if it hung.
        const spare = async (strength) => {
          clearTimeout(timer);
          const waiting = settle = (reply) => { if (reply === null) finish(null); };
          await rest;
          if (settle !== waiting) return;
          finish(choose(state, {
            level: strength,
            seen,
            rng: seeded(turnSeed(match.seed, state.ply)),
          }));
        };
        const timer = setTimeout(() => {
          stopWorker();
          spare("greedy");
        }, timeout);
        settle = (reply) => {
          if (reply === null) finish(null);
          else if (reply?.id !== id) return;
          else if (!reply.error && legal(state, reply.action)) finish(reply.action);
          else spare(level);
        };
        try {
          wake();
          worker.postMessage({ id, state, history: [...seen], seed: match.seed, level });
        } catch {
          stopWorker();
          spare(level);
        }
      });
    },
    cancel,
    stop() {
      cancel();
      stopWorker();
    },
  };
}
