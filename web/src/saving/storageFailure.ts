import { errorMessage } from '../errorMessage';

/** Why the browser's storage failed, in words for the translator. */
export function storageFailure(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return "the browser's storage is full";
  }
  if (error instanceof DOMException && error.name === 'SecurityError') {
    return 'the browser blocks storage for this page';
  }
  return errorMessage(error);
}
