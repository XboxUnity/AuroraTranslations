import { ConfirmDialog } from './confirmDialog';
import type { Core } from './core/core';
import { closeOutside } from './closeOutside';
import { setUpDetailsForm } from './detailsForm';
import { setUpDownloads } from './downloads';
import { EditorSlot } from './editorSlot';
import { errorMessage } from './errorMessage';
import { fetchEnglish } from './fetchEnglish';
import { find } from './find';
import { FlagChoices } from './flagChoices';
import { flagFromSaved } from './flagImage';
import { setUpFlagPicker } from './flagPicker';
import { setUpFlagPreview } from './flagPreview';
import { layout } from './layout';
import { Menu } from './menu';
import type { LoadContext } from './loadContext';
import type { PageDocument } from './pageDocument';
import { mountEditor } from './mountEditor';
import { PageStore } from './pageStore';
import { Screens } from './screens';
import { setUpOpening } from './opening';
import { setUpProblemsPanel } from './problemsPanel';
import { PublishedSite } from './published/publishedSite';
import { keepShared } from './published/keepShared';
import { setUpNewerCheck } from './published/setUpNewerCheck';
import { setUpPublished } from './published/setUpPublished';
import { setUpPublishedMatch } from './published/setUpPublishedMatch';
import { setUpSharing } from './share/setUpSharing';
import { setUpPublishedNote } from './published/setUpPublishedNote';
import { setUpSaving } from './saving/setUpSaving';
import { summarize } from './saving/summarize';
import { setUpThemeSwitch } from './themeSwitch';
import { setUpHelp } from './help';
import { Suggestions } from './suggestions/suggestions';
import { SuggestionSettings } from './suggestions/suggestionSettings';
import { setUpSuggestionOrder } from './suggestions/setUpSuggestionOrder';
import { Notices } from './notices';
import { TopBar } from './topBar';
import { setUpUnsavedNotice } from './unsavedNotice';
import { setUpLanguageChoice } from './languageChoice';
import { setUpPaneDivider } from './paneDivider';
import { downloadFile } from './downloadFile';
import { sourceZip } from './sourceZip';
import { PageTitle } from './pageTitle';
import { Toast } from './toast';
import type { MessageAction } from './messageAction';
import { fileBaseName } from './fileBaseName';
import { flagFinder } from './findFlag';
import { complete } from './loadDocument';
import type { OpenContext } from './openContext';
import { setUpOpenChoice } from './openChoiceDialog';
import { setUpOpenedNotice } from './openedNotice';
import { setUpUpgrade } from './upgrading/setUpUpgrade';
import { BUILT_VERSIONS, latestFirst, latestVersion } from './versions';
import { IndexedDbWorkStore } from './saving/indexedDbWorkStore';

/** How the check begins what it says about the flag. */
const FLAG_PROBLEM = 'flag.png';

/** Builds the page inside `root`. */
export function startApp(root: HTMLElement, core: Core): void {
  root.innerHTML = layout;
  // So that the keys that scroll work from the start: each screen scrolls in a box of its own.
  find(root, '#start').focus({ preventScroll: true });
  const store = new PageStore();
  const loading: LoadContext = { core, fetchEnglish, readFlag: flagFromSaved };
  const site = new PublishedSite();
  const latest = () => latestVersion(site.versions);
  const context: OpenContext = {
    ...loading,
    versions: () => [...new Set([latest(), ...latestFirst([...BUILT_VERSIONS, ...site.versions])])],
    choose: setUpOpenChoice(root),
    findFlag: flagFinder(loading, site, new IndexedDbWorkStore()),
  };

  const toast = new Toast(root);
  const report = (message: string, failed: boolean, action?: MessageAction) => {
    toast.show(message, failed, action);
    // What is behind an open panel cannot be read, so the panel says it too.
    for (const copy of root.querySelectorAll('dialog[open] [data-status]')) {
      copy.textContent = message;
    }
  };
  const reportFailure = (message: string) => {
    const failed = true;
    report(message, failed);
  };
  const reportProgress = (message: string) => {
    const failed = false;
    report(message, failed);
  };
  const unexpected = (error: unknown) => {
    console.error(error);
    reportFailure(`Something went wrong: ${errorMessage(error)}`);
  };
  window.addEventListener('error', (event) => unexpected(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => unexpected(event.reason));

  // Counts the opened translations, so that nothing slow is put on the wrong one.
  let openedCount = 0;
  const flagChoices = new FlagChoices();
  const confirmDialog = new ConfirmDialog(find<HTMLDialogElement>(root, '#confirm'));
  const workspace = find(root, '#workspace');
  const storageWarning = find(root, '#storage-warning');
  const kept = find(root, '#kept');
  const notices = new Notices(root);
  const topBar = new TopBar(root, store);
  const pageTitle = new PageTitle(store);
  setUpUnsavedNotice(root, store, notices);
  const saving = setUpSaving(root, store, confirmDialog, report, {
    summarize: (work) => summarize(core, work),
    showOpen: () => screens.translating(),
    downloadOpen: () => find(root, '#download-zip').click(),
    download: ({ folder, source }) =>
      downloadFile(`${fileBaseName(folder, source.details.code)}.zip`, () => sourceZip(core, source), report),
    latest,
    upgrade: (name, load) => void upgrading.upgrade(name, load),
    changed: (state) => {
      notices.set('storage', state.failure !== null);
      if (state.failure !== null) {
        storageWarning.textContent =
          `Your work is not being kept in this browser: ${state.failure}. You can go on working. ` +
          'Export the source files before you close the page.';
      }
      kept.hidden = state.keptAt === null || state.failure !== null;
      if (state.keptAt !== null) {
        kept.textContent = `, kept in this browser at ${new Date(state.keptAt).toLocaleTimeString()}`;
      }
      notices.set('other-tab', state.alsoElsewhere);
      screens.idChanged();
    },
    leaving: () => {
      for (const dialog of root.querySelectorAll<HTMLDialogElement>('dialog[open]')) {
        dialog.close('');
      }
    },
    listed: (summaries) => topBar.list(summaries, saving.keeper.id, saving.resume),
  });
  const screens: Screens = new Screens({
    start: find(root, '#start'),
    workspace,
    openId: () => saving.keeper.id,
    hasDocument: () => store.document !== null,
    shown: (translating) => {
      pageTitle.shown(translating);
      if (!translating) {
        void saving.refresh();
      }
    },
  });
  find(root, '#back-button').addEventListener('click', () => screens.start());
  const lookUpPublished = setUpPublishedMatch(store, site, saving.keeper, report);
  let asked = false;
  const openDocument = setUpOpening(root, {
    asked: () => {
      asked = true;
    },
    context,
    store,
    confirmDialog,
    flagChoices,
    keeper: saving.keeper,
    openedCount: () => openedCount,
    report,
    partsAdded: lookUpPublished,
  });
  saving.connect(openDocument);
  const upgrading = setUpUpgrade(root, {
    context,
    store,
    site,
    saving,
    open: openDocument,
    withFlag: async (document) => {
      if (core.isUsableFlag(document.source.flag)) {
        return document;
      }
      return complete(context, document);
    },
    latest,
    report,
  });
  const publishedParts = {
    context,
    site,
    open: openDocument,
    upgrade: (name: string, load: () => Promise<PageDocument>) => void upgrading.upgrade(name, load),
  };
  setUpPublished(root, publishedParts);
  const mayShare = setUpNewerCheck(root, store, publishedParts, report, notices);

  setUpThemeSwitch(root, reportFailure);
  for (const [button, menu] of [
    ['#start-theme-button', '#start-theme-menu'],
    ['#start-help-button', '#start-help-menu'],
    ['#switch-button', '#switch-menu'],
    ['#help-button', '#help-menu'],
    ['#export-button', '#export-menu'],
  ] as const) {
    new Menu(find<HTMLButtonElement>(root, button), find(root, menu));
  }
  // Going to a problem can show them too, so the menu asks the editor each time it opens.
  new Menu(find<HTMLButtonElement>(root, '#more-button'), find(root, '#more-menu'), () => {
    const { editor } = editorSlot;
    find(root, '#other-values').setAttribute('aria-pressed', String(editor?.showsOtherValues ?? false));
    find(root, '#empty-texts').setAttribute('aria-pressed', String(editor?.showsEmptyTexts ?? false));
  });
  setUpHelp(root);
  setUpPaneDivider(workspace, find(root, '#pane-divider'), reportFailure);
  const generalProblems = find(root, '#general-problems');
  new ResizeObserver(() => {
    workspace.style.setProperty('--general-height', `${generalProblems.offsetHeight}px`);
  }).observe(generalProblems);
  find(root, '#switch-other').addEventListener('click', () => screens.start());
  const detailsPanel = find<HTMLDialogElement>(root, '#details-panel');
  closeOutside(detailsPanel);
  const openDetails = () => {
    find(detailsPanel, '[data-status]').textContent = '';
    detailsPanel.showModal();
  };
  find(root, '#details-button').addEventListener('click', openDetails);
  find(root, '#reset-text-size').addEventListener('click', () => editorSlot.editor?.resetTextSize());
  find(root, '#english-file').addEventListener('click', () => editorSlot.editor?.englishFromFile());
  find(root, '#english-published').addEventListener('click', () => editorSlot.editor?.englishFromPublished());
  find(root, '#other-values').addEventListener('click', () => editorSlot.editor?.toggleOtherValues());
  find(root, '#empty-texts').addEventListener('click', () => editorSlot.editor?.toggleEmptyTexts());
  const settings = new SuggestionSettings(reportFailure);
  const suggestions = new Suggestions({
    store,
    works: saving.works,
    openId: () => saving.keeper.id,
    context,
    site,
    settings,
  });
  setUpSuggestionOrder(root, settings, () => suggestions.changed());
  setUpDetailsForm(find<HTMLFormElement>(root, '#details'), store);
  setUpLanguageChoice(find<HTMLSelectElement>(root, '#details select[name="code"]'), store);
  setUpFlagPreview(root, store);
  const editorElement = find(root, '#editor');
  const mayExport = setUpProblemsPanel(root, core, store, {
    showProblems: (problems) => editorSlot.showProblems(problems),
    goTo: (name) => editorSlot.goTo(name),
    // A problem that is not about a text is one of the flag or of the details.
    openGeneral: (problem) => {
      openDetails();
      if (problem.message.startsWith(FLAG_PROBLEM)) {
        find(detailsPanel, '#flag-search').focus();
      }
    },
    explain: (reason) => {
      reportFailure(reason);
      find(root, '[data-filter="problems"]').click();
    },
    askDetails: (reason) => {
      openDetails();
      reportFailure(reason);
    },
  });
  setUpDownloads(root, core, store, report, mayExport);
  setUpSharing(root, core, store, mayShare, (shared, opening) => keepShared(core, store, shared, opening));
  setUpPublishedNote(root, store);
  setUpOpenedNotice(root, store, notices, latest, {
    upgrade: upgrading.upgradeOpen,
    details: () => {
      screens.translating();
      openDetails();
    },
  });

  setUpFlagPicker(
    root,
    (png) => {
      const stillNewest = flagChoices.start();
      const askedFor = openedCount;
      const wanted = () => stillNewest() && askedFor === openedCount;
      png.then(
        (flag) => {
          if (wanted()) {
            store.setFlag(flag);
            reportProgress('The flag is chosen.');
          }
        },
        (error: unknown) => {
          console.error(error);
          if (wanted()) {
            reportFailure(errorMessage(error));
          }
        },
      );
    },
    reportFailure,
  );

  store.subscribe((replaced) => {
    const document = store.document;
    workspace.dataset.unsaved = String(store.unsaved);
    if (!replaced) {
      return;
    }
    openedCount += 1;
    if (document === null) {
      screens.start();
      return;
    }
    workspace.dataset.pane = 'list';
    detailsPanel.close();
    // Once the editor is in place, the translation that was opened is shown.
    queueMicrotask(() => {
      screens.translating();
      void saving.refresh();
    });
  });
  // After the workspace is shown, so that the editor can measure itself.
  const editorSlot = new EditorSlot(editorElement, store, mountEditor, {
    typedForm: (name, text, english) => core.typedForm(name, text, english),
    readEnglish: (file, xml) => core.readStrings(file, xml),
    publishedEnglish: async (version) => core.readStrings(`${version}/EN-US.xml`, await fetchEnglish(version)),
    suggestions,
    textStates: (english, strings, marked, usual) => core.textStates(english, strings, marked, usual),
    save: () => void saving.saveNow(),
    report: reportProgress,
    progress: (translated, texts) => topBar.progress(translated, texts),
  });
  // After the editor, whose finished marks are then in what is kept.
  saving.keeper.watch();
  if (screens.remembered !== null) {
    // A reload returns to it, unless another one was asked for while the list was read.
    void saving.resumeKept(screens.remembered, () => !asked);
  }

  // Closing the page is the one place where only the browser can ask.
  window.addEventListener('beforeunload', (event) => {
    if (saving.keeper.atRisk) {
      event.preventDefault();
      // What can still be written is written while the question is open.
      void saving.keeper.flush();
    }
  });
}
