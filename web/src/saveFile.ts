// Long enough for the browser to have started the download.
const RELEASE_DELAY_MS = 30_000;

/** Hands a file to the browser's downloads. */
export function saveFile(name: string, content: Uint8Array | string): void {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_DELAY_MS);
}
