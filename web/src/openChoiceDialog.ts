import type { OpenItem } from './core/openItem';
import { find } from './find';
import { onAnswered } from './onAnswered';
import type { OpenAnswer } from './openAnswer';

/**
 * Asks which translation of a file to open, and as one for which version. The function it returns
 * answers null when the translator does not want it opened.
 */
export function setUpOpenChoice(
  root: ParentNode,
): (file: string, items: OpenItem[], versions: string[]) => Promise<OpenAnswer | null> {
  const dialog = find<HTMLDialogElement>(root, '#open-choice');
  const title = find(dialog, '#open-choice-title');
  const itemLabel = find(dialog, '#open-choice-item-label');
  const item = find<HTMLSelectElement>(dialog, '#open-choice-item');
  const versionLabel = find(dialog, '#open-choice-version-label');
  const version = find<HTMLSelectElement>(dialog, '#open-choice-version');
  const hint = find(dialog, '#open-choice-hint');
  let asked: OpenItem[] = [];
  let answer: ((chosen: OpenAnswer | null) => void) | null = null;

  const settle = (chosen: OpenAnswer | null) => {
    answer?.(chosen);
    answer = null;
  };

  const showItem = () => {
    const chosen = asked[item.selectedIndex];
    const unsure = chosen !== undefined && (chosen.version === null || !chosen.isVersionCertain);
    if (chosen?.version != null && [...version.options].some((option) => option.value === chosen.version)) {
      version.value = chosen.version;
    } else {
      version.selectedIndex = 0;
    }
    // Kept in place, so that nothing moves from one translation to another.
    versionLabel.style.visibility = 'hidden';
    hint.style.visibility = 'hidden';
    if (unsure) {
      versionLabel.style.visibility = 'visible';
      hint.style.visibility = 'visible';
    }
  };
  item.addEventListener('change', showItem);
  onAnswered(dialog, (value) => {
    let chosen: OpenAnswer | null = null;
    if (value === 'open') {
      chosen = { index: item.selectedIndex, version: version.value };
    }
    settle(chosen);
  });

  return (file, items, versions) => {
    // A newer question answers the older one.
    settle(null);
    asked = items;
    title.textContent = `Open ${file}`;
    item.replaceChildren(
      ...items.map((each) => {
        let words = each.name;
        if (each.version !== null && each.isVersionCertain) {
          words = `${each.name} (Aurora ${each.version})`;
        }
        return new Option(words);
      }),
    );
    itemLabel.hidden = items.length === 1;
    // A version the file states is offered even when the page does not know it.
    const stated = items.map((each) => each.version).filter((each): each is string => each !== null);
    const known = [...versions, ...stated.filter((each) => !versions.includes(each))];
    version.replaceChildren(...[...new Set(known)].map((each) => new Option(each)));
    showItem();
    if (!dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    }
    return new Promise((resolve) => {
      answer = resolve;
    });
  };
}
