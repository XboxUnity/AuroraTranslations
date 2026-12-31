import { LARGEST_POINT_SIZE, SMALLEST_POINT_SIZE } from './pointSize';

const PREVIOUS =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"></path></svg>';
const NEXT =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"></path></svg>';

/**
 * The fixed markup of the editor. It holds no text from any file. Its parts are placed in the grid of
 * the translating screen: the filters, the list and what is under it, and the chosen text beside them.
 */
export const editorLayout = `
<div class="editor-tools">
  <label class="editor-search"><span class="visually-hidden">Search</span>
    <input type="search" data-part="search" placeholder="Search English, translation or name" autocomplete="off" /></label>
  <div class="segmented" role="group" aria-label="Which texts">
    <button type="button" data-filter="all">All <span class="count" data-count="all"></span></button>
    <button type="button" data-filter="todo">To do <span class="count" data-count="todo"></span></button>
    <button type="button" data-filter="finished">Finished <span class="count" data-count="finished"></span></button>
    <button type="button" data-filter="problems">Problems <span class="count" data-count="problems"></span></button>
  </div>
  <label class="editor-section"><span class="visually-hidden">Section</span> <select data-part="section"></select></label>
  <label class="editor-sort">Sort by
    <select data-part="sort">
      <option value="file ascending">File order</option>
      <option value="file descending">File order, reversed</option>
      <option value="name ascending">Name, A to Z</option>
      <option value="name descending">Name, Z to A</option>
      <option value="english ascending">English, A to Z</option>
      <option value="english descending">English, Z to A</option>
      <option value="text ascending">Translation, A to Z</option>
      <option value="text descending">Translation, Z to A</option>
    </select>
  </label>
</div>
<div class="editor-list" data-part="list" role="grid" aria-label="Texts" aria-multiselectable="true" tabindex="0">
  <div class="editor-head" data-part="head" role="row" aria-rowindex="1">
    <span role="columnheader" aria-label="Finished"><button type="button" data-sort="file" aria-label="File order">&#10003;</button></span>
    <span role="columnheader"><button type="button" data-sort="english">English</button>
      <button type="button" class="minor" data-sort="name">Sort by name</button></span>
    <span role="columnheader"><button type="button" data-sort="text" data-part="text-heading">Translation</button></span>
    <span role="columnheader" aria-label="Notes"></span>
  </div>
  <div class="editor-rows" data-part="rows" role="presentation" tabindex="-1">
    <div class="editor-spacer" data-part="spacer" role="rowgroup"></div>
  </div>
</div>
<p class="editor-none" data-part="none" hidden>No texts match.</p>
<div class="editor-foot">
  <button type="button" class="wide-button" data-action="choose-all"></button>
  <button type="button" data-action="replace">Find and replace</button>
  <span class="hint">Hold Ctrl or Shift to choose several.</span>
  <button type="button" data-action="undo" disabled>Undo</button>
</div>
<div class="editor-replace" data-part="replace-bar" role="group" aria-label="Find and replace" hidden>
  <label><span data-part="find-label">Find in the translation</span> <textarea data-part="find" rows="1" dir="auto"></textarea></label>
  <label>Replace with <textarea data-part="replacement" rows="1" dir="auto"></textarea></label>
  <label class="inline"><input type="checkbox" data-part="whole" /> Only whole translations</label>
  <p class="hint" data-part="matches" aria-live="polite"></p>
  <button type="button" class="go wide-button" data-action="replace-now"></button>
  <button type="button" data-action="replace-close">Close</button>
</div>
<div class="editor-detail" data-part="detail">
  <p class="editor-first-time" data-part="first-time" data-testid="first-time" hidden>
    New to this?
    <button type="button" class="link" data-help="guide">Read how to translate</button>
    <button type="button" class="link" data-action="close-hint">Do not show again</button>
  </p>
  <p data-part="selected" data-testid="selected" class="editor-selected"></p>
  <div class="editor-one" data-part="single" hidden>
    <div class="editor-one-head">
      <button type="button" class="editor-back" data-action="to-list">Back to the list</button>
      <span class="editor-name" data-part="name"></span>
      <span class="editor-state" data-part="state"></span>
      <button type="button" class="icon" data-action="previous" aria-label="Previous text">${PREVIOUS}</button>
      <button type="button" class="icon" data-action="following" aria-label="Next text">${NEXT}</button>
    </div>
    <h3 class="editor-label">English</h3>
    <p class="editor-english" data-part="english" dir="ltr" tabindex="0"></p>
    <label class="editor-box"><span class="editor-label" data-part="text-label">Translation</span>
      <textarea data-part="text" rows="3" dir="auto"></textarea></label>
    <div class="editor-one-actions">
      <button type="button" data-action="reset-one">Reset to English</button>
      <button type="button" data-action="fill"></button>
    </div>
    <div class="editor-before" data-part="before" role="group" aria-label="Before the upgrade" hidden></div>
    <div class="editor-other" data-part="other" role="group" aria-label="Another translation" hidden></div>
    <div class="editor-extra">
      <ul data-part="problems" data-testid="row-problems" class="editor-problems"></ul>
      <div class="editor-text-help" data-part="text-help" data-testid="text-help" hidden>
        <div data-part="placeholders">
          <div class="editor-placeholders" data-part="placeholder-buttons" role="group" aria-label="Insert a placeholder"></div>
          <p>Aurora replaces these when it shows the text. Keep them exactly as they are. You can move them to where
            they fit in your language.</p>
          <p class="editor-missing" data-part="missing" aria-live="polite"></p>
        </div>
        <ul data-part="notes"></ul>
      </div>
      <div class="editor-size" data-part="size" role="group" aria-labelledby="editor-size-title" hidden>
        <p class="editor-label" id="editor-size-title">Text size on the console</p>
        <div class="editor-size-row">
          <button type="button" data-action="size-auto">Automatic</button>
          <button type="button" class="icon" data-action="size-smaller" aria-label="Smaller">&minus;</button>
          <input type="number" data-part="size-value" aria-label="Text size" placeholder="&ndash;" min="${SMALLEST_POINT_SIZE}" max="${LARGEST_POINT_SIZE}" step="1" />
          <button type="button" class="icon" data-action="size-larger" aria-label="Larger">+</button>
        </div>
        <p class="hint" data-part="size-hint"></p>
      </div>
    </div>
    <div class="editor-bottom">
      <button type="button" class="editor-same" data-action="same"></button>
      <div class="editor-finish">
        <button type="button" data-action="same-in"></button>
        <button type="button" class="go" data-action="next">Finish and go on</button>
      </div>
    </div>
  </div>
  <div class="editor-many" data-part="many" hidden>
    <button type="button" class="editor-back" data-action="to-list">Back to the list</button>
    <button type="button" data-action="finish">Mark finished <span class="note">Also when they are the same as the English</span></button>
    <button type="button" data-action="unfinish">Mark not finished <span class="note">Puts them back under To do</span></button>
    <button type="button" data-action="reset">Reset to English <span class="note">Removes these translations</span></button>
    <button type="button" data-action="auto-size">Automatic text size <span class="note">Removes the sizes set for them</span></button>
    <button type="button" data-action="choose-none">Choose none <span class="note">Back to one text</span></button>
  </div>
  <input type="file" data-part="english-input" data-testid="english-input" accept=".xml" hidden />
</div>
`;
