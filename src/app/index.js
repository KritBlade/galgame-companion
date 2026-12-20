// ============================================================
// galgame-companion — a HUD layer over bigmalove/galgame for MVU cards. v0.6
// ------------------------------------------------------------
// A Tavern-Helper script (SAME runtime as galgame — NOT an ST extension). Third
// independent entry in TH's script library alongside galgame + mvu; reaches galgame's
// GUI in the parent ST document via window.parent.document (same origin). galgame is
// imported from CDN untouched — zero upstream coupling (GCP §1).
//
// This file only starts the features; what each one does is the README's feature list,
// one entry per folder under src/features/.
// ============================================================

import { SCRIPT_NAME, VERSION, BUILD, topWindow, log } from '../env.js';
import { startGalgameDefaults } from './galgame-defaults.js';
import { injectStyle } from './style.js';
import { startI18n } from '../features/i18n/index.js';
import { startToolbar } from '../features/menu/index.js';
import { startFullscreenGuard, startGeneratingIndicator, startFreeInputPatch, startFormatRuleTrim, startStyledCardDismiss } from '../features/galgame-quirks/index.js';
import { startImageSeam, startImageViewer, startImageRegen, startBackgroundManager } from '../features/image/index.js';
import { startBeatShaper, startPromptBeatStrip } from '../features/beat-shaper/index.js';
import { startChoices, startLocationTimeBridge, startNextBlock, startMeterPanel } from '../features/galgame-bridge/index.js';
import { startReleaseRefresh } from '../features/release-refresh/index.js';
import { logActiveGenre } from '../genre/index.js';

// WHICH BUILD IS RUNNING — deliberately UNGATED (not log.info, which needs DEBUG). This is the
// first question every troubleshooting session asks, and gating it behind a flag means the one line
// you need is missing exactly when you need it. One line, once per load. It also lands BEFORE any
// feature starts, so a crash during boot still leaves the build identified.
console.log(`[${SCRIPT_NAME}] v${VERSION} · build ${BUILD}`);

// Same answer, queryable rather than scrolled-for: readable from the ST page (console or an
// automated check) without hunting the log. Lives on the PARENT window because the companion runs
// in its own TH iframe — `globalThis` here is that iframe, which nothing else can see.
try {
  topWindow.__galgameCompanion = Object.assign(topWindow.__galgameCompanion || {}, {
    name: SCRIPT_NAME, version: VERSION, build: BUILD, loadedAt: new Date().toISOString(),
  });
} catch (e) {
  log.warn('could not publish the build stamp on the parent window (troubleshooting handle unavailable):', e);
}

log.info(`v${VERSION} loading`);

// FIRST: seed galgame's display settings (words/page, immersive, no typewriter/sprites/TTS/BGM/pixi,
// contain-fit), then make galgame READ them — no-op if galgame hasn't initialized yet, else ONE guarded
// full reload (first install only). Once one galgame init reads the seed, its saves preserve it forever;
// user tweaks after that stick. Version-gated by SEED_VERSION (see galgame-defaults.js header).
startGalgameDefaults();

injectStyle();
startI18n();
startToolbar();
startFullscreenGuard(); // release native fullscreen galgame leaks when its "quit mode" is clicked
startFreeInputPatch();  // galgame's free-input pop-up: Enter writes a new line (Ctrl+Enter or Send sends), only the ✕ closes it
startFormatRuleTrim();  // cut galgame's paragraph cap and sample reply from its format rule, so the preset sets the reply length (a TTS rule stays whole)
startStyledCardDismiss(); // a styled card closing the newest reply hides on a click outside it, and comes back on the next
// Order matters: the shaper MUST register before the seam so that on the same MESSAGE_UPDATED
// (ST awaits listeners sequentially) the text is already shaped — uid-scoped scene names in place —
// when the seam scans it. Seam-side SCENE_NAME_RE filter is the belt-and-braces for other orders.
startBeatShaper();      // dumb-terminal C1: <p>-wrap prose + inject uid-scoped <background scene> per image (scene #1 hoisted)
startPromptBeatStrip(); // the same markup out of past replies in the outgoing prompt only — one blank line per beat boundary
startImageSeam();       // G4b: mvu-helper images → galgame backdrop DB (uid-scoped names only)
startGeneratingIndicator(); // own galgame's "Generating" popup: up from mvu-helper's PRE pass, down when its POST pass ends (ST's own gen covers the middle)
startLocationTimeBridge(); // feed galgame's location/time pills from stat_data.World (AutoCardUpdaterAPI shim; MVU cards have none)
startChoices();            // A2 all-genre: inject a <choices> format instruction + feed galgame's Story-choices UI via the same shim's 选项表 sheet
startNextBlock();          // surface the game's manual advance flag top-right (genre profile's bindPath), driving its own stat-menu checkbox; genres without one render nothing
startMeterPanel();         // the genre profile's live bars over the stage (School: his energy + her energy/arousal/climax while the H latch is on); genres without meters render nothing
startImageViewer();        // top-right button → near-full-viewport lightbox of galgame's current backdrop image
startImageRegen();         // top-right button (under 🖼) → click mvu-helper's regen control for the current backdrop
startBackgroundManager();  // galgame's Background Manager pane: sort newest-first + bulk select/delete (our unique scene names made its A-Z order useless)
startReleaseRefresh();     // re-check the companion's own address; a later release reloads the page once, when it is quiet (after startGeneratingIndicator: it reads isTurnBusy)
// G3: StatusMenu bridge wires into menu-modal.js
// G4b: image-seam writer (saveBackground keyed by nearest-preceding <background scene>)

logActiveGenre();          // say which genre profile is live — the fastest answer to 'why is that control missing'
log.info(`v${VERSION} ready`);
