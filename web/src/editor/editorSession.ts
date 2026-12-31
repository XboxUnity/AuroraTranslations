import { VERSION_TEXT } from '../versionTextName';
import { versionText } from '../versions';
import type { CountedNames } from './countedNames';
import { EditorModel } from './editorModel';
import type { EnglishPreview } from './englishPreview';
import type { SessionState } from './sessionState';
import type { Texts } from './texts';
import type { UndoResult } from './undoResult';
import type { UndoStep } from './undoStep';
import { undoneState } from './undoneState';

/** The model of one open translation, with what it takes to undo and to load newer English. */
export class EditorSession {
  #model: EditorModel;
  #countedNames: CountedNames;
  #english: Texts;
  #present: Set<string>;
  #newNames = new Set<string>();
  #step: UndoStep | null = null;

  /** `finished` is `null` when no marks were kept, and they are worked out from the texts. */
  constructor(options: {
    countedNames: CountedNames;
    english: Texts;
    texts: Texts;
    finished: string[] | null;
    sameAsEnglish?: string[];
  }) {
    this.#countedNames = options.countedNames;
    this.#english = options.english;
    this.#present = new Set(options.texts.map(([name]) => name));
    this.#model = new EditorModel({
      countedNames: options.countedNames,
      english: options.english,
      texts: options.texts,
      finished: options.finished ?? undefined,
      sameAsEnglish: options.sameAsEnglish,
    });
  }

  /** Replaced by some changes, so it is not to be held on to. */
  get model(): EditorModel {
    return this.#model;
  }

  get english(): Texts {
    return this.#english;
  }

  get canUndo(): boolean {
    return this.#step !== null;
  }

  isNew(name: string): boolean {
    return this.#newNames.has(name);
  }

  /** The texts of the translation, in file order. */
  strings(): Texts {
    return this.#model.toTexts().filter(([name]) => this.#present.has(name));
  }

  setText(name: string, text: string): void {
    this.#model.setText(name, text);
    this.#present.add(name);
  }

  /** Takes over texts the page changed. */
  changeOutside(changes: Texts): void {
    const unknown = new Map(changes);
    const known = new Set(this.#model.toTexts().map(([name]) => name));
    for (const [name, text] of changes) {
      this.#present.add(name);
      if (known.has(name)) {
        this.#model.setText(name, text);
        unknown.delete(name);
      }
    }
    if (unknown.size > 0) {
      this.#model = this.#build(this.#english, [...this.#model.toTexts(), ...unknown], this.#model.finishedNames());
    }
    this.#model.finish(
      changes.filter(([name, text]) => this.#model.row(name).english !== text).map(([name]) => name),
    );
  }

  /** Marks as finished those of `names` that are the English. It is no step to undo. */
  addMarks(names: string[]): void {
    const english = new Map(this.#english);
    const texts = new Map(this.strings());
    this.#model.finish(names.filter((name) => english.has(name) && texts.get(name) === english.get(name)));
  }

  /** Runs a fill or a replace of the rows in `names` as one step that can be undone. */
  bulk(names: string[], change: () => void): void {
    const several = true;
    this.#run(names, change, several);
  }

  /**
   * Runs a marking or a reset of the rows the translator selected. Of a single row it can be undone
   * too, but never takes the place of a step that changed several.
   */
  mark(names: string[], change: () => void): void {
    this.#run(names, change, names.length > 1);
  }

  previewEnglish(newer: Texts): EnglishPreview {
    const trial = this.#build(this.#english, this.#model.toTexts(), this.#model.finishedNames());
    const change = trial.loadEnglish(newer);
    const droppedTranslated = change.dropped.filter((name) => {
      const row = this.#model.row(name);
      return this.#present.has(name) && (row.finished || row.text !== row.english);
    });
    const becameHidden = change.changed.filter(
      (name) => !this.#model.row(name).nothingToTranslate && trial.row(name).nothingToTranslate,
    );
    return { ...change, droppedTranslated, becameHidden };
  }

  /** `version` is the Aurora version of the translation, which its version text keeps. */
  loadEnglish(newer: Texts, version: string): void {
    const before = this.#state();
    const change = this.#model.loadEnglish(newer);
    this.#english = newer;
    for (const name of change.added) {
      this.#present.add(name);
      this.#newNames.add(name);
    }
    for (const name of change.dropped) {
      this.#present.delete(name);
      this.#newNames.delete(name);
    }
    const newVersion = new Map(newer).get(VERSION_TEXT);
    const wanted = versionText(version);
    if (newVersion !== undefined && newVersion !== wanted) {
      this.setText(VERSION_TEXT, wanted);
    }
    const several = true;
    this.#remember(before, several);
  }

  undo(): UndoResult | null {
    if (this.#step === null) {
      return null;
    }
    const { state, result } = undoneState(this.#step, this.#state());
    this.#english = state.english;
    this.#present = new Set(state.present);
    this.#newNames = new Set(state.newNames);
    this.#model = this.#build(state.english, state.texts, state.finished);
    this.#step = null;
    return result;
  }

  #run(names: string[], change: () => void, several: boolean): void {
    const before = this.#state();
    change();
    for (const name of names) {
      this.#present.add(name);
    }
    this.#remember(before, several);
  }

  #build(english: Texts, texts: Texts, finished: string[]): EditorModel {
    return new EditorModel({ countedNames: this.#countedNames, english, texts, finished });
  }

  #state(): SessionState {
    return {
      english: this.#english,
      texts: this.#model.toTexts(),
      finished: this.#model.finishedNames(),
      present: new Set(this.#present),
      newNames: new Set(this.#newNames),
    };
  }

  /** A change that changed nothing leaves the step before it in place. */
  #remember(before: SessionState, several: boolean): void {
    if (!several && this.#step?.several === true) {
      return;
    }
    const after = this.#state();
    const unchanged =
      JSON.stringify([before.english, before.texts, before.finished]) ===
      JSON.stringify([after.english, after.texts, after.finished]);
    if (!unchanged) {
      this.#step = { before, after, several };
    }
  }
}
