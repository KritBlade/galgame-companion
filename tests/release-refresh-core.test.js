// galgame-companion · release refresh core tests — which address refreshes, which version a bundle carries,
// and when a tab reloads (never in a loop).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  findCompanionAddress, isRefreshableAddress, bundleVersion, isNewerVersion, planReload, MAX_RELOADS_PER_RELEASE,
} from '../src/features/release-refresh/release-refresh-core.js';

const VERSIONLESS = 'https://cdn.jsdelivr.net/gh/KritBlade/galgame-companion/dist/galgame-companion.dist.js';
const MAIN = 'https://cdn.jsdelivr.net/gh/KritBlade/galgame-companion@main/dist/galgame-companion.dist.js';
const PINNED = 'https://cdn.jsdelivr.net/gh/KritBlade/galgame-companion@v0.9.28/dist/galgame-companion.dist.js';
const DEV = 'http://127.0.0.1:5500/dist/galgame-companion.dist.js?v=dev1';

// The shape of a Tavern Helper script iframe's srcdoc.
const srcdocFor = (address) => `<html><head></head><body><script type="module">\nimport '${address}'\n</script>\n</body>\n</html>\n`;

describe('findCompanionAddress', () => {
  it('reads the address out of the script entry, whatever its ref', () => {
    expect(findCompanionAddress(srcdocFor(VERSIONLESS))).toBe(VERSIONLESS);
    expect(findCompanionAddress(srcdocFor(MAIN))).toBe(MAIN);
    expect(findCompanionAddress(srcdocFor(DEV))).toBe(DEV);
  });

  it('a script entry that imports something else, or no srcdoc at all, has no address', () => {
    expect(findCompanionAddress(srcdocFor('https://cdn.jsdelivr.net/gh/bigmalove/galgame/dist/index.js'))).toBeNull();
    expect(findCompanionAddress(null)).toBeNull();
  });
});

describe('isRefreshableAddress', () => {
  it('the versionless address and branch or tag aliases follow new releases', () => {
    expect(isRefreshableAddress(VERSIONLESS)).toBe(true);
    expect(isRefreshableAddress(MAIN)).toBe(true);
    expect(isRefreshableAddress(VERSIONLESS.replace('galgame-companion/', 'galgame-companion@latest/'))).toBe(true);
  });

  it('a pinned release or commit stays as the card asked', () => {
    expect(isRefreshableAddress(PINNED)).toBe(false);
    expect(isRefreshableAddress(PINNED.replace('@v0.9.28', '@0.9.28'))).toBe(false);
    expect(isRefreshableAddress(PINNED.replace('@v0.9.28', '@15c2bac'))).toBe(false);
  });

  it('the dev server, another host and text that is no address are left alone', () => {
    expect(isRefreshableAddress(DEV)).toBe(false);
    expect(isRefreshableAddress('https://example.com/gh/KritBlade/galgame-companion/dist/galgame-companion.dist.js')).toBe(false);
    expect(isRefreshableAddress('http://')).toBe(false);
  });
});

describe('bundleVersion', () => {
  it('reads VERSION off the built dist, and it is package.json\'s version', () => {
    const dist = readFileSync(new URL('../dist/galgame-companion.dist.js', import.meta.url), 'utf8');
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(bundleVersion(dist)).toBe(version);
  });

  it('text that is not a companion bundle carries none', () => {
    expect(bundleVersion('<html>404</html>')).toBeNull();
    expect(bundleVersion(undefined)).toBeNull();
  });
});

describe('isNewerVersion', () => {
  it('compares each part as a whole number', () => {
    expect(isNewerVersion('0.9.29', '0.9.28')).toBe(true);
    expect(isNewerVersion('0.9.10', '0.9.9')).toBe(true);
    expect(isNewerVersion('0.10.0', '0.9.30')).toBe(true);
  });

  it('the same or an earlier release is not newer', () => {
    expect(isNewerVersion('0.9.28', '0.9.28')).toBe(false);
    expect(isNewerVersion('0.9.27', '0.9.28')).toBe(false);
  });

  it('an unbuilt or malformed version is never newer, and never makes the running one look old', () => {
    expect(isNewerVersion('__VERSION__', '0.9.28')).toBe(false);
    expect(isNewerVersion('0.9.29', '__VERSION__')).toBe(false);
    expect(isNewerVersion('0.9.29-beta', '0.9.28')).toBe(false);
  });
});

describe('planReload', () => {
  it('the current release needs nothing', () => {
    expect(planReload(null, '0.9.29', '0.9.29')).toEqual({ action: 'none' });
    expect(planReload({ release: '0.9.29', reloads: 1 }, '0.9.29', '0.9.29')).toEqual({ action: 'none' });
  });

  it('a jsDelivr copy older than the running one (a stale edge) needs nothing', () => {
    expect(planReload(null, '0.9.29', '0.9.28')).toEqual({ action: 'none' });
  });

  it('a new release reloads once on the refreshed copy', () => {
    expect(planReload(null, '0.9.28', '0.9.29')).toEqual({ action: 'reload', reloads: 1, redownload: false });
  });

  it('still old after that reload: one more, re-downloading the file outright first', () => {
    expect(planReload({ release: '0.9.29', reloads: 1 }, '0.9.28', '0.9.29')).toEqual({ action: 'reload', reloads: 2, redownload: true });
  });

  it('never loops: after the last reload for a release the tab gives up', () => {
    expect(planReload({ release: '0.9.29', reloads: MAX_RELOADS_PER_RELEASE }, '0.9.28', '0.9.29'))
      .toEqual({ action: 'give-up', reloads: MAX_RELOADS_PER_RELEASE });
  });

  it('a marker for another release does not count against this one', () => {
    expect(planReload({ release: '0.9.29', reloads: MAX_RELOADS_PER_RELEASE }, '0.9.28', '0.9.30'))
      .toEqual({ action: 'reload', reloads: 1, redownload: false });
  });

  it('a damaged marker counts as no reloads made', () => {
    expect(planReload({ release: '0.9.29', reloads: 'x' }, '0.9.28', '0.9.29')).toEqual({ action: 'reload', reloads: 1, redownload: false });
  });
});
