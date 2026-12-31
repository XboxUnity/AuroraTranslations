import { CLOSE_CROSS } from './closeCross';

const BACK =
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"></path></svg>';
const DOWN =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"></path></svg>';

/** The markup of the translating screen. It holds no text from any file. */
export const workspaceLayout = `
<div id="workspace" tabindex="-1" data-pane="list" data-filter="all" hidden>
  <header class="bar">
    <button type="button" id="back-button" class="plain icon" aria-label="Back to all translations" title="Back to all translations">${BACK}</button>
    <img id="bar-flag" alt="" width="40" height="40" hidden />
    <div class="bar-title">
      <h2 id="file-name"></h2>
      <p class="bar-subtitle"><span id="bar-version"></span><span id="kept" data-testid="kept" hidden></span></p>
    </div>
    <div class="menu-holder">
      <button type="button" id="switch-button" class="plain icon" aria-label="Switch to another translation" title="Switch to another translation">${DOWN}</button>
      <div class="menu menu-left" id="switch-menu" role="group" aria-label="Your translations">
        <div id="switch-list"></div>
        <button type="button" id="switch-other" data-close>Open another translation</button>
      </div>
    </div>
    <button type="button" id="details-button" aria-haspopup="dialog">Details and flag</button>
    <div class="bar-progress">
      <progress id="bar-meter" aria-label="Finished" max="1" value="0"></progress>
      <span id="bar-left" data-testid="progress" aria-live="polite"></span>
    </div>
    <div class="menu-holder">
      <button type="button" id="help-button">Help</button>
      <div class="menu" id="help-menu" role="group" aria-label="Help">
        <button type="button" data-help="guide">How to translate <span class="note">What to change and what to leave alone (F1)</span></button>
        <button type="button" data-help="shortcuts">Keyboard shortcuts <span class="note">Work faster without the mouse (Shift+F1)</span></button>
      </div>
    </div>
    <div class="menu-holder">
      <button type="button" id="more-button">More</button>
      <div class="menu" id="more-menu" role="group" aria-label="More">
        <div id="upgrade-section" hidden>
          <h2>Newer Aurora</h2>
          <button type="button" id="upgrade-button" data-close></button>
        </div>
        <h2>Theme</h2>
        <button type="button" data-theme-choice="light">Light</button>
        <button type="button" data-theme-choice="dark">Dark</button>
        <button type="button" data-theme-choice="system">As the system</button>
        <h2>Get newer English texts</h2>
        <button type="button" id="english-published" data-close>The latest published</button>
        <button type="button" id="english-file" data-close>From a file</button>
        <h2 id="suggestions-first">Suggestions first from</h2>
        <button type="button" data-suggestions-first="same-language">The same language, other versions</button>
        <button type="button" data-suggestions-first="other-languages">My other languages, same version</button>
        <h2>View</h2>
        <button type="button" id="reset-text-size" data-close>Reset the text size of the list <span class="note">Ctrl and the mouse wheel over the list change it</span></button>
        <button type="button" id="other-values" aria-pressed="false" data-close>Show other values <span class="note">Text sizes without a text, and technical values</span></button>
        <button type="button" id="empty-texts" aria-pressed="false" data-close>Show empty texts <span class="note">Texts that are empty in English and in the translation</span></button>
      </div>
    </div>
    <div class="menu-holder">
      <button type="button" id="export-button">Export</button>
      <div class="menu" id="export-menu" role="group" aria-label="Export">
        <button type="button" id="download-zip" data-close>Source files (.zip) <span class="note">Your own copy, to continue later</span></button>
        <button type="button" id="download-pack" aria-describedby="pack-hint" data-close>Language pack (.xzp) <span class="note">Try it on your console</span></button>
        <button type="button" id="download-table" aria-describedby="pack-hint" data-close hidden>Language file (.xus) <span class="note">The plain file that Aurora loads</span></button>
        <p id="pack-hint"></p>
        <h2>One of the source files</h2>
        <button type="button" data-save="strings.xml" data-close>strings.xml <span class="note">The texts</span></button>
        <button type="button" data-save="details.json" data-close>details.json <span class="note">Language, translator and version</span></button>
        <button type="button" data-save="flag.png" data-close>flag.png <span class="note">The flag</span></button>
      </div>
    </div>
    <button type="button" id="share-button" class="go" aria-describedby="share-hint">Share</button>
    <span id="share-hint" class="visually-hidden"></span>
  </header>

  <div id="general-problems" role="group" aria-label="Problems that are not about one text">
    <p id="problem-count" data-testid="problem-count" aria-live="polite"></p>
    <div id="problems"></div>
  </div>
  <div id="editor" data-testid="editor"></div>
  <div id="pane-divider" role="separator" aria-orientation="vertical" aria-label="Width of the right side" tabindex="0" title="Drag to change the width. Double-click for the usual one."></div>

  <dialog id="details-panel" aria-labelledby="details-heading">
    <div class="details-body">
      <form method="dialog" class="help-head">
        <h2 id="details-heading">Details and flag</h2>
        ${CLOSE_CROSS}
      </form>
      <p class="panel-status" role="status" data-status></p>
      <p id="published-note" data-testid="published-note" class="hint" hidden></p>
      <div class="details-columns">
        <form id="details" class="fields" autocomplete="off">
          <div class="field">
            <label for="language-code">Language code</label>
            <select name="code" id="language-code"></select>
          </div>
          <label>Translator <input name="translator" /></label>
          <label>Language (in English) <input name="language" /></label>
          <label>Language's own name <input name="displayName" /></label>
          <div class="field">
            <label for="credit">Name shown in Aurora (optional)</label>
            <input name="credit" id="credit" aria-describedby="credit-hint" />
            <p id="credit-hint" class="hint">Leave empty to use the name under Translator.</p>
          </div>
          <label>Aurora version <input name="version" readonly /></label>
          <label>Link (optional) <input name="source" type="url" /></label>
          <label>Folder name <input name="folder" spellcheck="false" /></label>
        </form>
        <section aria-labelledby="flag-heading">
          <div class="flag-now">
            <h3 id="flag-heading">Flag</h3>
            <p id="no-flag" class="hint">No flag chosen.</p>
            <img id="flag-preview" alt="Chosen flag" width="64" height="64" hidden />
          </div>
          <label>Search flags <input type="search" id="flag-search" /></label>
          <p class="hint">Use the arrow keys to move between flags.</p>
          <div id="flag-grid" role="group" aria-label="Flags"></div>
          <p id="flag-none" hidden>No flags match.</p>
          <label id="flag-drop">Or use your own image <input type="file" id="flag-file" accept="image/*" /></label>
        </section>
      </div>
    </div>
  </dialog>
</div>
`;
