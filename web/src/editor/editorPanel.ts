import type { Problem } from '../core/problem';
import type { EditorContext } from '../editorContext';
import type { EditorHandle } from '../editorHandle';
import { find } from '../find';
import './editor.css';
import type { ActionHost } from './actionHost';
import { editorLayout } from './editorLayout';
import type { EditorRow } from './editorRow';
import { EditorSession } from './editorSession';
import type { EditorView } from './editorView';
import type { Filter } from './filter';
import { fillRow } from './fillRow';
import { fillSameEnglish } from './fillSameEnglish';
import { askInDialog } from './askInDialog';
import { confirmButton, countedTexts, paragraph } from './dialogParts';
import { finishSelected } from './finishSelected';
import { closeFirstTimeHint, firstTimeHintClosed } from './firstTimeHint';
import { fromTextBox, toTextBox } from './lineBreaks';
import { loadNewerEnglish } from './loadNewerEnglish';
import { formatPointSize, isPointSize, LARGEST_POINT_SIZE, parsePointSize, pointSizes, readableName, SMALLEST_POINT_SIZE, steppedSize } from './pointSize';
import { PROBLEM_KINDS } from './problemKinds';
import { ReplaceBar } from './replaceBar';
import { resetSelected } from './resetSelected';
import { RowList } from './rowList';
import { Selection } from './selection';
import type { Texts } from './texts';
import { OtherTranslationPanel } from '../suggestions/otherTranslationPanel';
import { directionOf } from '../textDirection';
import { showEnglish, TextHelpPanel } from './textHelpPanel';
import { changedTextSize, DEFAULT_SIZE, rememberedTextSize } from './textSize';
import { TranslationCount } from './translationCount';
import { UpgradeSuggestionPanel } from './upgradeSuggestionPanel';
import { CREDIT_TEXT } from './creditTextName';
import { isEmptyRow } from './editorModel';
import { showName } from './showName';

const grouped = (count: number) => count.toLocaleString('en-US');

/** English next to the translation: the list, its filters and the text box. */
export class EditorPanel implements EditorHandle {
  #root: HTMLElement;
  #context: EditorContext;
  #session: EditorSession;
  #count: TranslationCount;
  #list: RowList;
  #selection = new Selection();
  #view: EditorView;
  /** The names in the list. Kept while texts are typed, so that no row moves under the translator. */
  #order: string[] = [];
  #problems = new Map<string, Problem[]>();
  /** The text the box was filled with, which stays byte for byte while nothing is typed. */
  #boxOriginal = '';
  #boxName: string | null = null;
  #textSize: number;
  #textHelp: TextHelpPanel;
  #direction: 'rtl' | 'auto' = 'auto';
  #language = '';
  #filter: Filter = 'all';
  /** The problems that are not about one text. */
  #generalProblems = 0;
  #replaceBar: ReplaceBar;
  /** The text that was chosen when find and replace was opened. */
  #beforeReplace: string | null = null;
  #other: OtherTranslationPanel;
  #before: UpgradeSuggestionPanel;
  /** The size that goes with a text, and the text a size goes with. */
  #sizes: { sizeOf: Map<string, string>; textOf: Map<string, string> } = { sizeOf: new Map(), textOf: new Map() };
  #listeners = new AbortController();

  /** What the actions on several rows work with. */
  #host: ActionHost;

  constructor(element: HTMLElement, context: EditorContext) {
    this.#root = element;
    this.#context = context;
    element.innerHTML = editorLayout;
    this.#session = new EditorSession({
      countedNames: (english) =>
        new Set(
          context
            .textStates(english, [], [], [])
            .filter((state) => state.counted)
            .map((state) => state.name),
        ),
      english: context.english,
      texts: context.source.strings,
      finished: context.finished,
      sameAsEnglish: context.source.details.sameAsEnglish,
    });
    this.#count = new TranslationCount(context.textStates, () => this.#session);
    this.#count.countAll();
    const showHidden = false;
    const showEmpty = false;
    const descending = false;
    this.#view = { section: null, search: '', only: null, showHidden, showEmpty, sortBy: 'file', descending };
    this.#list = new RowList({
      list: this.#part('list'),
      spacer: this.#part('spacer'),
      rows: this.#part('rows'),
      active: () => this.#selection.active,
      draw: (row, name) => this.#drawRow(row, name),
    });
    const gone = this.#listeners.signal;
    this.#host = {
      element,
      session: () => this.#session,
      gone: () => gone.aborted,
      report: context.report,
      changed: (names) => this.#afterMarking(names),
      listed: () => this.#order,
      listAnew: () => this.#refresh(),
    };
    this.#textSize = rememberedTextSize(this.#report);
    this.#list.setTextSize(this.#textSize);
    this.#textHelp = new TextHelpPanel(this.#part('text-help'), this.#part<HTMLTextAreaElement>('text'));
    this.#replaceBar = new ReplaceBar(element, this.#host, () => this.#afterReplace());
    this.#other = new OtherTranslationPanel(this.#part('other'), context.suggestions, (text) => this.#take(text));
    this.#before = new UpgradeSuggestionPanel(
      this.#part('before'),
      context.upgradeSuggestions,
      () => this.#direction,
      (text) => this.#take(text),
    );
    this.#findSizes();
    this.#setUpControls();
    this.#setUpList();
    this.#setUpText();
    this.#showSections();
    this.#refresh();
    this.#reportFinished();
    if (context.showToDo) {
      this.#choose('todo');
    }
  }

  marksAdded(names: string[]): void {
    this.#session.addMarks(names);
    this.#count.count(names);
    this.#reportFinished();
    this.#showSections();
    this.#draw();
  }

  setDirection(direction: 'rtl' | 'auto'): void {
    if (direction === this.#direction) {
      return;
    }
    this.#direction = direction;
    this.#directBox();
    this.#list.draw();
  }

  textsChanged(changes: Texts): void {
    this.#session.changeOutside(changes);
    this.#count.countAll();
    this.#reportFinished();
    this.#showSections();
    this.#draw();
  }

  showProblems(problems: Problem[]): void {
    this.#problems.clear();
    this.#generalProblems = 0;
    for (const problem of problems) {
      if (problem.text === null) {
        this.#generalProblems += 1;
      } else {
        // A size has no row of its own when its text does.
        const name = this.#sizes.textOf.get(problem.text) ?? problem.text;
        this.#problems.set(name, [...(this.#problems.get(name) ?? []), problem]);
      }
    }
    this.#list.draw();
    this.#showCounts();
    this.#showRowProblems();
  }

  setLanguage(language: string): void {
    if (language === this.#language) {
      return;
    }
    this.#language = language;
    const named = language || 'translation';
    this.#part('text-heading').textContent = language || 'Translation';
    let label = 'Translation';
    if (language !== '') {
      label = `Translation (${language})`;
    }
    this.#part('text-label').textContent = label;
    this.#part('find-label').textContent = `Find in the ${named}`;
    this.#showSameIn();
  }

  englishFromFile(): void {
    this.#part('english-input').click();
  }

  englishFromPublished(): void {
    void this.#loadEnglish('The published English', this.#context.publishedEnglish);
  }

  get showsOtherValues(): boolean {
    return this.#view.showHidden;
  }

  get showsEmptyTexts(): boolean {
    return this.#view.showEmpty;
  }

  toggleOtherValues(): void {
    this.#view.showHidden = !this.#view.showHidden;
    this.#showOtherRows();
  }

  toggleEmptyTexts(): void {
    this.#view.showEmpty = !this.#view.showEmpty;
    this.#showOtherRows();
  }

  #showOtherRows(): void {
    this.#showSections();
    // The filters are about what is shown, so theirs is made anew.
    this.#choose(this.#filter);
  }

  resetTextSize(): void {
    this.#resize(DEFAULT_SIZE - this.#textSize);
  }

  /** Shows the row, clearing whatever filter hides it. */
  goTo(wanted: string): void {
    const name = this.#sizes.textOf.get(wanted) ?? wanted;
    const row = this.#session.model.toTexts().some(([other]) => other === name);
    if (!row) {
      this.#report(`There is no row for the text "${name}".`);
      return;
    }
    if (!this.#order.includes(name)) {
      this.#replaceBar.hide();
      this.#view.section = null;
      this.#view.search = '';
      this.#view.only = null;
      this.#filter = 'all';
      const wantedRow = this.#session.model.row(name);
      if (isEmptyRow(wantedRow)) {
        this.#view.showEmpty = true;
      } else if (wantedRow.nothingToTranslate) {
        this.#view.showHidden = true;
      }
      this.#showSections();
      this.#showControls();
      this.#refresh();
    }
    this.#select(name);
    this.#showPane('text');
    this.#part('list').focus({ preventScroll: true });
  }

  destroy(): void {
    this.#other.destroy();
    this.#listeners.abort();
    this.#list.destroy();
    this.#root.replaceChildren();
  }

  #report = (message: string): void => {
    this.#context.report(message);
  };

  #part<T extends HTMLElement = HTMLElement>(name: string): T {
    return find<T>(this.#root, `[data-part="${name}"]`);
  }

  #button(action: string): HTMLButtonElement {
    return find<HTMLButtonElement>(this.#root, `[data-action="${action}"]`);
  }

  /** Lists the texts of one filter, as they are now: none leaves the list while it is typed in. */
  #choose(filter: Filter): void {
    this.#filter = filter;
    switch (filter) {
      case 'all':
        this.#view.only = null;
        break;
      case 'todo':
        this.#view.only = this.#namesOf(this.#listable().filter((row) => !this.#count.isDone(row)));
        break;
      case 'finished':
        this.#view.only = this.#namesOf(this.#listable().filter((row) => this.#count.isDone(row)));
        break;
      case 'problems':
        this.#view.only = new Set(this.#problems.keys());
        break;
    }
    this.#replaceBar.searchOn();
    this.#refresh();
  }

  /** Every row the list has without a filter, a section or a search. The numbers are about these. */
  #listable(): EditorRow[] {
    const everything: EditorView = { ...this.#view, section: null, search: '', only: null, sortBy: 'file' };
    return this.#session.model.rows(everything).filter((row) => !this.#sizes.textOf.has(row.name));
  }

  #namesOf(rows: EditorRow[]): Set<string> {
    return new Set(rows.map((row) => row.name));
  }

  /** Whether the page shows the list or the chosen text, when there is room for one only. */
  #showPane(pane: 'list' | 'text'): void {
    this.#root.closest<HTMLElement>('#workspace')?.setAttribute('data-pane', pane);
  }

  #showProgress(): void {
    this.#context.progress(this.#count.total());
    this.#showCounts();
  }

  #showCounts(): void {
    const rows = this.#listable();
    const finished = rows.filter((row) => this.#count.isDone(row)).length;
    const numbers: Record<Filter, number> = {
      all: rows.length,
      todo: rows.length - finished,
      finished,
      problems: this.#problems.size + this.#generalProblems,
    };
    for (const button of this.#root.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
      const filter = button.dataset.filter as Filter;
      button.setAttribute('aria-pressed', String(filter === this.#filter));
      const number = find(button, '[data-count]');
      const words = grouped(numbers[filter]);
      if (number.textContent !== words) {
        number.textContent = words;
      }
    }
    this.#root.closest<HTMLElement>('#workspace')?.setAttribute('data-filter', this.#filter);
  }

  /** Offers to mark every text that keeps the same English as the chosen one does. */
  #showSameForAll(row: EditorRow | null): void {
    let others: string[] = [];
    if (row !== null) {
      others = this.#session.model.unchangedSameEnglish(row.name);
    }
    const button = this.#button('same');
    // It keeps its place when there is nothing to offer, so that no button moves.
    button.style.visibility = 'visible';
    if (others.length === 0) {
      button.style.visibility = 'hidden';
      button.textContent = 'Same for all';
    }
    if (row !== null && others.length > 0) {
      button.textContent = `Same for all ${grouped(others.length + 1)} "${row.english ?? ''}"`;
    }
  }

  #markSameForAll(): void {
    const row = this.#single();
    if (row === null) {
      return;
    }
    const names = this.#session.model.unchangedSameEnglish(row.name);
    if (!row.finished) {
      names.unshift(row.name);
    }
    this.#session.bulk(names, () => this.#session.model.finish(names));
    this.#afterMarking(names);
    this.#report(`${countedTexts(names.length, 'was', 'were')} marked finished.`);
  }

  /** The box in the check mark column marks its own row, whichever rows are chosen. */
  #toggleFinished(name: string): void {
    const { model } = this.#session;
    const { finished } = model.row(name);
    this.#session.mark([name], () => {
      if (finished) {
        model.unfinish([name]);
      } else {
        model.finish([name]);
      }
    });
    this.#afterMarking([name]);
  }

  /** "Same in Swedish": the English is the right translation. */
  #showSameIn(): void {
    this.#button('same-in').textContent = `Same in ${this.#language || 'my language'}`;
  }

  /** Puts the English back and marks it finished, after asking when a translation would be lost. */
  async #keepEnglish(): Promise<void> {
    const row = this.#single();
    if (row === null || row.english === null) {
      return;
    }
    const { name } = row;
    if (row.text !== row.english) {
      const content = [paragraph('Your translation of this text is replaced by the English.')];
      const confirmed = await askInDialog(this.#root, 'Same as the English', content, confirmButton('Replace it'));
      if (!confirmed || this.#listeners.signal.aborted) {
        return;
      }
    }
    if (row.text === row.english) {
      // Only a mark, which leaves the undo of a change to several texts as it is.
      this.#session.mark([name], () => this.#session.model.finish([name]));
    } else {
      this.#session.bulk([name], () => {
        this.#session.model.reset([name]);
        this.#session.model.finish([name]);
      });
    }
    this.#afterMarking([name]);
    this.#report('The English is kept, and the text is marked finished.');
  }

  /** Offers the English of one text to all others that have the same, however they are translated. */
  #showUseForAll(row: EditorRow | null): void {
    let others = 0;
    if (row !== null && !row.nothingToTranslate) {
      others = this.#session.model.sameEnglish(row.name).length;
    }
    const button = this.#button('fill');
    button.style.visibility = 'visible';
    let words = 'Use for all';
    if (row === null || others === 0) {
      button.style.visibility = 'hidden';
    } else {
      words = `Use for all ${grouped(others + 1)} "${row.english ?? ''}"`;
    }
    button.textContent = words;
  }

  #reportFinished(): void {
    this.#context.changeFinished(this.#session.model.finishedNames());
  }

  #setUpControls(): void {
    const section = this.#part<HTMLSelectElement>('section');
    section.addEventListener('change', () => {
      if (section.value === '') {
        this.#view.section = null;
      } else {
        this.#view.section = section.value;
      }
      this.#replaceBar.searchOn();
      this.#refresh();
    });
    const search = this.#part<HTMLInputElement>('search');
    search.addEventListener('input', () => {
      this.#view.search = search.value;
      this.#replaceBar.searchOn();
      this.#refresh();
    });
    for (const button of this.#root.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
      button.addEventListener('click', () => this.#choose(button.dataset.filter as Filter));
    }
    for (const button of this.#root.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
      button.addEventListener('click', () => {
        const sortBy = button.dataset.sort as EditorView['sortBy'];
        this.#view.descending = this.#view.sortBy === sortBy && !this.#view.descending;
        this.#view.sortBy = sortBy;
        this.#refresh();
      });
    }
    const sort = this.#part<HTMLSelectElement>('sort');
    sort.addEventListener('change', () => {
      const [sortBy, direction] = sort.value.split(' ');
      this.#view.sortBy = sortBy as EditorView['sortBy'];
      this.#view.descending = direction === 'descending';
      this.#refresh();
    });
    this.#button('same').addEventListener('click', () => this.#markSameForAll());
    this.#button('same-in').addEventListener('click', () => void this.#keepEnglish());
    this.#button('next').addEventListener('click', () => this.#finishAndGoOn());
    this.#button('finish').addEventListener('click', () => finishSelected(this.#host, this.#selection.names()));
    this.#button('unfinish').addEventListener('click', () => this.#unfinish());
    this.#button('reset').addEventListener('click', () => void resetSelected(this.#host, this.#selection.names()));
    this.#button('reset-one').addEventListener('click', () => void resetSelected(this.#host, this.#selection.names()));
    this.#button('fill').addEventListener('click', () => void this.#fill());
    this.#button('replace').addEventListener('click', () => this.#openReplace());
    this.#button('undo').addEventListener('click', () => this.#undo());
    this.#button('choose-all').addEventListener('click', () => {
      this.#selection.all(this.#choosable());
      this.#draw();
      this.#showPane('text');
    });
    this.#setUpSize();
    this.#button('auto-size').addEventListener('click', () => this.#removeSizes());
    this.#button('choose-none').addEventListener('click', () => {
      const { active } = this.#selection;
      if (active !== null) {
        this.#select(active);
      }
      this.#part('list').focus({ preventScroll: true });
    });
    this.#button('previous').addEventListener('click', () => this.#step(-1));
    this.#button('following').addEventListener('click', () => this.#step(1));
    for (const button of this.#root.querySelectorAll('[data-action="to-list"]')) {
      button.addEventListener('click', () => {
        this.#showPane('list');
        this.#part('list').focus({ preventScroll: true });
      });
    }
    const input = this.#part<HTMLInputElement>('english-input');
    input.addEventListener('change', () => {
      const [file] = input.files ?? [];
      // So that choosing the same file again is noticed.
      input.value = '';
      if (file !== undefined) {
        void this.#loadEnglish(file.name, async () =>
          this.#context.readEnglish(file.name, new Uint8Array(await file.arrayBuffer())),
        );
      }
    });
    this.#setUpFirstTimeHint();
    // Ctrl+F and Ctrl+S are the editor's wherever the focus is, in place of the browser's own.
    document.addEventListener('keydown', (event) => this.#shortcut(event), { signal: this.#listeners.signal });
  }

  #setUpFirstTimeHint(): void {
    const hint = this.#part('first-time');
    hint.hidden = firstTimeHintClosed(this.#report);
    this.#button('close-hint').addEventListener('click', () => {
      hint.hidden = true;
      closeFirstTimeHint(this.#report);
      // The button is gone and would take the focus with it.
      this.#part('list').focus({ preventScroll: true });
    });
  }

  #showControls(): void {
    this.#part<HTMLSelectElement>('section').value = this.#view.section ?? '';
    this.#part<HTMLInputElement>('search').value = this.#view.search;
  }

  #shortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]') !== null) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'a' && event.shiftKey) {
      event.preventDefault();
      void this.#fill();
    } else if (key === 'f' && !event.shiftKey) {
      event.preventDefault();
      this.#part('search').focus();
    } else if (key === 's' && !event.shiftKey) {
      event.preventDefault();
      this.#saveNow();
    } else if (key === 'enter' && this.#root.contains(event.target as Node)) {
      event.preventDefault();
      // A held key would otherwise mark one text after another as finished, unread.
      if (!event.repeat) {
        this.#finishAndGoOn();
      }
    }
  }

  #saveNow(): void {
    this.#context.save();
  }

  #setUpList(): void {
    const list = this.#part('list');
    list.addEventListener('click', (event) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('.editor-row');
      const name = row?.dataset.name;
      if (name === undefined) {
        return;
      }
      if ((event.target as HTMLElement).closest('.editor-status') !== null) {
        this.#toggleFinished(name);
        return;
      }
      this.#selection.choose(this.#order, name, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey });
      list.focus({ preventScroll: true });
      this.#draw();
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
        this.#showPane('text');
      }
    });
    // The part that scrolls takes the focus when it is clicked, but the keys belong to the list.
    this.#part('rows').addEventListener('focus', () => list.focus({ preventScroll: true }));
    // Shift and click would otherwise mark the text of the rows.
    list.addEventListener('mousedown', (event) => {
      if (event.shiftKey) {
        event.preventDefault();
      }
    });
    list.addEventListener('keydown', (event) => {
      // The heading buttons are inside the list and keep their own keys.
      if (event.target === list) {
        this.#listKey(event);
      }
    });
    list.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey && event.deltaY !== 0) {
          event.preventDefault();
          this.#resize(-Math.sign(event.deltaY));
        }
      },
      { passive: false },
    );
  }

  #resize(steps: number): void {
    this.#textSize = changedTextSize(this.#textSize, steps, this.#report);
    this.#list.setTextSize(this.#textSize);
  }

  #listKey(event: KeyboardEvent): void {
    const ctrl = event.ctrlKey || event.metaKey;
    const keys = { ctrl, shift: event.shiftKey };
    const all = this.#order.length;
    const steps: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      PageUp: -this.#list.page,
      PageDown: this.#list.page,
      Home: -all,
      End: all,
    };
    const step = steps[event.key];
    if (step !== undefined) {
      this.#selection.move(this.#order, step, keys);
    } else if (event.key === ' ' && this.#selection.active !== null) {
      this.#selection.toggle(this.#selection.active);
    } else if (ctrl && event.key.toLowerCase() === 'a' && !event.shiftKey) {
      this.#selection.all(this.#order);
    } else if (ctrl && (event.key === '+' || event.key === '=')) {
      event.preventDefault();
      this.#resize(1);
      return;
    } else if (ctrl && event.key === '-') {
      event.preventDefault();
      this.#resize(-1);
      return;
    } else if (!ctrl && event.key === 'Enter' && this.#selection.size === 1) {
      event.preventDefault();
      this.#showPane('text');
      this.#part('text').focus();
      return;
    } else {
      return;
    }
    event.preventDefault();
    if (this.#selection.active !== null) {
      this.#list.reveal(this.#selection.active);
    }
    this.#draw();
  }

  /** The text before or after the chosen one. */
  #step(steps: number): void {
    this.#selection.move(this.#order, steps, { ctrl: false, shift: false });
    if (this.#selection.active !== null) {
      this.#list.reveal(this.#selection.active);
    }
    this.#draw();
  }

  #unfinish(): void {
    const names = this.#selection.names();
    this.#session.mark(names, () => this.#session.model.unfinish(names));
    this.#afterMarking(names);
  }

  #openReplace(): void {
    const row = this.#single();
    // Once it is closed, that text is chosen again.
    this.#beforeReplace ??= row?.name ?? null;
    // An edit of the chosen text is what is most likely to be wanted elsewhere too.
    if (row !== null && row.text !== this.#boxOriginal) {
      this.#replaceBar.open(this.#boxOriginal, row.text);
    } else {
      this.#replaceBar.open();
    }
  }

  #afterReplace(): void {
    const name = this.#beforeReplace;
    this.#beforeReplace = null;
    this.#refresh();
    if (this.#selection.size === 0 && name !== null && this.#order.includes(name)) {
      this.#select(name);
    }
  }

  /** Only the attribute changes, so the cursor stays where it is. */
  #directBox(): void {
    const box = this.#part<HTMLTextAreaElement>('text');
    box.dir = directionOf(box.value, this.#direction);
  }

  #setUpText(): void {
    const box = this.#part<HTMLTextAreaElement>('text');
    // Every key press goes to the page at once, so that nothing typed can be lost.
    box.addEventListener('input', () => {
      const name = this.#boxName;
      if (name === null) {
        return;
      }
      const text = fromTextBox(box.value, this.#boxOriginal);
      this.#session.setText(name, text);
      this.#context.changeTexts([[name, text]]);
      if (this.#count.count([name])) {
        this.#showProgress();
        this.#showSections();
      }
      this.#showSameForAll(this.#single());
      this.#showState(this.#single());
      this.#directBox();
      this.#textHelp.update();
      this.#list.draw();
    });
  }

  /** Recomputes which rows the list shows, and in what order. */
  #refresh(): void {
    // A size that belongs to a text is shown with that text.
    const listed = this.#session.model
      .rows(this.#replaceBar.view(this.#view))
      .map((row) => row.name)
      .filter((name) => !this.#sizes.textOf.has(name));
    this.#order = this.#replaceBar.found(listed);
    this.#selection.keep(this.#order);
    this.#list.setOrder(this.#order);
    // A selected row stays in sight when the list around it changes.
    if (this.#selection.active !== null) {
      this.#list.reveal(this.#selection.active);
    }
    this.#draw();
  }

  #select(name: string): void {
    this.#selection.only(name);
    this.#list.reveal(name);
    this.#draw();
  }

  #draw(): void {
    this.#list.draw();
    this.#part('none').hidden = this.#order.length > 0;
    this.#showProgress();
    this.#showSorting();
    this.#showDetail();
  }

  #showSorting(): void {
    let direction = 'ascending';
    if (this.#view.descending) {
      direction = 'descending';
    }
    this.#part<HTMLSelectElement>('sort').value = `${this.#view.sortBy} ${direction}`;
    const buttons = [...this.#root.querySelectorAll<HTMLButtonElement>('[data-sort]')];
    for (const button of buttons) {
      delete button.dataset.direction;
      button.parentElement?.removeAttribute('aria-sort');
      button.removeAttribute('aria-description');
    }
    for (const button of buttons.filter((button) => button.dataset.sort === this.#view.sortBy)) {
      button.dataset.direction = direction;
      // The names have no column, so their button tells it instead of the heading it stands in.
      if (this.#view.sortBy === 'name') {
        button.setAttribute('aria-description', `Sorted, ${direction}`);
      } else {
        button.parentElement?.setAttribute('aria-sort', direction);
      }
    }
  }

  #drawRow(element: HTMLElement, name: string): void {
    const row = this.#session.model.row(name);
    element.setAttribute('aria-selected', String(this.#selection.has(name)));
    element.dataset.active = String(this.#selection.active === name);
    fillRow(element, {
      name,
      english: readableName(name) ?? row.english ?? '(no English text)',
      translation: this.#shownText(row),
      pieces: this.#replaceBar.pieces(row),
      direction: directionOf(row.text, this.#direction),
      finished: row.finished,
      isNew: this.#session.isNew(name),
      problems: this.#problems.get(name) ?? [],
      size: this.#sizeMark(name),
    });
  }

  #findSizes(): void {
    this.#sizes = pointSizes(this.#session.model.toTexts().map(([name]) => name));
  }

  /** A text size reads as its number or "Automatic", whatever form it is stored in. */
  #shownText(row: EditorRow): string {
    if (!isPointSize(row.name)) {
      return row.text;
    }
    return String(parsePointSize(row.text) ?? 'Automatic');
  }

  #sizeMark(name: string): string | null {
    const sizeName = this.#sizes.sizeOf.get(name);
    if (sizeName === undefined) {
      return null;
    }
    const { text, english } = this.#session.model.row(sizeName);
    const size = parsePointSize(text);
    if (size === parsePointSize(english ?? '')) {
      return null;
    }
    return String(size ?? 'Auto');
  }

  /** The size that the chosen row sets: its own, or the one that goes with its text. */
  #sizeRow(): EditorRow | null {
    const row = this.#single();
    if (row === null) {
      return null;
    }
    if (isPointSize(row.name)) {
      return row;
    }
    const sizeName = this.#sizes.sizeOf.get(row.name);
    if (sizeName === undefined) {
      return null;
    }
    return this.#session.model.row(sizeName);
  }

  #setSize(size: number | null): void {
    const row = this.#sizeRow();
    if (row === null) {
      return;
    }
    const text = formatPointSize(size);
    this.#session.setText(row.name, text);
    this.#context.changeTexts([[row.name, text]]);
    this.#list.draw();
    this.#showSize();
  }

  #setUpSize(): void {
    const step = (by: number) => {
      const row = this.#sizeRow();
      if (row !== null) {
        this.#setSize(steppedSize(parsePointSize(row.text), parsePointSize(row.english ?? ''), by));
      }
    };
    this.#button('size-auto').addEventListener('click', () => this.#setSize(null));
    this.#button('size-smaller').addEventListener('click', () => step(-1));
    this.#button('size-larger').addEventListener('click', () => step(1));
    const value = this.#part<HTMLInputElement>('size-value');
    // A number on its way, such as the 3 of 36, is left alone until it is in range.
    value.addEventListener('input', () => {
      const size = value.valueAsNumber;
      if (size >= SMALLEST_POINT_SIZE && size <= LARGEST_POINT_SIZE) {
        this.#setSize(size);
      }
    });
    value.addEventListener('change', () => {
      if (!Number.isNaN(value.valueAsNumber)) {
        this.#setSize(Math.max(SMALLEST_POINT_SIZE, Math.min(LARGEST_POINT_SIZE, value.valueAsNumber)));
      }
      this.#showSize();
    });
    value.addEventListener('blur', () => this.#showSize());
  }

  #showSize(): void {
    const row = this.#sizeRow();
    this.#part('size').hidden = row === null;
    if (row === null) {
      return;
    }
    const size = parsePointSize(row.text);
    this.#button('size-auto').setAttribute('aria-pressed', String(size === null));
    const value = this.#part<HTMLInputElement>('size-value');
    // Not rewritten while it is being typed in.
    if (document.activeElement !== value || value.valueAsNumber === size) {
      value.value = String(size ?? '');
    }
    let hint = 'Make it smaller if your text does not fit on the console.';
    const english = parsePointSize(row.english ?? '');
    if (english !== null) {
      hint += ` The English uses ${english}.`;
    }
    this.#part('size-hint').textContent = hint;
  }

  #removeSizes(): void {
    const { model } = this.#session;
    const names = this.#selection
      .names()
      .map((name) => this.#sizes.sizeOf.get(name) ?? name)
      .filter((name) => isPointSize(name) && parsePointSize(model.row(name).text) !== null);
    if (names.length === 0) {
      this.#report('None of the chosen texts has a size set.');
      return;
    }
    this.#session.bulk(names, () => {
      for (const name of names) {
        model.setText(name, formatPointSize(null));
      }
    });
    this.#afterMarking(names);
    this.#report(`${countedTexts(names.length, 'has', 'have')} an automatic size now.`);
  }

  /** The one selected row, or `null`. */
  #single(): EditorRow | null {
    const [name] = this.#selection.names();
    if (this.#selection.size !== 1 || name === undefined) {
      return null;
    }
    return this.#session.model.row(name);
  }

  /** The rows shown that are for the translator to do. Changes to several at once are about these. */
  #choosable(): string[] {
    return this.#order.filter((name) => name === CREDIT_TEXT || this.#count.isCounted(name));
  }

  #showState(row: EditorRow | null): void {
    let words = '';
    if (row !== null) {
      words = 'To do';
      if (row.finished) {
        words = 'Finished';
      }
    }
    this.#part('state').textContent = words;
  }

  #showDetail(): void {
    const row = this.#single();
    const size = this.#selection.size;
    let selected = `${grouped(size)} texts chosen`;
    if (size === 0) {
      selected = 'Select a text in the list to translate it.';
    } else if (size === 1) {
      selected = '';
    }
    this.#part('selected').textContent = selected;
    this.#part('selected').hidden = size === 1;
    this.#part('single').hidden = row === null;
    if (row === null) {
      this.#other.show(null);
      this.#before.show(null);
    }
    this.#part('many').hidden = size < 2;
    this.#button('undo').disabled = !this.#session.canUndo;
    const all = this.#button('choose-all');
    const choosable = this.#choosable().length;
    all.textContent = `Choose all ${grouped(choosable)} shown`;
    if (choosable < this.#order.length) {
      all.textContent = `Choose the ${grouped(choosable)} to translate`;
    }
    all.disabled = choosable === 0;
    this.#replaceBar.update();
    this.#showSameForAll(row);
    this.#showUseForAll(row);
    this.#showSameIn();
    this.#showState(row);
    const box = this.#part<HTMLTextAreaElement>('text');
    if (row === null) {
      this.#boxName = null;
      return;
    }
    showName(this.#part('name'), row.name);
    showEnglish(this.#part('english'), row.english ?? 'The English file has no text with this name.');
    // The box is only filled anew when it shows something else, which keeps the cursor in place.
    if (this.#boxName !== row.name || box.value !== toTextBox(row.text)) {
      this.#boxName = row.name;
      this.#boxOriginal = row.text;
      box.value = toTextBox(row.text);
    }
    this.#directBox();
    // A size is set with its own control, not typed as a text.
    const isSize = isPointSize(row.name);
    this.#part('text').closest('label')?.classList.toggle('unused', isSize);
    this.#part<HTMLTextAreaElement>('text').disabled = isSize;
    for (const action of ['reset-one', 'fill', 'same-in', 'next']) {
      this.#button(action).disabled = isSize || (action === 'same-in' && row.english === null);
    }
    if (isSize || row.name === CREDIT_TEXT) {
      this.#part('english').textContent = readableName(row.name) ?? row.name;
    }
    this.#showSize();
    this.#showOther(row);
    this.#before.show(row.name);
    this.#textHelp.show(row.name, row.english);
    this.#showRowProblems();
  }

  #showOther(row: EditorRow): void {
    const { name, english } = row;
    if (english === null || isPointSize(name)) {
      this.#other.show(null);
    } else {
      this.#other.show({ name, english });
    }
  }

  /** Puts a text of another translation in the chosen one. Its finished mark stays as it is. */
  #take(text: string): void {
    const row = this.#single();
    if (row === null || row.text === text) {
      return;
    }
    this.#session.bulk([row.name], () => this.#session.model.setText(row.name, text));
    this.#boxName = null;
    this.#afterMarking([row.name]);
    this.#showDetail();
  }

  #showRowProblems(): void {
    const problems = this.#problems.get(this.#boxName ?? '') ?? [];
    const items = problems.map((problem) => {
      const item = document.createElement('li');
      item.className = problem.severity;
      item.textContent = `${PROBLEM_KINDS[problem.severity]}: ${problem.message}`;
      return item;
    });
    const error = items.find((item) => item.className === 'error');
    const corrected = this.#correction();
    if (error !== undefined && corrected !== null) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Correct it';
      button.addEventListener('click', () => this.#take(corrected));
      error.append(' ', button);
    }
    this.#part('problems').replaceChildren(...items);
  }

  /** The chosen text with its placeholders as the English has them, when that is all it takes. */
  #correction(): string | null {
    const row = this.#single();
    if (row === null || row.english === null) {
      return null;
    }
    const corrected = this.#context.typedForm(row.name, row.text, row.english);
    if (corrected === row.text) {
      return null;
    }
    return corrected;
  }

  #showSections(): void {
    const select = this.#part<HTMLSelectElement>('section');
    const option = (value: string, label: string) => {
      const element = document.createElement('option');
      element.value = value;
      element.textContent = label;
      return element;
    };
    const listable = this.#listable();
    const counted = (section: string | null) => {
      const rows = listable.filter((row) => section === null || row.section === section);
      const finished = rows.filter((row) => this.#count.isDone(row));
      return `${grouped(finished.length)} of ${grouped(rows.length)}`;
    };
    select.replaceChildren(
      option('', `All sections (${counted(null)})`),
      ...this.#session.model.sections().map((section) => option(section, `${section} (${counted(section)})`)),
    );
    select.value = this.#view.section ?? '';
  }

  /** After rows were marked, takes those out of a list that hides finished ones without reordering it. */
  #afterMarking(names: string[]): void {
    this.#count.count(names);
    this.#reportFinished();
    this.#context.changeTexts(this.#textsOf(names));
    const { only } = this.#view;
    let gone: string[] = [];
    if (only !== null && this.#filter === 'todo') {
      gone = names.filter((name) => this.#count.isDone(this.#session.model.row(name)));
    } else if (only !== null && this.#filter === 'finished') {
      gone = names.filter((name) => !this.#count.isDone(this.#session.model.row(name)));
    }
    if (only !== null && gone.length > 0) {
      for (const name of gone) {
        only.delete(name);
      }
      this.#order = this.#order.filter((name) => !gone.includes(name));
      this.#selection.keep(this.#order);
      this.#list.setOrder(this.#order);
    }
    this.#showSections();
    this.#draw();
  }

  #textsOf(names: string[]): Texts {
    return names.map((name) => [name, this.#session.model.row(name).text]);
  }

  #finishAndGoOn(): void {
    const row = this.#single();
    if (row === null) {
      return;
    }
    // Chosen before anything changes, from the list as the translator sees it.
    const start = this.#order.indexOf(row.name);
    const after = [...this.#order.slice(start + 1), ...this.#order.slice(0, start)];
    const next = after.find((name) => !this.#session.model.row(name).finished);
    this.#session.setText(row.name, row.text);
    this.#session.model.finish([row.name]);
    if (next === undefined) {
      this.#report('No unfinished texts are left in this list.');
    } else {
      this.#report('');
      this.#selection.only(next);
    }
    this.#afterMarking([row.name]);
    if (next !== undefined) {
      this.#list.reveal(next);
      this.#part('text').focus();
    }
  }

  #fill(): Promise<void> | void {
    const row = this.#single();
    if (row === null) {
      this.#report('Select one text to fill the others from.');
      return;
    }
    return fillSameEnglish(this.#host, row.name);
  }

  async #loadEnglish(what: string, read: () => Promise<Texts>): Promise<void> {
    const loaded = await loadNewerEnglish(this.#host, what, this.#context.source.details.version, read);
    if (loaded) {
      this.#showAnew();
      this.#context.replaceTexts(this.#session.english, this.#session.strings());
      this.#reportFinished();
    }
  }

  #undo(): void {
    const result = this.#session.undo();
    if (result === null) {
      return;
    }
    const restored = new Set(result.restored);
    this.#replaceBar.searchOn();
    this.#showAnew();
    if (result.englishChanged) {
      this.#context.replaceTexts(this.#session.english, this.#session.strings());
    } else {
      this.#context.changeTexts(this.#session.strings().filter(([name]) => restored.has(name)));
    }
    this.#reportFinished();
    let message = 'The last change is undone.';
    if (result.kept > 0) {
      message += ` Texts you edited after it were left as they are: ${result.kept}.`;
    }
    this.#report(message);
    // The undo button is disabled now and would take the focus with it.
    this.#part('list').focus({ preventScroll: true });
  }

  /**
   * Shows the rows again after texts came, went or were put back. It comes before the page is told,
   * which draws the list again and must find every listed row.
   */
  #showAnew(): void {
    // The box may hold a text that is no longer the row's.
    this.#boxName = null;
    this.#findSizes();
    this.#count.countAll();
    this.#showSections();
    this.#refresh();
  }
}
