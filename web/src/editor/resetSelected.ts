import type { ActionHost } from './actionHost';
import { askInDialog } from './askInDialog';
import { confirmButton, countedTexts, paragraph } from './dialogParts';

const TITLE = 'Reset to English';

/** Puts the English back, after asking when a translation or a finished mark would be lost. */
export async function resetSelected(host: ActionHost, names: string[]): Promise<void> {
  const session = host.session();
  const rows = names.map((name) => session.model.row(name));
  const translated = rows.filter((row) => row.english !== null && row.text !== row.english);
  // English that was marked finished has only its mark to lose.
  const marked = rows.filter((row) => row.finished && (row.english === null || row.text === row.english));
  const content: Node[] = [];
  if (translated.length > 0) {
    content.push(paragraph(`${translated.length} of the selected texts ${verb(translated.length, 'differs', 'differ')} from the English and will be replaced by it.`));
  }
  if (marked.length > 0) {
    content.push(paragraph(`${marked.length} of the selected texts in English ${verb(marked.length, 'is', 'are')} marked finished and will lose the mark.`));
  }
  if (content.length > 0) {
    const confirmed = await askInDialog(host.element, TITLE, content, confirmButton('Reset them'));
    if (!confirmed || host.gone()) {
      return;
    }
  }
  const current = host.session();
  const before = names.map((name) => current.model.row(name));
  current.mark(names, () => current.model.reset(names));
  const reset = before.filter((row) => {
    const after = current.model.row(row.name);
    return after.text !== row.text || after.finished !== row.finished;
  }).length;
  host.changed(names);
  host.report(`${countedTexts(reset, 'was', 'were')} reset to the English.`);
}

function verb(count: number, one: string, several: string): string {
  if (count === 1) {
    return one;
  }
  return several;
}
