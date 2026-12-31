import { CLOSE_CROSS } from '../closeCross';

const CONFIRMED = 'confirm';

// Gives every heading an id of its own.
let dialogCount = 0;

/**
 * Shows `content` under `title` in a dialog with "Cancel" and `confirm`. Resolves true when
 * `confirm` was chosen. The dialog goes away with `host`.
 */
export function askInDialog(
  host: HTMLElement,
  title: string,
  content: Node[],
  confirm: HTMLButtonElement,
): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'editor-dialog';
  dialogCount += 1;
  const heading = document.createElement('h2');
  heading.id = `editor-dialog-title-${dialogCount}`;
  heading.textContent = title;
  dialog.setAttribute('aria-labelledby', heading.id);
  const form = document.createElement('form');
  form.method = 'dialog';
  const cancel = document.createElement('button');
  cancel.className = 'quiet';
  cancel.value = 'cancel';
  cancel.textContent = 'Cancel';
  cancel.autofocus = true;
  confirm.value = CONFIRMED;
  const buttons = document.createElement('div');
  buttons.className = 'row';
  buttons.append(cancel, confirm);
  form.append(heading, ...content, buttons);
  form.insertAdjacentHTML('beforeend', CLOSE_CROSS);
  dialog.append(form);
  host.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === CONFIRMED);
    });
    dialog.showModal();
  });
}
