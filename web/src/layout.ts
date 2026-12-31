import { dialogsLayout } from './dialogsLayout';
import { noticesLayout } from './noticesLayout';
import { startLayout } from './startLayout';
import { workspaceLayout } from './workspaceLayout';

/** The fixed markup of the page. It holds no text from any file. */
export const layout = `
${noticesLayout}
${startLayout}
${workspaceLayout}
${dialogsLayout}
<div id="toast">
  <p id="status" role="status" aria-live="polite"></p>
  <button type="button" class="link" id="toast-action" hidden></button>
  <button type="button" class="plain icon" id="toast-close" aria-label="Close this message">&times;</button>
</div>
`;
