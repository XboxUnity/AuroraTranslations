import type { ReplacePiece } from './replacePiece';

/** How much is shown before the first change, so that a row that is cut off still shows it. */
const CHARACTERS_BEFORE = 24;

/** The parts of `text` when each `from` in it becomes `to`, or is only looked for when `to` is `null`. */
export function replacedPieces(text: string, from: string, to: string | null): ReplacePiece[] {
  const pieces: ReplacePiece[] = [];
  for (const [index, part] of text.split(from).entries()) {
    if (index > 0 && to === null) {
      pieces.push({ kind: 'found', text: from });
    } else if (index > 0) {
      pieces.push({ kind: 'old', text: from }, { kind: 'new', text: to ?? '' });
    }
    let shown = part;
    const characters = [...part];
    if (index === 0 && characters.length > CHARACTERS_BEFORE) {
      shown = `…${characters.slice(-CHARACTERS_BEFORE).join('')}`;
    }
    pieces.push({ kind: 'same', text: shown });
  }
  return pieces.filter((piece) => piece.text !== '');
}
