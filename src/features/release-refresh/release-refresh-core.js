// galgame-companion · release refresh core — which address the companion refreshes, which version a
// bundle carries, and whether this tab reloads to run it. v0.1
// Pure: unit-tested in tests/release-refresh-core.test.js; release-refresh.js does the fetching and reloading.
//
// jsDelivr tells the browser to keep the companion for 7 days, and Tavern Helper creates the script's
// iframe after the page loads, so neither a reload nor a hard reload fetches a new release. The companion
// therefore asks for its own address again on every load and reloads the page when a newer release came back.

// The companion's address inside its Tavern Helper entry: `import '<address>'` in the script iframe's srcdoc.
const COMPANION_ADDRESS = /https?:\/\/[^'"\s]*galgame-companion[^'"\s]*/;

// A jsDelivr ref that names one fixed release or commit: `@v0.9.28`, `@0.9.28`, `@<commit sha>`. Those
// addresses never change, and a card that pins one asked for exactly that copy.
const PINNED_REF = /^(v?\d+(\.\d+)*|[0-9a-f]{7,40})$/;

// esbuild writes env.js's VERSION as this line in the bundle (tests/release-refresh-core.test.js reads it
// off the built dist, so a build that writes it differently fails there).
const BUNDLE_VERSION = /\bvar VERSION = "([^"]+)"/;

/** How many times one tab reloads for one release before it gives up: the second attempt re-downloads
 *  the file outright, and a tab still on the old copy after that has a browser keeping it. */
export const MAX_RELOADS_PER_RELEASE = 2;

/** The companion's address in a Tavern Helper script iframe's srcdoc, or null. */
export function findCompanionAddress(srcdoc) {
  if (typeof srcdoc !== 'string') return null;
  const match = srcdoc.match(COMPANION_ADDRESS);
  return match ? match[0] : null;
}

/** Does this address follow new releases: a jsDelivr address with no ref, or a branch or tag alias
 *  such as `@main` or `@latest`? A pinned release, a commit and any other host (the dev server) do not. */
export function isRefreshableAddress(address) {
  let url;
  try {
    url = new URL(address);
  } catch (e) {
    // EXPECTED: findCompanionAddress returns any text shaped like an address; one that does not parse is
    // simply not a jsDelivr address.
    return false;
  }
  if (url.hostname !== 'cdn.jsdelivr.net') return false;
  const repo = url.pathname.split('/')[3] || '';            // /gh/<owner>/<repo>[@<ref>]/...
  const at = repo.indexOf('@');
  if (at < 0) return true;
  return !PINNED_REF.test(repo.slice(at + 1));
}

/** The VERSION a companion bundle carries, or null when the text is not one. */
export function bundleVersion(text) {
  if (typeof text !== 'string') return null;
  const match = text.match(BUNDLE_VERSION);
  return match ? match[1] : null;
}

/** Is `candidate` a later release than `running`? Each dot-separated part compares as a whole number
 *  (0.9.10 is after 0.9.9). A version that is not all whole numbers (an unbuilt "__VERSION__") is never later. */
export function isNewerVersion(candidate, running) {
  const parse = (version) => (typeof version === 'string' && /^\d+(\.\d+)*$/.test(version)
    ? version.split('.').map(Number) : null);
  const a = parse(candidate);
  const b = parse(running);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] || 0) - (b[i] || 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/**
 * What this tab does after it fetched the companion's address again.
 * @param {{release: string, reloads: number} | null} marker  the reloads this tab already made, from sessionStorage
 * @param {string} running  the VERSION this tab runs
 * @param {string} fetched  the VERSION the fetch returned
 * @returns {{action: 'none'} | {action: 'reload', reloads: number, redownload: boolean} | {action: 'give-up', reloads: number}}
 *   reload: write `{release: fetched, reloads}` and reload; `redownload` = fetch the file outright first.
 */
export function planReload(marker, running, fetched) {
  if (!isNewerVersion(fetched, running)) return { action: 'none' };
  const made = marker && marker.release === fetched ? Number(marker.reloads) || 0 : 0;
  if (made >= MAX_RELOADS_PER_RELEASE) return { action: 'give-up', reloads: made };
  return { action: 'reload', reloads: made + 1, redownload: made > 0 };
}
