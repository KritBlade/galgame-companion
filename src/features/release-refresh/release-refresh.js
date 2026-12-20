// galgame-companion · release refresh — keep this browser on the newest release. v0.1
//
// On every load the companion asks jsDelivr for its own address again with a conditional request
// (`cache: 'no-cache'`): an unchanged file comes back as a 304 with no body, a new release replaces the
// browser's saved copy. When the copy that came back is a later release than the one running, the page
// reloads once so the new one runs now, not on the player's next reload.
//
// THE RELOAD WAITS FOR A QUIET PAGE. Never sooner than RELOAD_AFTER_MS after the companion started, so
// SillyTavern has finished starting; never while the turn is working (isTurnBusy: SillyTavern's own
// generation and mvu-helper's PRE and POST passes, which a reload would cut off with the turn's state
// unwritten); never while the message box holds text the player typed. A page still busy at
// RELOAD_DEADLINE_MS keeps its new copy for the player's own next reload.
//
// IT CANNOT LOOP. sessionStorage counts this tab's reloads per release (planReload in the core): the
// second attempt re-downloads the file outright, and a tab still on the old copy after
// MAX_RELOADS_PER_RELEASE reloads stops and says so in the console.
//
// It runs only for an address that follows new releases (isRefreshableAddress): a card pinned to one
// release, and the local dev server, stay as they are.

import { DOC, topWindow, log, VERSION } from '../../env.js';
import { isTurnBusy } from '../galgame-quirks/index.js';
import { findCompanionAddress, isRefreshableAddress, bundleVersion, planReload, MAX_RELOADS_PER_RELEASE } from './release-refresh-core.js';

const RELOAD_MARKER = 'galgame-companion_release_reload'; // sessionStorage: {release, reloads} for this tab
const RELOAD_AFTER_MS = 5000;     // the page has run this long before the companion reloads it
const RELOAD_RETRY_MS = 5000;     // how often a busy page is asked again
const RELOAD_DEADLINE_MS = 60000; // past this the new copy waits for the player's own reload

/** The srcdoc of the Tavern Helper iframe this script runs in: it holds the `import '<address>'` line. */
function ownScriptSource() {
  try {
    return (typeof window !== 'undefined' && window.frameElement && window.frameElement.srcdoc) || null;
  } catch (e) {
    log.warn('release-refresh: could not read the script entry this companion runs from — no release check:', e);
    return null;
  }
}

function sessionStore() {
  try { return topWindow.sessionStorage; }
  catch (e) { log.warn('release-refresh: sessionStorage unreachable — no reload, so none can repeat:', e); return null; }
}

function readMarker(store) {
  try {
    const raw = store.getItem(RELOAD_MARKER);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    log.warn('release-refresh: reload marker unreadable — counting this release from zero:', e);
    return null;
  }
}

/** Fetch the companion's address and return the VERSION in what came back, or null (logged). */
async function fetchVersion(address, cacheMode) {
  try {
    const response = await fetch(address, { cache: cacheMode });
    if (!response.ok) {
      log.warn(`release-refresh: ${address} answered ${response.status} — no release check this load`);
      return null;
    }
    const version = bundleVersion(await response.text());
    if (!version) log.warn(`release-refresh: no VERSION in what ${address} returned — no release check this load`);
    return version;
  } catch (e) {
    log.warn(`release-refresh: could not fetch ${address} — no release check this load:`, e);
    return null;
  }
}

function playerIsTyping() {
  const box = DOC && DOC.getElementById('send_textarea');
  return Boolean(box && box.value && box.value.trim());
}

function reloadWhenQuiet(startedAt, store, release, reloads) {
  const attempt = () => {
    const age = Date.now() - startedAt;
    if (age < RELOAD_AFTER_MS) {
      setTimeout(attempt, RELOAD_AFTER_MS - age);
      return;
    }
    if (isTurnBusy() || playerIsTyping()) {
      if (age + RELOAD_RETRY_MS > RELOAD_DEADLINE_MS) {
        log.warn(`release-refresh: v${release} is downloaded, but the page stayed busy (a turn running or a message typed) — it runs from your next reload`);
        return;
      }
      setTimeout(attempt, RELOAD_RETRY_MS);
      return;
    }
    try {
      store.setItem(RELOAD_MARKER, JSON.stringify({ release, reloads }));
    } catch (e) {
      log.warn(`release-refresh: could not record the reload — v${release} runs from your next reload instead:`, e);
      return;
    }
    log.warn(`release-refresh: v${release} is out and this tab runs v${VERSION} — reloading SillyTavern to run it`);
    topWindow.location.reload();
  };
  attempt();
}

async function checkForRelease(address, startedAt, store) {
  const marker = readMarker(store);
  const fetched = await fetchVersion(address, 'no-cache');
  if (!fetched) return;

  const plan = planReload(marker, VERSION, fetched);
  if (plan.action === 'none') {
    if (marker) {
      try { store.removeItem(RELOAD_MARKER); }
      catch (e) { log.warn('release-refresh: could not clear the reload marker:', e); }
      if (marker.release === VERSION) log.info(`release-refresh: now running v${VERSION}`);
    }
    return;
  }
  if (plan.action === 'give-up') {
    log.warn(
      `release-refresh: v${fetched} is out, but this tab still runs v${VERSION} after ${MAX_RELOADS_PER_RELEASE} reloads: `
      + 'the browser keeps serving its old copy. Clearing the browser\'s cached files gets the new release.',
    );
    return;
  }
  if (plan.redownload && !(await fetchVersion(address, 'reload'))) return;
  reloadWhenQuiet(startedAt, store, fetched, plan.reloads);
}

export function startReleaseRefresh() {
  const startedAt = Date.now();
  const address = findCompanionAddress(ownScriptSource());
  if (!address) {
    log.info('release-refresh: no companion address in this script entry — no release check');
    return;
  }
  if (!isRefreshableAddress(address)) {
    log.info(`release-refresh: ${address} is pinned or local — no release check`);
    return;
  }
  const store = sessionStore();
  if (!store) return;
  checkForRelease(address, startedAt, store).catch((e) => log.warn('release-refresh: the release check failed:', e));
}
