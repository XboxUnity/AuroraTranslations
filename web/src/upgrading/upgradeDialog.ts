import { find } from '../find';
import { onAnswered } from '../onAnswered';
import { showLeftOut } from './showLeftOut';
import type { UpgradeQuestion } from './upgradeQuestion';

/**
 * Shows what an upgrade will do and asks whether to make it. The function it returns answers how,
 * or null when nothing is to be made.
 */
export function setUpUpgradeDialog(root: ParentNode): (question: UpgradeQuestion) => Promise<'fill' | 'copy' | null> {
  const dialog = find<HTMLDialogElement>(root, '#upgrade');
  const title = find(dialog, '#upgrade-title');
  const intro = find(dialog, '#upgrade-intro');
  const warning = find(dialog, '#upgrade-warning');
  const existing = find(dialog, '#upgrade-existing');
  const existingName = find(dialog, '#upgrade-existing-name');
  const used = find(dialog, '#upgrade-used');
  const whyUsed = find(dialog, '#upgrade-why-used');
  const left = find(dialog, '#upgrade-left');
  const whyLeft = find(dialog, '#upgrade-why-left');
  const result = find(dialog, '#upgrade-result');
  const leftOut = find<HTMLDetailsElement>(dialog, '#upgrade-left-out');
  const fill = find<HTMLInputElement>(dialog, 'input[value="fill"]');
  const copy = find<HTMLInputElement>(dialog, 'input[value="copy"]');
  let asked: UpgradeQuestion | null = null;
  let answer: ((how: 'fill' | 'copy' | null) => void) | null = null;

  const settle = (how: 'fill' | 'copy' | null) => {
    answer?.(how);
    answer = null;
  };

  const show = () => {
    if (asked === null) {
      return;
    }
    let explanation = asked.copy;
    if (asked.existing !== null && fill.checked) {
      explanation = asked.existing.explanation;
    }
    used.textContent = explanation.used;
    whyUsed.textContent = explanation.whyUsed;
    left.textContent = explanation.left;
    result.textContent = explanation.result;
    whyLeft.replaceChildren(
      ...explanation.whyLeft.map((words) => {
        const item = document.createElement('li');
        item.textContent = words;
        return item;
      }),
    );
  };
  fill.addEventListener('change', show);
  copy.addEventListener('change', show);
  onAnswered(dialog, (value) => {
    let how: 'fill' | 'copy' | null = null;
    if (value === 'upgrade') {
      how = 'copy';
      if (asked?.existing != null && fill.checked) {
        how = 'fill';
      }
    }
    settle(how);
  });

  return (question) => {
    settle(null);
    asked = question;
    title.textContent = question.title;
    intro.textContent = question.intro;
    warning.textContent = question.warning;
    warning.hidden = question.warning === '';
    existing.hidden = question.existing === null;
    existingName.textContent = question.existing?.words ?? '';
    fill.checked = true;
    showLeftOut(leftOut, question.leftOut, question.whyLeftOut);
    show();
    if (!dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    }
    return new Promise((resolve) => {
      answer = resolve;
    });
  };
}
