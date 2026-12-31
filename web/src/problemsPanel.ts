import { CheckPacer } from './checkPacer';
import type { Core } from './core/core';
import type { Problem } from './core/problem';
import { errorMessage } from './errorMessage';
import type { PageDocument } from './pageDocument';
import { sharingWaits } from './share/sharingWaits';
import { hasPacks } from './versions';
import { find } from './find';
import { groupProblems } from './groupProblems';
import type { PageStore } from './pageStore';
import type { ProblemTarget } from './problemTarget';
import { problemSummary, showProblems } from './problemList';

const PACK_BLOCKED = 'Fix the errors to export the language pack.';

/**
 * Checks the translation after every change. Returns whether a pack may be made of it, which says
 * why not and shows the first text to correct.
 */
export function setUpProblemsPanel(root: ParentNode, core: Core, store: PageStore, target: ProblemTarget): () => boolean {
  const count = find(root, '#problem-count');
  const container = find(root, '#problems');
  const packButtons = ['#download-pack', '#download-table'].map((id) => find<HTMLButtonElement>(root, id));
  const hint = find(root, '#pack-hint');
  const shareButton = find<HTMLButtonElement>(root, '#share-button');
  const shareHint = find(root, '#share-hint');
  let shown = '';
  // Whether what holds sharing back is put right in the details.
  let shareInDetails = false;

  /** `blocked` says why neither the pack can be made nor the translation shared, or is empty. */
  const show = (summary: string, blocked: string, blockedShare: string) => {
    // Only a changed text is written, so it is not announced again for every key press.
    if (count.textContent !== summary) {
      count.textContent = summary;
    }
    // Not disabled, so that pressing it can say why it does not work and show where.
    for (const button of packButtons) {
      button.setAttribute('aria-disabled', String(blocked !== ''));
    }
    hint.textContent = blocked;
    // Not disabled, so that pressing it can say why it does not work.
    shareButton.setAttribute('aria-disabled', String(blockedShare !== ''));
    shareHint.textContent = blockedShare;
  };

  const packErrors = ({ source, english }: PageDocument) =>
    core.checkPack(source, english, store.folder).filter((problem) => problem.severity === 'error');

  const mayExport = (): boolean => {
    const document = store.document;
    if (document === null) {
      return false;
    }
    let first: Problem | undefined;
    try {
      first = packErrors(document)[0];
    } catch (error) {
      console.error(error);
      target.explain(`The translation could not be checked: ${errorMessage(error)}`);
      return false;
    }
    if (first === undefined) {
      return true;
    }
    const problem = first;
    target.explain(PACK_BLOCKED);
    // After the menu has closed, which gives the focus back to its button.
    window.setTimeout(() => {
      if (problem.text === null) {
        target.openGeneral(problem);
      } else {
        target.goTo(problem.text);
      }
    });
    return false;
  };

  const check = () => {
    const document = store.document;
    if (document === null) {
      return;
    }
    try {
      // Aurora 0.1 and 0.2 need no more than the file does, so only that is listed for them.
      const { details } = document.source;
      const isFileOnly = !hasPacks(details.version);
      const forSharing = core.check(document.source, document.english, store.folder);
      let problems = forSharing;
      if (isFileOnly) {
        problems = core.checkPack(document.source, document.english, store.folder);
      }
      const grouped = groupProblems(problems, new Set(document.source.strings.map(([name]) => name)));
      const signature = JSON.stringify(grouped);
      if (signature !== shown) {
        showProblems(container, grouped, (problem) => {
          if (problem.text === null) {
            target.openGeneral(problem);
          } else {
            target.goTo(problem.text);
          }
        });
        shown = signature;
      }
      target.showProblems(problems);
      let blocked = '';
      let blockedShare = '';
      shareInDetails = false;
      if (grouped.errors > 0) {
        blockedShare = 'Fix the errors under Problems to share it.';
        // A pack for one's own console is held back by less than sharing is.
        if (packErrors(document).length > 0) {
          blocked = PACK_BLOCKED;
        }
      }
      if (isFileOnly) {
        const errors = forSharing.filter((problem) => problem.severity === 'error');
        const wait = sharingWaits(details, store.folder, grouped.errors, errors);
        blockedShare = wait.reason;
        shareInDetails = wait.inDetails;
      }
      show(problemSummary(grouped), blocked, blockedShare);
    } catch (error) {
      console.error(error);
      container.replaceChildren();
      target.showProblems([]);
      shown = '';
      show(
        `The translation could not be checked: ${errorMessage(error)}`,
        'The language pack can only be exported after a successful check.',
        'The translation can only be shared after a successful check.',
      );
    }
  };

  const pacer = new CheckPacer(check);
  store.subscribe((replaced) => pacer.request(!replaced));
  // A waiting check runs when the translator leaves a field, and before a pack is made or shared:
  // nothing may be built on an earlier result. The listener is on the button's parent to come first.
  shareButton.ownerDocument.addEventListener('focusout', () => pacer.flush());
  shareButton.parentElement?.addEventListener(
    'click',
    (event) => {
      if (event.target === shareButton) {
        pacer.flush();
        if (shareButton.getAttribute('aria-disabled') === 'true') {
          event.stopPropagation();
          if (shareInDetails) {
            target.askDetails(shareHint.textContent);
          } else {
            target.explain(shareHint.textContent);
          }
        }
      }
    },
    { capture: true },
  );
  return mayExport;
}
