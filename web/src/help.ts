import { closeOutside } from './closeOutside';
import { find } from './find';

type HelpName = 'guide' | 'shortcuts';

/** Where a `?` is a character being typed and not a request for help. */
const TYPING = 'input, textarea, select, [contenteditable]';

/**
 * Brings up the two help dialogs: from their buttons, and with F1, Shift+F1 and `?` at any time.
 * Closing one gives the focus back to where the translator was.
 */
export function setUpHelp(root: HTMLElement): void {
  const dialogs: Record<HelpName, HTMLDialogElement> = {
    guide: find<HTMLDialogElement>(root, '#help-guide'),
    shortcuts: find<HTMLDialogElement>(root, '#help-shortcuts'),
  };
  const show = (name: HelpName) => {
    for (const [other, dialog] of Object.entries(dialogs)) {
      if (other !== name && dialog.open) {
        dialog.close();
      }
    }
    if (!dialogs[name].open) {
      dialogs[name].showModal();
    }
  };

  // Delegated, since some of the buttons come and go with the editor.
  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-help]');
    if (button === null) {
      return;
    }
    // From a menu the focus returns to the menu's button, as the choice itself goes away.
    button.closest('.menu-holder')?.querySelector('button')?.focus();
    show(button.dataset.help as HelpName);
  });

  document.addEventListener('keydown', (event) => {
    const asked = event.key === '?' && !event.ctrlKey && !(event.target as Element).matches(TYPING);
    if (event.key !== 'F1' && !asked) {
      return;
    }
    // The browser's own help would open in another tab.
    event.preventDefault();
    if (event.shiftKey || asked) {
      show('shortcuts');
    } else {
      show('guide');
    }
  });

  Object.values(dialogs).forEach(closeOutside);
}
