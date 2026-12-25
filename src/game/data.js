// The files with the stages. On the way between a phone and the server a request can get lost
// without anybody saying so: one that brings nothing for a while is given up and sent again.
const PATIENCE = [5000, 10000];

/** Resolves to the words of a data file; rejects without a connection, or when it does not come in the end. */
export async function download(path, patience = PATIENCE) {
  for (const [tried, time] of patience.entries()) {
    const enough = new AbortController();
    const timer = setTimeout(() => enough.abort(), time);
    try {
      const answer = await fetch(`./data/${path}`, { signal: enough.signal });
      if (!answer.ok) throw Error(`HTTP ${answer.status}: ${path}`);
      return await answer.text();
    } catch (error) {
      if (!enough.signal.aborted || tried === patience.length - 1) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
