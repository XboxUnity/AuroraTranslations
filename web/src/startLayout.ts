import { SCRIPTS_PAGE } from './scriptsPage';

/** The markup of the start screen, where a translation is chosen. It holds no text from any file. */
export const startLayout = `
<div id="start" class="page" tabindex="-1">
<div class="start-inner">
  <header class="start-head">
    <h1>Aurora Translations</h1>
    <nav class="sites" aria-label="Aurora sites">
      <a href="${SCRIPTS_PAGE}">Scripts</a>
      <a aria-current="page">Translations</a>
    </nav>
    <div class="menu-holder">
      <button type="button" id="start-help-button">Help</button>
      <div class="menu" id="start-help-menu" role="group" aria-label="Help">
        <button type="button" data-help="guide" data-close>How to translate</button>
        <button type="button" data-help="shortcuts" data-close>Keyboard shortcuts</button>
      </div>
    </div>
    <div class="menu-holder">
      <button type="button" id="start-theme-button">Theme</button>
      <div class="menu" id="start-theme-menu" role="group" aria-label="Theme">
        <button type="button" data-theme-choice="light" data-close>Light</button>
        <button type="button" data-theme-choice="dark" data-close>Dark</button>
        <button type="button" data-theme-choice="system" data-close>As the system</button>
      </div>
    </div>
  </header>
  <main>
    <section id="saved" aria-labelledby="saved-heading" hidden>
      <h2 id="saved-heading">Your translations</h2>
      <ul id="saved-list" class="cards" aria-label="Translations kept in this browser"></ul>
      <p class="hint">Kept in this browser on this computer only. Export the source files to have your own copy.</p>
    </section>

    <section class="start-more" aria-label="Other ways to start">
      <div class="start-box">
        <div>
          <h2>Your language is not in the list?</h2>
          <p class="hint">Start from the English texts.</p>
        </div>
        <button type="button" id="start-new">Start a new one</button>
      </div>
      <div class="start-box drop">
        <div>
          <h2>Have a file already?</h2>
          <p class="hint">Drop a .xzp, .xus, .xml or .zip anywhere on this page, old ones too.</p>
        </div>
        <button type="button" id="open-button">Open a file</button>
        <input type="file" id="open-input" data-testid="open-input" accept=".xzp,.xus,.xml,.zip,.rar,.json,.png" multiple hidden />
      </div>
    </section>

    <section id="published" aria-labelledby="published-heading">
      <div class="published-head">
        <div>
          <h2 id="published-heading">Choose a language to work on</h2>
          <p class="hint">You can improve a published translation or finish one. Translators can have as many languages as they like.</p>
        </div>
        <label class="inline strong">Aurora version <select id="published-version"></select></label>
      </div>
      <div id="version-facts"></div>
      <label><span class="visually-hidden">Search translations</span>
        <input type="search" id="published-search" placeholder="Search language or translator" autocomplete="off" /></label>
      <p id="published-message" aria-live="polite"></p>
      <ul id="published-list" class="cards" aria-label="Published translations" hidden></ul>
      <p id="published-count" aria-live="polite"></p>
    </section>
  </main>
</div>
</div>
`;
