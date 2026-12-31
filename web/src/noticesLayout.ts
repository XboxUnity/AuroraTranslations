/** The place above both screens for the notices, of which one is shown at a time. */
export const noticesLayout = `
<div id="notices">
  <div class="notice" data-notice="storage" hidden>
    <p id="storage-warning" data-testid="storage-warning" role="alert"></p>
  </div>
  <div class="notice" data-notice="other-tab" hidden>
    <p id="other-tab" data-testid="other-tab" role="alert">This translation is also open in another tab. Each tab keeps
      its own copy here, so finish your work in one of them.</p>
  </div>
  <div class="notice" data-notice="newer" hidden>
    <p id="newer-notice" data-testid="newer-notice" role="alert"></p>
    <button type="button" class="link" id="newer-open">Open the published one</button>
    <button type="button" class="plain icon" id="newer-close" aria-label="Hide this message">&times;</button>
  </div>
  <div class="notice" data-notice="opened" hidden>
    <div id="opened-notice" data-testid="opened-notice" role="status"></div>
    <button type="button" class="link" id="opened-upgrade"></button>
    <button type="button" class="link" id="opened-details">Show the details</button>
    <button type="button" class="plain icon" id="opened-close" aria-label="Hide this message">&times;</button>
  </div>
  <div class="notice" data-notice="unsaved" hidden>
    <p id="unsaved" data-testid="unsaved">Your changes are only kept in this browser. Export the source
      files to have your own copy.</p>
    <button type="button" class="link" id="unsaved-save">Export source files (.zip)</button>
    <button type="button" class="plain icon" id="unsaved-close" aria-label="Hide this message">&times;</button>
  </div>
</div>
`;
