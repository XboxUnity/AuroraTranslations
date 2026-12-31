import type { ConfirmDialog } from '../confirmDialog';
import { find } from '../find';
import type { OpenOptions } from '../openOptions';
import type { PageDocument } from '../pageDocument';
import type { PageStore } from '../pageStore';
import { IndexedDbWorkStore } from './indexedDbWorkStore';
import { errorMessage } from '../errorMessage';
import { OpenElsewhereError } from '../openElsewhereError';
import { Handover } from './handover';
import type { KeeperState } from './keeperState';
import type { SavedSummary } from './savedSummary';
import type { SavedWork } from './savedWork';
import type { SavingHooks } from './savingHooks';
import { keptDocument } from './keptDocument';
import { losesWork } from './losesWork';
import { showSavedWork } from './savedWorkList';
import type { SavingParts } from './savingParts';
import { WorkKeeper, workName } from './workKeeper';
import { WorkLocks } from './workLocks';

const SAVE_MESSAGES = {
  saved: 'Saved in this browser.',
  kept: 'This translation is already saved in this browser.',
  nothing: 'Nothing has been changed yet, so nothing was saved in this browser.',
  failed: 'Not saved in this browser. See the warning at the top of the page.',
};

/** Connects keeping the work in the browser with the page. */
export function setUpSaving(
  root: ParentNode,
  store: PageStore,
  confirmDialog: ConfirmDialog,
  report: (message: string, failed: boolean) => void,
  hooks: SavingHooks,
): SavingParts {
  const works = new IndexedDbWorkStore();
  const locks = new WorkLocks();
  const section = find(root, '#saved');
  const list = find(root, '#saved-list');
  const tell = (message: string) => {
    const failed = false;
    report(message, failed);
  };
  let open: (name: string, load: () => Promise<PageDocument>, options?: OpenOptions) => Promise<void>;
  let listedState = '';

  const keeper = new WorkKeeper(
    store,
    works,
    locks,
    (state: KeeperState) => {
      hooks.changed(state);
      // The list changes with what is written and with what is open.
      const listState = JSON.stringify([keeper.id, state.keptAt]);
      if (listState !== listedState) {
        listedState = listState;
        void refresh();
      }
    },
    hooks.summarize,
  );

  /** The open translation as it would be kept now. */
  const openWork = (): SavedWork | null => {
    const document = store.document;
    const { id } = keeper;
    if (document === null || id === null) {
      return null;
    }
    return {
      id,
      name: workName(document),
      version: document.source.details.version,
      savedAt: 0,
      fileName: document.fileName,
      english: document.english,
      source: document.source,
      finished: document.finished ?? null,
      folder: store.folder,
      unsaved: store.unsaved,
    };
  };

  /** The open translation as a card, for when the browser does not hold it (yet). */
  const openSummary = (): SavedSummary | null => {
    const work = openWork();
    if (work === null) {
      return null;
    }
    const { id } = work;
    return { id, name: work.name, version: work.version, savedAt: 0, ...hooks.summarize(work) };
  };

  /**
   * Opens the kept translation `id` after claiming it, so that no other tab writes it. `change`
   * makes of it what is to be opened.
   */
  const openKept = async (
    id: string,
    name: string,
    change: (document: PageDocument) => PageDocument,
    options: OpenOptions = {},
  ): Promise<void> => {
    let claimed = false;
    try {
      await open(
        name,
        async () => {
          claimed = await locks.claim(id);
          if (!claimed) {
            throw new OpenElsewhereError(`${name} is already open in another tab.`, {
              label: 'Open it here instead',
              run: () => void takeOver(id, name, change, options),
            });
          }
          const work = await works.get(id);
          if (work === null) {
            await refresh();
            throw new Error(`${name} is no longer kept in this browser.`);
          }
          return change(keptDocument(work));
        },
        options,
      );
    } finally {
      if (claimed) {
        keeper.settle(id);
      }
    }
  };

  /** Opens it here after the tab that has it saved and closed it. */
  const takeOver = async (...wanted: Parameters<typeof openKept>): Promise<void> => {
    const [id, name] = wanted;
    tell(`Saving and closing ${name} in the other tab...`);
    try {
      await handover.ask(id);
    } catch (error) {
      console.error(error);
      const failed = true;
      report(errorMessage(error), failed);
      return;
    }
    await openKept(...wanted);
  };

  /** Saves and closes the open translation for another tab. Returns why it stays open here, or `null`. */
  const letGo = async (id: string): Promise<string | null> => {
    // What is typed while it is written is written too.
    do {
      await keeper.flush();
    } while (keeper.atRisk && !keeper.failed);
    const open = store.document;
    if (keeper.failed) {
      return 'The other tab cannot save its changes in this browser, so the translation stays open there.';
    }
    if (open !== null && keeper.id === id) {
      hooks.leaving();
      store.close();
      await keeper.forget();
      tell(`${workName(open)} is saved. It was closed here because you opened it in another tab.`);
    }
    return null;
  };
  const handover = new Handover((id) => id === keeper.id && store.document !== null, letGo);

  const resume = (summary: SavedSummary) => {
    if (summary.id === keeper.id && store.document !== null) {
      hooks.showOpen();
      return;
    }
    void openKept(summary.id, summary.name, (document) => document);
  };

  /** A kept translation, or the open one, as it is now. */
  const keptOne = async (summary: SavedSummary): Promise<PageDocument> => {
    if (summary.id === keeper.id && store.document !== null) {
      return store.document;
    }
    const work = await works.get(summary.id);
    if (work === null) {
      await refresh();
      throw new Error(`${summary.name} is no longer kept in this browser.`);
    }
    return keptDocument(work);
  };

  const download = async (summary: SavedSummary) => {
    if (summary.id === keeper.id && store.document !== null) {
      hooks.downloadOpen();
      return;
    }
    const work = await works.get(summary.id);
    if (work === null) {
      await refresh();
      throw new Error(`${summary.name} is no longer kept in this browser.`);
    }
    hooks.download(work);
  };

  const remove = async (summary: SavedSummary) => {
    let work: SavedWork | null;
    if (summary.id === keeper.id) {
      work = openWork();
    } else {
      work = await works.get(summary.id);
    }
    if (work !== null && losesWork(work)) {
      const confirmed = await confirmDialog.ask(
        `Delete "${summary.name}" (Aurora ${summary.version}) from this browser? It has changes that you have not exported, and this cannot be undone.`,
        'Delete it',
      );
      if (!confirmed) {
        return;
      }
    }
    if (summary.id === keeper.id) {
      // Deleting the open one closes it. Nothing of it is written after this.
      store.close();
      await keeper.forget();
    }
    // The claim may take a moment, while a tab that had it open is closing.
    tell(`Deleting ${summary.name}...`);
    if (!(await locks.claim(summary.id))) {
      tell(`${summary.name} is open in another tab, so it was not deleted.`);
      return;
    }
    try {
      // It may have been opened here while the claim waited.
      if (summary.id === keeper.id) {
        tell(`${summary.name} is open, so it was not deleted.`);
        return;
      }
      await works.remove(summary.id);
      tell(`${summary.name} is deleted.`);
    } finally {
      keeper.settle(summary.id);
    }
    await refresh();
  };

  const failed = (error: unknown) => keeper.reportFailure(error);

  // Listings are numbered so that a slow one never replaces a newer one.
  let listCount = 0;
  let shownList = '';
  let listedSummaries: SavedSummary[] = [];
  async function refresh(): Promise<void> {
    listCount += 1;
    const own = listCount;
    try {
      const summaries = await works.list();
      // Buttons are only made anew when something differs: a click that gives the window the focus,
      // which lists again, would otherwise land on a button that is gone.
      const open = openSummary();
      if (open !== null && !summaries.some((summary) => summary.id === open.id)) {
        summaries.unshift(open);
      }
      listedSummaries = summaries;
      hooks.listed(summaries);
      const shown = JSON.stringify([summaries, keeper.id]);
      if (own !== listCount || shown === shownList) {
        return;
      }
      shownList = shown;
      showSavedWork(list, summaries, keeper.id, hooks.latest(), {
        resume,
        upgrade: (summary) => hooks.upgrade(summary.name, () => keptOne(summary)),
        download: (summary) => void download(summary).catch(failed),
        remove: (summary) => void remove(summary).catch(failed),
      });
      section.hidden = summaries.length === 0;
    } catch (error) {
      failed(error);
    }
  }

  // Other tabs may have changed the list.
  window.addEventListener('focus', () => void refresh());
  void refresh();
  if (!locks.supported) {
    tell('This browser cannot tell whether a translation is open in another tab, so use one tab only.');
  }

  return {
    keeper,
    works,
    refresh,
    resume: (id) => {
      const summary = listedSummaries.find((one) => one.id === id);
      if (summary !== undefined) {
        resume(summary);
      }
    },
    resumeKept: async (id, stillWanted) => {
      try {
        const summary = (await works.list()).find((one) => one.id === id);
        if (summary !== undefined && stillWanted()) {
          resume(summary);
        }
      } catch (error) {
        failed(error);
      }
    },
    openKept,
    connect: (openDocument) => {
      open = openDocument;
    },
    saveNow: async () => {
      const outcome = await keeper.saveNow();
      const failed = outcome === 'failed';
      report(SAVE_MESSAGES[outcome], failed);
    },
  };
}
