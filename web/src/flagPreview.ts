import { find } from './find';
import type { PageStore } from './pageStore';
import { hasPacks } from './versions';

/** Shows the chosen flag, and allows saving it only when there is one. */
export function setUpFlagPreview(root: ParentNode, store: PageStore): void {
  const preview = find<HTMLImageElement>(root, '#flag-preview');
  const none = find(root, '#no-flag');
  const save = find<HTMLButtonElement>(root, '[data-save="flag.png"]');
  let shown: Uint8Array | null = null;

  store.subscribe(() => {
    const flag = store.document?.source.flag;
    if (flag === undefined || flag === shown) {
      return;
    }
    shown = flag;
    URL.revokeObjectURL(preview.src);
    const missing = flag.length === 0;
    preview.hidden = missing;
    none.hidden = !missing;
    const version = store.document?.source.details.version ?? '';
    let words = 'No flag chosen.';
    if (!hasPacks(version)) {
      words = 'Aurora 0.1 and 0.2 show no flag, so none is needed.';
    }
    none.textContent = words;
    save.disabled = missing;
    if (missing) {
      preview.removeAttribute('src');
    } else {
      preview.src = URL.createObjectURL(new Blob([flag as BlobPart], { type: 'image/png' }));
    }
  });
}
