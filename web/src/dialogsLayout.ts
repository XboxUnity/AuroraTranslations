import { CLOSE_CROSS } from './closeCross';
import { helpLayout } from './helpLayout';

/** The markup of the dialogs that are there on every screen. */
export const dialogsLayout = `
${helpLayout}
<dialog id="new-translation" aria-labelledby="new-translation-title">
  <form method="dialog">
    <h2 id="new-translation-title">Start a new translation</h2>
    <div class="field">
      <label for="new-version">Aurora version</label>
      <select id="new-version"></select>
    </div>
    <div class="field">
      <label for="new-language">Language</label>
      <select id="new-language" required autofocus aria-describedby="new-language-note"></select>
      <p id="new-language-note" class="hint" hidden>This version only loads the languages that the console itself has.</p>
    </div>
    <div class="row">
      <button value="cancel" formnovalidate>Cancel</button>
      <button id="new-button" value="start" class="go">Start</button>
    </div>
    ${CLOSE_CROSS}
  </form>
</dialog>

<dialog id="confirm" aria-labelledby="confirm-question">
  <form method="dialog">
    <p id="confirm-question"></p>
    <div class="row">
      <button value="keep" autofocus>Keep my work</button>
      <button value="discard" class="quiet">Open and lose the changes</button>
    </div>
    ${CLOSE_CROSS}
  </form>
</dialog>

<dialog id="open-choice" aria-labelledby="open-choice-title">
  <form method="dialog">
    <h2 id="open-choice-title"></h2>
    <label id="open-choice-item-label">Translation <select id="open-choice-item"></select></label>
    <label id="open-choice-version-label">Aurora version <select id="open-choice-version"></select></label>
    <p class="hint" id="open-choice-hint">The file does not say for certain which Aurora version it is for. The best
      guess is chosen.</p>
    <div class="row">
      <button value="cancel">Cancel</button>
      <button value="open" class="go" autofocus>Open</button>
    </div>
    ${CLOSE_CROSS}
  </form>
</dialog>

<dialog id="upgrade" aria-labelledby="upgrade-title">
  <form method="dialog">
    <h2 id="upgrade-title"></h2>
    <p id="upgrade-intro"></p>
    <p id="upgrade-warning"></p>
    <fieldset id="upgrade-existing">
      <legend id="upgrade-existing-name"></legend>
      <label class="inline"><input type="radio" name="upgrade-how" value="fill" /> Fill in what is missing there
        <span class="note">Finished texts are never replaced</span></label>
      <label class="inline"><input type="radio" name="upgrade-how" value="copy" /> Start a separate copy
        <span class="note">That one stays as it is</span></label>
    </fieldset>
    <h3 id="upgrade-used"></h3>
    <p id="upgrade-why-used"></p>
    <h3 id="upgrade-left"></h3>
    <ul id="upgrade-why-left"></ul>
    <details id="upgrade-left-out">
      <summary></summary>
      <p></p>
      <ul></ul>
    </details>
    <p id="upgrade-result"></p>
    <div class="row">
      <button value="cancel">Cancel</button>
      <button value="upgrade" class="go" autofocus>Upgrade</button>
    </div>
    ${CLOSE_CROSS}
  </form>
</dialog>

<dialog id="newer" aria-labelledby="newer-question">
  <form method="dialog">
    <p id="newer-question"></p>
    <p class="hint">If you open the published one, your own work stays kept in this browser.</p>
    <div class="row">
      <button value="go-on" autofocus>Go on with mine</button>
      <button value="published" class="quiet">Open the published one</button>
    </div>
    ${CLOSE_CROSS}
  </form>
</dialog>

<dialog id="share" aria-labelledby="share-title">
  <h2 id="share-title">Share your translation</h2>
  <div id="share-paste">
    <ol>
      <li>The button below copies your translation as text and opens a page on GitHub.</li>
      <li>Paste it into the large field called Translation on that page.</li>
      <li>Submit the page. It is then checked, and you get an answer there.</li>
    </ol>
  </div>
  <div id="share-attach">
    <p>Your translation is too long to paste, so it goes as a file.</p>
    <ol>
      <li>The button below saves the file and opens a page on GitHub.</li>
      <li>Write the word file into the large field called Translation, and drop the file into Translation file.</li>
      <li>Submit the page. It is then checked, and you get an answer there.</li>
    </ol>
  </div>
  <p>You need a free GitHub account. Nothing is sent until you submit it on GitHub.</p>
  <p id="share-message" aria-live="polite"></p>
  <label id="share-manual">Your translation as text <textarea id="share-text" rows="6" readonly spellcheck="false"></textarea></label>
  <div class="row">
    <button form="share-close" class="quiet">Close</button>
    <a id="share-link" target="_blank" rel="noopener">Open the GitHub page</a>
    <button type="button" id="share-file" class="quiet">Save as a file</button>
    <button type="button" id="share-go" autofocus>Copy and open GitHub</button>
  </div>
  <form id="share-close" method="dialog">${CLOSE_CROSS}</form>
</dialog>
`;
