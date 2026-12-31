/**
 * Calls `answered` with the button's value when `dialog` closes. The browser tells of a closing a
 * little later, and the dialog may be asking something new by then, which that is no answer to.
 */
export function onAnswered(dialog: HTMLDialogElement, answered: (value: string) => void): void {
  dialog.addEventListener('close', () => {
    if (!dialog.open) {
      answered(dialog.returnValue);
    }
  });
}
