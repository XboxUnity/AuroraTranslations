import { isStorageBlocked } from './isStorageBlocked';

const STORAGE_KEY = 'text-pane-width';
const WIDTH = '--text-pane-width';
/** The same limits as in `styles.css`, which keeps them when the window changes. */
const SMALLEST = 320;
const LIST_SMALLEST = 460;
const KEY_STEP = 20;

/**
 * The border between the list and the chosen text, which can be dragged or moved with the arrow
 * keys. The width is remembered in this browser. A double click brings back the usual one.
 */
export function setUpPaneDivider(
  workspace: HTMLElement,
  divider: HTMLElement,
  report: (message: string) => void,
): void {
  const guarded = (done: string, work: () => void) => {
    try {
      work();
    } catch (error) {
      if (!isStorageBlocked(error)) {
        console.error(error);
        report(`The width of the right side could not be ${done}.`);
      }
    }
  };
  const largest = () => Math.max(SMALLEST, workspace.clientWidth - LIST_SMALLEST);
  const rightEdge = () => workspace.getBoundingClientRect().left + workspace.clientWidth;
  const shown = () => Math.round(rightEdge() - divider.getBoundingClientRect().left - divider.offsetWidth / 2);
  const describe = () => {
    divider.setAttribute('aria-valuemin', String(SMALLEST));
    divider.setAttribute('aria-valuemax', String(largest()));
    divider.setAttribute('aria-valuenow', String(shown()));
  };
  const resize = (width: number) => {
    const within = Math.round(Math.max(SMALLEST, Math.min(largest(), width)));
    workspace.style.setProperty(WIDTH, `${within}px`);
    describe();
  };
  const remember = () => guarded('remembered', () => localStorage.setItem(STORAGE_KEY, String(shown())));

  guarded('read', () => {
    const stored = Number(localStorage.getItem(STORAGE_KEY) ?? Number.NaN);
    if (Number.isFinite(stored) && stored >= SMALLEST) {
      workspace.style.setProperty(WIDTH, `${stored}px`);
    }
  });
  new ResizeObserver(describe).observe(workspace);

  // Otherwise dragging would select text. The focus has to be given by hand then.
  divider.addEventListener('mousedown', (event) => event.preventDefault());
  divider.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    divider.focus();
    divider.setPointerCapture(event.pointerId);
  });
  divider.addEventListener('pointermove', (event) => {
    if (divider.hasPointerCapture(event.pointerId)) {
      resize(rightEdge() - event.clientX);
    }
  });
  divider.addEventListener('pointerup', (event) => {
    // A click alone changes nothing, so that the usual width stays the usual one.
    if (divider.hasPointerCapture(event.pointerId) && workspace.style.getPropertyValue(WIDTH) !== '') {
      remember();
    }
  });
  divider.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    let step = KEY_STEP;
    if (event.key === 'ArrowRight') {
      step = -KEY_STEP;
    }
    resize(shown() + step);
    remember();
  });
  divider.addEventListener('dblclick', () => {
    workspace.style.removeProperty(WIDTH);
    guarded('remembered', () => localStorage.removeItem(STORAGE_KEY));
    describe();
  });
}
