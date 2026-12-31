import { isStorageBlocked } from '../isStorageBlocked';

const STORAGE_KEY = 'editor-text-size';
export const DEFAULT_SIZE = 15;
const SMALLEST_SIZE = 11;
const LARGEST_SIZE = 28;

function within(size: number): number {
  return Math.max(SMALLEST_SIZE, Math.min(LARGEST_SIZE, size));
}

export function rememberedTextSize(report: (message: string) => void): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY) ?? DEFAULT_SIZE);
    if (Number.isFinite(stored)) {
      return within(stored);
    }
  } catch (error) {
    if (!isStorageBlocked(error)) {
      console.error(error);
      report('The remembered text size could not be read.');
    }
  }
  return DEFAULT_SIZE;
}

/** The new size after `steps` larger or smaller, which is remembered. */
export function changedTextSize(size: number, steps: number, report: (message: string) => void): number {
  const changed = within(size + steps);
  try {
    localStorage.setItem(STORAGE_KEY, String(changed));
  } catch (error) {
    if (!isStorageBlocked(error)) {
      console.error(error);
      report('The text size could not be remembered.');
    }
  }
  return changed;
}
