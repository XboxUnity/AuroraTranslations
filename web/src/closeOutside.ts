/** Closes the dialog on a click beside it. Its content has to fill it, without any padding. */
export function closeOutside(dialog: HTMLDialogElement): void {
  // The click has to begin there too, or selecting text and letting go outside would close it.
  let pressedOutside = false;
  dialog.addEventListener('mousedown', (event) => {
    pressedOutside = event.target === dialog;
  });
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && event.target === dialog) {
      dialog.close();
    }
  });
}
