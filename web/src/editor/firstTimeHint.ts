const STORAGE_KEY = 'editor-how-to-closed';

/** The browser blocks storage. The hint is then closed for this visit only. */
function isBlocked(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'SecurityError';
}

/** Whether the line that points new translators to the help has been closed. */
export function firstTimeHintClosed(report: (message: string) => void): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch (error) {
    if (!isBlocked(error)) {
      console.error(error);
      report('Whether the hint was closed could not be read.');
    }
    return false;
  }
}

export function closeFirstTimeHint(report: (message: string) => void): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'closed');
  } catch (error) {
    if (!isBlocked(error)) {
      console.error(error);
      report('That the hint is closed could not be remembered.');
    }
  }
}
