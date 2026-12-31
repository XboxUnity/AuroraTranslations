import { errorMessage } from '../errorMessage';
import type { ActionHost } from './actionHost';
import { askInDialog } from './askInDialog';
import { confirmButton, paragraph } from './dialogParts';
import type { Texts } from './texts';
import { versionText } from '../versions';
import { VERSION_TEXT } from '../versionTextName';


function nameList(heading: string, lines: string[]): Node[] {
  if (lines.length === 0) {
    return [];
  }
  const list = document.createElement('ul');
  list.className = 'editor-names';
  list.append(
    ...lines.map((line) => {
      const item = document.createElement('li');
      item.dir = 'auto';
      item.textContent = line;
      return item;
    }),
  );
  return [paragraph(heading), list];
}

/**
 * Reads a newer English, says what it changes and loads it when the translator agrees. `version` is
 * that of the translation. Resolves true when it was loaded.
 */
export async function loadNewerEnglish(
  host: ActionHost,
  what: string,
  version: string,
  read: () => Promise<Texts>,
): Promise<boolean> {
  let newer: Texts;
  let preview;
  try {
    newer = await read();
    if (host.gone()) {
      return false;
    }
    preview = host.session().previewEnglish(newer);
  } catch (error) {
    console.error(error);
    host.report(errorMessage(error));
    return false;
  }
  const session = host.session();
  const { added, changed, dropped, droppedTranslated, becameHidden } = preview;
  if (added.length === 0 && changed.length === 0 && dropped.length === 0) {
    host.report(`${what} is the same as the English you already have.`);
    return false;
  }
  const content: Node[] = [paragraph(`Texts: ${added.length} added, ${changed.length} changed, ${dropped.length} dropped.`)];
  if (changed.length > 0) {
    content.push(paragraph('Changed texts are no longer marked finished, so you can look at them again.'));
  }
  content.push(
    ...nameList(
      'These translated texts are dropped and leave your translation:',
      droppedTranslated.map((name) => `${name}: ${session.model.row(name).text}`),
    ),
    ...nameList('These are now hidden values with nothing to translate:', becameHidden),
  );
  const confirm = confirmButton('Load it');
  const newVersion = new Map(newer).get(VERSION_TEXT);
  if (newVersion !== versionText(version)) {
    let warning = `${what} does not say which Aurora version it is for, but your translation is for ${version}.`;
    if (newVersion !== undefined) {
      warning = `${what} is for Aurora ${newVersion}, but your translation is for ${version}.`;
    }
    const accept = document.createElement('input');
    accept.type = 'checkbox';
    accept.addEventListener('change', () => {
      confirm.disabled = !accept.checked;
    });
    const label = document.createElement('label');
    label.className = 'inline';
    label.append(accept, 'Load it anyway');
    confirm.disabled = true;
    content.push(paragraph(warning), label);
  }
  if (!(await askInDialog(host.element, 'Load newer English', content, confirm)) || host.gone()) {
    return false;
  }
  session.loadEnglish(newer, version);
  host.report('The newer English is loaded. Undo brings back what you had.');
  return true;
}
