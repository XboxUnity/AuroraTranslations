import type { SessionState } from './sessionState';
import type { Texts } from './texts';
import type { UndoResult } from './undoResult';
import type { UndoStep } from './undoStep';

/** Text and finished mark of a row, in one value that can be compared. */
function rowValues(state: SessionState): Map<string, string> {
  const finished = new Set(state.finished);
  return new Map(state.texts.map(([name, text]) => [name, JSON.stringify([text, finished.has(name)])]));
}

function sameTexts(first: Texts, second: Texts): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/**
 * The state after taking back `step`. Only the rows that the step changed go back, and of those not
 * the ones edited since, so that no later work is lost.
 */
export function undoneState(step: UndoStep, current: SessionState): { state: SessionState; result: UndoResult } {
  const { before, after } = step;
  const beforeValues = rowValues(before);
  const afterValues = rowValues(after);
  const currentValues = rowValues(current);
  const beforeTexts = new Map(before.texts);
  const currentTexts = new Map(current.texts);
  const beforeFinished = new Set(before.finished);
  const currentFinished = new Set(current.finished);

  const texts: Texts = [];
  const finished: string[] = [];
  const restored: string[] = [];
  const editedSince: string[] = [];
  let kept = 0;
  for (const name of new Set([...beforeTexts.keys(), ...currentTexts.keys()])) {
    const changedByStep = beforeValues.get(name) !== afterValues.get(name);
    const edited = currentValues.get(name) !== afterValues.get(name);
    let source = currentTexts;
    let marks = currentFinished;
    if (changedByStep && !edited) {
      source = beforeTexts;
      marks = beforeFinished;
      restored.push(name);
    } else if (changedByStep) {
      kept += 1;
    }
    if (edited && currentTexts.has(name)) {
      editedSince.push(name);
    }
    const text = source.get(name);
    if (text !== undefined) {
      texts.push([name, text]);
      if (marks.has(name)) {
        finished.push(name);
      }
    }
  }

  const englishChanged = !sameTexts(before.english, after.english);
  let present = current.present;
  let newNames = current.newNames;
  if (englishChanged) {
    present = new Set([...before.present, ...editedSince]);
    newNames = before.newNames;
  }
  return {
    state: { english: before.english, texts, finished, present, newNames },
    result: { restored, kept, englishChanged },
  };
}
