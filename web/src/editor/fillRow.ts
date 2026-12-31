import { syncChildren } from '../syncChildren';
import { PROBLEM_KINDS } from './problemKinds';
import type { ReplacePiece } from './replacePiece';
import type { RowContent } from './rowContent';

/** The cells of a row, in the order they are shown. */
const CELLS = ['editor-status', 'editor-source', 'editor-translation', 'editor-flags'];

/** The cell of `row` with `className`, made with all the others the first time. */
function cell(row: HTMLElement, className: string): HTMLElement {
  if (row.childElementCount === 0) {
    row.append(
      ...CELLS.map((name) => {
        const element = document.createElement('span');
        element.className = name;
        element.setAttribute('role', 'gridcell');
        return element;
      }),
    );
  }
  const found = row.querySelector<HTMLElement>(`:scope > .${className}`);
  if (found === null) {
    throw new Error(`The row has no cell ${className}.`);
  }
  return found;
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

const PIECE_TAGS: Record<ReplacePiece['kind'], 'span' | 'mark' | 'del' | 'ins'> = {
  same: 'span',
  found: 'mark',
  old: 'del',
  new: 'ins',
};

/** Shows a text with what is found or replaced in it, or without when `pieces` is `null`. */
function setPieces(element: HTMLElement, text: string, pieces: ReplacePiece[] | null): void {
  const shown = JSON.stringify(pieces);
  if (pieces === null) {
    if (element.dataset.pieces !== undefined) {
      delete element.dataset.pieces;
      element.replaceChildren();
    }
    setText(element, text);
  } else if (element.dataset.pieces !== shown) {
    element.dataset.pieces = shown;
    element.replaceChildren(
      ...pieces.map((piece) => {
        const part = document.createElement(PIECE_TAGS[piece.kind]);
        part.textContent = piece.text;
        return part;
      }),
    );
  }
}

/** A sign with a spoken name, the one in `parent` when it has it already. */
function sign(parent: HTMLElement, className: string): HTMLElement {
  const found = parent.querySelector<HTMLElement>(`:scope > .${className}`);
  if (found !== null) {
    return found;
  }
  const element = document.createElement('span');
  element.className = className;
  return element;
}

/**
 * Fills `row`, or updates what is in it. Nothing that stays is replaced or moved, so that a redraw does
 * not lose a click that is under way on it.
 */
export function fillRow(row: HTMLElement, content: RowContent): void {
  row.classList.toggle('finished', content.finished);
  // The name has no column, but says which text a row is when the English does not.
  row.title = content.name;
  const english = cell(row, 'editor-source');
  setText(english, content.english);
  english.dir = 'ltr';
  const translation = cell(row, 'editor-translation');
  setPieces(translation, content.translation, content.pieces);
  translation.dir = content.direction;
  translation.classList.toggle('untranslated', content.translation === content.english);

  // A box in every row, which is empty until the text is finished.
  const status = cell(row, 'editor-status');
  const box = sign(status, 'editor-done');
  box.setAttribute('role', 'checkbox');
  box.setAttribute('aria-label', 'Finished');
  box.setAttribute('aria-checked', String(content.finished));
  syncChildren(status, [box]);

  const flags = cell(row, 'editor-flags');
  const shown: HTMLElement[] = [];
  const worst = content.problems.find((problem) => problem.severity === 'error') ?? content.problems[0];
  if (worst !== undefined) {
    const problem = sign(flags, 'editor-sign');
    problem.classList.remove('error', 'warning');
    problem.classList.add(worst.severity);
    setText(problem, '!');
    problem.setAttribute('role', 'img');
    problem.setAttribute('aria-label', PROBLEM_KINDS[worst.severity]);
    problem.title = content.problems.map((found) => found.message).join('\n');
    shown.push(problem);
  }
  if (content.size !== null) {
    const size = sign(flags, 'editor-size-mark');
    setText(size, content.size);
    size.title = `Text size ${content.size}`;
    size.setAttribute('aria-label', size.title);
    size.setAttribute('role', 'img');
    shown.push(size);
  }
  if (content.isNew) {
    const added = sign(flags, 'editor-new');
    setText(added, 'new');
    shown.push(added);
  }
  syncChildren(flags, shown);
}
