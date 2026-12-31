import { errorMessage } from '../errorMessage';
import { find } from '../find';
import { readEnglish } from '../loadDocument';
import type { PageDocument } from '../pageDocument';
import { countFinished, percentDone } from '../percentDone';
import { workName } from '../saving/workKeeper';
import { isOlder } from '../versions';
import type { ExistingSearch } from './existingSearch';
import { explainUpgrade } from './explainUpgrade';
import { findExisting } from './findExisting';
import { upgradedDocument } from './upgradedDocument';
import { setUpUpgradeDialog } from './upgradeDialog';
import type { UpgradeParts } from './upgradeParts';
import type { UpgradeQuestion } from './upgradeQuestion';
import type { UpgradeResult } from './upgradeResult';

/**
 * Connects the upgrade of a translation to the newest version, and returns how to upgrade one that
 * `load` gets.
 */
export function setUpUpgrade(root: ParentNode, parts: UpgradeParts) {
  const { context, store, site, saving, latest } = parts;
  const { core } = context;
  const ask = setUpUpgradeDialog(root);
  const tell = (message: string) => {
    const failed = false;
    parts.report(message, failed);
  };

  const questionFor = (
    old: PageDocument,
    version: string,
    english: [string, string][],
    copy: UpgradeResult,
    { found: existing, failure }: ExistingSearch,
  ): UpgradeQuestion => {
    const explain = (made: UpgradeResult, filling: boolean) =>
      explainUpgrade(made.summary, filling, countFinished(core, made.document), version);
    const oldVersion = old.source.details.version;
    const question: UpgradeQuestion = {
      title: `Upgrade to Aurora ${version}`,
      intro:
        `${workName(old)} was made for Aurora ${oldVersion}. The upgrade uses what still fits for Aurora ${version}. ` +
        `The one for ${oldVersion} stays as it is.`,
      copy: explain(copy, false),
      leftOut: copy.leftOut,
      whyLeftOut: `Aurora ${version} does not have them, so they are left out:`,
      existing: null,
      warning: '',
    };
    if (failure !== '') {
      question.warning = `${failure} If you already have one for ${version}, this makes another one beside it.`;
    }
    if (existing !== null) {
      const filled = upgradedDocument(core, old, english, version, existing.document);
      const done = percentDone(core, existing.document);
      question.existing = { words: `${existing.words}, ${done}% finished.`, explanation: explain(filled, true) };
    }
    return question;
  };

  const upgrade = async (name: string, load: () => Promise<PageDocument>): Promise<void> => {
    tell(`Preparing the upgrade of ${name}...`);
    try {
      const old = await load();
      const version = latest();
      if (!isOlder(old.source.details.version, version)) {
        tell(`${name} is already for Aurora ${version}.`);
        return;
      }
      const english = await readEnglish(context, name, version);
      // What is waiting to be written counts too.
      await saving.keeper.flush();
      const search = await findExisting(context, site, saving.works, old, version);
      const existing = search.found;
      const copy = upgradedDocument(core, old, english, version, undefined);
      copy.document = await parts.withFlag(copy.document);
      const question = questionFor(old, version, english, copy, search);
      tell('');
      const how = await ask(question);
      if (how === null) {
        tell('Nothing was upgraded.');
        return;
      }
      const options = { keepsOld: true };
      if (how === 'copy' || existing === null) {
        await parts.open(copy.document.fileName, async () => copy.document, options);
        return;
      }
      const fill = (document: PageDocument) => upgradedDocument(core, old, english, version, document).document;
      if (existing.kept === null) {
        await parts.open(name, async () => fill(existing.document), options);
        return;
      }
      await saving.openKept(existing.kept, existing.document.fileName, fill, options);
    } catch (error) {
      console.error(error);
      const failed = true;
      parts.report(errorMessage(error), failed);
    }
  };

  // The one that is open, from the menu.
  const openButton = find<HTMLButtonElement>(root, '#upgrade-button');
  const upgradeOpen = () => {
    const document = store.document;
    if (document !== null) {
      void upgrade(workName(document), async () => document);
    }
  };
  openButton.addEventListener('click', upgradeOpen);
  store.subscribe(() => {
    const version = store.document?.source.details.version;
    const newest = latest();
    const older = version !== undefined && isOlder(version, newest);
    find(root, '#upgrade-section').hidden = !older;
    openButton.textContent = `Upgrade to Aurora ${newest}`;
  });

  return { upgrade, upgradeOpen };
}
