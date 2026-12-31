/** Accepts files dropped anywhere on the page. */
export function setUpFileDrop(open: (files: File[]) => void): void {
  const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  window.addEventListener('dragover', (event) => {
    // Without this the browser would leave the page to show the file.
    if (holdsFiles(event)) {
      event.preventDefault();
    }
  });
  window.addEventListener('drop', (event) => {
    if (!holdsFiles(event)) {
      return;
    }
    event.preventDefault();
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length > 0) {
      open(files);
    }
  });
}
