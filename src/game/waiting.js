// From one screen to the next: what the next one shows is fetched first, so that nothing appears piece by
// piece. A sign says so if that takes a while; if something does not come, a word about it offers another try.
const SOON = 300;

export function createWaiting($) {
  const sign = $("waitDialog");
  const trouble = $("brokenDialog");
  /** Counts what was asked for: only the latest may still open. */
  let latest = 0;
  const forget = () => { latest++; };
  // Whoever closes the sign does not want to wait: what arrives later opens nothing.
  sign.addEventListener("cancel", forget);

  /** Fetches what a screen needs, then goes on with it. */
  async function bring(fetching, goOn) {
    const id = ++latest;
    const timer = setTimeout(() => { if (id === latest && !sign.open) sign.showModal(); }, SOON);
    const found = await fetching().catch(() => null);
    clearTimeout(timer);
    if (id !== latest) return;
    sign.close();
    if (found) return goOn(found);
    $("brokenRetry").onclick = () => { trouble.close(); bring(fetching, goOn); };
    if (!trouble.open) trouble.showModal();
  }
  return { bring, forget };
}
