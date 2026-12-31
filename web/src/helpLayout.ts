import { CLOSE_CROSS } from './closeCross';
import { howToTranslate } from './editor/howToTranslate';

/** The two help dialogs, which can be brought up on every screen. */
export const helpLayout = `
<dialog class="help" id="help-shortcuts" aria-labelledby="help-shortcuts-title">
  <div class="help-body">
    <form method="dialog" class="help-head">
      <h2 id="help-shortcuts-title">Keyboard shortcuts</h2>
      ${CLOSE_CROSS}
    </form>
    <dl data-testid="shortcuts">
      <div><dt>F1</dt><dd>How to translate, at any time</dd></div>
      <div><dt>Shift+F1, or ? when not typing</dt><dd>These shortcuts</dd></div>
      <div><dt>Ctrl+Enter</dt><dd>Save the text, mark it finished and go to the next unfinished one</dd></div>
      <div><dt>Ctrl+S</dt><dd>Save the text in this browser</dd></div>
      <div><dt>Ctrl+F</dt><dd>Search</dd></div>
      <div><dt>Ctrl+Shift+A</dt><dd>Use the translation for all texts with the same English</dd></div>
      <div><dt>Ctrl+mouse wheel, Ctrl+plus, Ctrl+minus (on the list)</dt><dd>Larger or smaller text</dd></div>
      <div><dt>Up, Down, Page Up, Page Down, Home, End (on the list)</dt><dd>Move. Hold Shift to select several</dd></div>
      <div><dt>Ctrl+Up or Ctrl+Down, then Ctrl+Space</dt><dd>Add rows to the selection one by one</dd></div>
      <div><dt>Ctrl+A (on the list)</dt><dd>Select all shown rows</dd></div>
      <div><dt>Enter (on the list)</dt><dd>Go to the text box</dd></div>
    </dl>
  </div>
</dialog>
<dialog class="help" id="help-guide" aria-labelledby="help-guide-title">
  <div class="help-body">
    <form method="dialog" class="help-head">
      <h2 id="help-guide-title">How to translate</h2>
      ${CLOSE_CROSS}
    </form>
    ${howToTranslate}
  </div>
</dialog>
`;
