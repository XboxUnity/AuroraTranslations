/** The browser blocks storage. What would be remembered then lasts for this visit. */
export function isStorageBlocked(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'SecurityError';
}
