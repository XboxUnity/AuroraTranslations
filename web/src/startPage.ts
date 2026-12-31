import type { Core } from './core/core';
import { PAGE_ERROR } from './pageError';

const LOAD_FAILED =
  'Aurora Translations could not be loaded. Check the connection and reload the page. ' +
  'If it still does not load, use a current version of Chrome, Edge, Firefox or Safari.';

/** Loads the core and then builds the page in `root`, saying there what goes wrong. */
export async function startPage(
  root: HTMLElement,
  load: () => Promise<Core>,
  build: (root: HTMLElement, core: Core) => void,
): Promise<void> {
  root.textContent = 'Loading Aurora Translations...';
  let core: Core;
  try {
    core = await load();
  } catch (error) {
    console.error(error);
    root.textContent = LOAD_FAILED;
    return;
  }
  try {
    build(root, core);
  } catch (error) {
    console.error(error);
    root.textContent = PAGE_ERROR;
  }
}
