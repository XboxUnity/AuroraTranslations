import { errorMessage } from './errorMessage';
import { find } from './find';
import type { Flag } from './flag';
import { flagFromImage, flagFromSheet } from './flagImage';
import { parseFlagList, searchFlags } from './flagList';

const SHEET_PATH = 'flags/sprites.png';
const LIST_PATH = 'flags/sprites.txt';

async function loadSheet(): Promise<HTMLImageElement> {
  const sheet = new Image();
  sheet.src = new URL(SHEET_PATH, document.baseURI).href;
  try {
    await sheet.decode();
  } catch (error) {
    throw new Error(`${SHEET_PATH} could not be loaded.`, { cause: error });
  }
  return sheet;
}

async function loadList(): Promise<Flag[]> {
  const response = await fetch(new URL(LIST_PATH, document.baseURI));
  if (!response.ok) {
    throw new Error(`${LIST_PATH} could not be loaded (the server answered ${response.status}).`);
  }
  return parseFlagList(await response.text());
}

/** The arrow keys move by this many flags, given how many share a row. */
function step(key: string, columns: number, count: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return -1;
    case 'ArrowRight':
      return 1;
    case 'ArrowUp':
      return -columns;
    case 'ArrowDown':
      return columns;
    case 'Home':
      return -count;
    case 'End':
      return count;
    default:
      return null;
  }
}

/**
 * Lets the translator choose a flag from the sheet or use an own image.
 * `choose` gets the PNG as a promise, so the page knows which translation asked for it.
 */
export function setUpFlagPicker(
  root: ParentNode,
  choose: (png: Promise<Uint8Array>) => void,
  report: (message: string) => void,
): void {
  const grid = find(root, '#flag-grid');
  const search = find<HTMLInputElement>(root, '#flag-search');
  const none = find(root, '#flag-none');
  const file = find<HTMLInputElement>(root, '#flag-file');
  const buttons = new Map<Flag, HTMLButtonElement>();

  const chooseImage = (image: File | undefined) => {
    if (image !== undefined) {
      choose(flagFromImage(image));
    }
  };
  file.addEventListener('change', () => {
    chooseImage(file.files?.[0]);
    file.value = '';
  });
  // A picture dropped here is the flag, not a translation to open.
  const dropTarget = find(root, '#flag-drop');
  dropTarget.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  dropTarget.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    chooseImage(event.dataTransfer?.files[0]);
  });

  const shown = () => [...buttons.values()].filter((button) => !button.hidden);

  // The grid is one stop for the Tab key: only one flag in it can be tabbed to.
  const makeTabStop = (stop: HTMLButtonElement | undefined) => {
    for (const button of buttons.values()) {
      button.tabIndex = -1;
    }
    if (stop !== undefined) {
      stop.tabIndex = 0;
    }
  };

  const filter = () => {
    const matching = new Set(searchFlags([...buttons.keys()], search.value));
    for (const [flag, button] of buttons) {
      button.hidden = !matching.has(flag);
    }
    none.hidden = matching.size > 0 || buttons.size === 0;
    makeTabStop(shown()[0]);
  };
  search.addEventListener('input', filter);

  grid.addEventListener('keydown', (event) => {
    const visible = shown();
    const current = visible.findIndex((button) => button === event.target);
    const columns = visible.filter((button) => button.offsetTop === visible[0]?.offsetTop).length;
    const move = step(event.key, columns, visible.length);
    if (current < 0 || move === null) {
      return;
    }
    event.preventDefault();
    const next = visible[Math.min(visible.length - 1, Math.max(0, current + move))];
    makeTabStop(next);
    next?.focus();
  });

  const load = async () => {
    const [flags, sheet] = await Promise.all([loadList(), loadSheet()]);
    for (const flag of flags) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'flag';
      const picture = document.createElement('span');
      picture.className = 'flag-picture';
      picture.style.backgroundPosition = `-${flag.x}px -${flag.y}px`;
      button.append(picture, flag.name);
      button.addEventListener('click', () => choose(flagFromSheet(sheet, flag)));
      buttons.set(flag, button);
      grid.append(button);
    }
    filter();
  };
  load().catch((error: unknown) => {
    console.error(error);
    const message = `The list of flags is not available: ${errorMessage(error)}`;
    grid.textContent = message;
    report(message);
  });
}
