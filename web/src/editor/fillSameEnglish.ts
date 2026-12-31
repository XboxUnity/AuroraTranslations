import type { ActionHost } from './actionHost';
import { askInDialog } from './askInDialog';
import { confirmButton, countedTexts, paragraph } from './dialogParts';

/** Gives every text with the same English the translation of `name`, after saying what changes. */
export async function fillSameEnglish(host: ActionHost, name: string): Promise<void> {
  const session = host.session();
  const refusal = session.model.fillRefusal(name);
  if (refusal !== null) {
    host.report(refusal);
    return;
  }
  const { changed, different } = session.model.fillPlan(name);
  if (changed.length === 0) {
    host.report('No other text with the same English needs changing.');
    return;
  }
  const content: Node[] = [paragraph(`${countedTexts(changed.length, 'will', 'will')} change.`)];
  // Ticked from the start, so that other work is only overwritten on purpose.
  const keep = document.createElement('input');
  keep.type = 'checkbox';
  keep.checked = true;
  if (different.length > 0) {
    let warning = `${different.length} of them already have a different translation, which would be overwritten.`;
    let choice = `Leave those ${different.length} alone`;
    if (different.length === 1) {
      warning = '1 of them already has a different translation, which would be overwritten.';
      choice = 'Leave that one alone';
    }
    const label = document.createElement('label');
    label.className = 'inline';
    label.append(keep, choice);
    content.push(paragraph(warning), label);
  }
  if (!(await askInDialog(host.element, 'Fill the same English', content, confirmButton('Fill'))) || host.gone()) {
    return;
  }
  const keepDifferent = keep.checked;
  let names = changed;
  if (keepDifferent) {
    const kept = new Set(different);
    names = changed.filter((other) => !kept.has(other));
  }
  session.bulk(names, () => session.model.fillSameEnglish(name, { keepDifferent }));
  host.changed(names);
  host.report(`${countedTexts(names.length, 'was', 'were')} filled.`);
}
